// Pure tracking logic for the Smart Study Monitor extension.
// No chrome.* APIs here so it can be unit-tested with `node --test`.

export const CATEGORIES = ["educational", "entertainment", "focus_support", "uncertain"];
export const UNCLASSIFIED = "unclassified";
export const MIN_SEGMENT_SECONDS = 1;
export const STALE_AFTER_MS = 2 * 60 * 1000; // heartbeat gap that ends a segment
export const MAX_PENDING = 2000;

const TRACKABLE_PROTOCOLS = new Set(["http:", "https:"]);

/** Return the lower-cased hostname (without "www.") or null. */
export function domainFromUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (!TRACKABLE_PROTOCOLS.has(u.protocol) || !u.hostname) return null;
    const host = u.hostname.toLowerCase();
    return host.startsWith("www.") ? host.slice(4) : host;
  } catch {
    return null;
  }
}

/** True if `domain` equals or is a sub-domain of any entry in `list`. */
export function domainMatches(domain, list) {
  return (list || []).some((d) => domain === d || domain.endsWith("." + d));
}

/** Decide what (if anything) to track for a tab. */
export function describeTab(tab, settings) {
  if (!tab || tab.incognito) return null;
  const domain = domainFromUrl(tab.url);
  if (!domain || domainMatches(domain, settings.excludedDomains)) return null;
  // Most specific match wins, e.g. music.youtube.com over youtube.com.
  const override = Object.entries(settings.categoryOverrides || {})
    .filter(([d]) => domainMatches(domain, [d]))
    .sort(([a], [b]) => b.length - a.length)[0];
  return {
    domain,
    title: tab.title || "",
    overrideCategory: override && CATEGORIES.includes(override[1]) ? override[1] : null,
  };
}

export function newSessionId(now, random = Math.random) {
  const stamp = new Date(now).toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  return `s${stamp}_${Math.floor(random() * 1e8).toString(36)}`;
}

/**
 * Session state machine.
 *   status: "idle" (no session) | "running" | "paused"
 * Time is only accumulated while running AND focused AND not user-idle AND a
 * trackable page is active.
 */
export class Tracker {
  constructor(state = {}) {
    this.status = state.status || "idle";
    this.sessionId = state.sessionId || null;
    this.sessionStartedAt = state.sessionStartedAt || null;
    this.focused = state.focused ?? true;
    this.userIdle = state.userIdle ?? false;
    this.page = state.page || null;        // {domain, category}
    this.segment = state.segment || null;  // {domain, category, start}
    this.totals = state.totals || {};      // "domain|category" -> seconds
    this.pending = state.pending || [];    // records awaiting upload
    this.lastSeen = state.lastSeen || null;
  }

  toJSON() {
    const { status, sessionId, sessionStartedAt, focused, userIdle, page, segment,
            totals, pending, lastSeen } = this;
    return { status, sessionId, sessionStartedAt, focused, userIdle, page, segment,
             totals, pending, lastSeen };
  }

  // ---------------------------------------------------------- internals
  _shouldTrack() {
    return this.status === "running" && this.focused && !this.userIdle && !!this.page;
  }

  _close(now) {
    const seg = this.segment;
    this.segment = null;
    if (!seg) return;
    const seconds = (now - seg.start) / 1000;
    if (seconds < MIN_SEGMENT_SECONDS) return;
    const key = `${seg.domain}|${seg.category}`;
    this.totals[key] = Math.round(((this.totals[key] || 0) + seconds) * 10) / 10;
    this.pending.push({
      session_id: this.sessionId,
      domain: seg.domain,
      category: seg.category,
      seconds: Math.round(seconds * 10) / 10,
      started_at: new Date(seg.start).toISOString(),
      ended_at: new Date(now).toISOString(),
    });
    if (this.pending.length > MAX_PENDING) this.pending.splice(0, this.pending.length - MAX_PENDING);
  }

  _sync(now) {
    this.lastSeen = now;
    const want = this._shouldTrack()
      ? { domain: this.page.domain, category: this.page.category || UNCLASSIFIED }
      : null;
    const seg = this.segment;
    if (seg && want && seg.domain === want.domain && seg.category === want.category) return;
    this._close(now);
    if (want) this.segment = { ...want, start: now };
  }

  // ---------------------------------------------------------- session control
  start(now) {
    if (this.status !== "idle") return false;
    this.status = "running";
    this.sessionId = newSessionId(now);
    this.sessionStartedAt = now;
    this.totals = {};
    this._sync(now);
    return true;
  }

  pause(now) {
    if (this.status !== "running") return false;
    this.status = "paused";
    this._sync(now);
    return true;
  }

  resume(now) {
    if (this.status !== "paused") return false;
    this.status = "running";
    this._sync(now);
    return true;
  }

  stop(now) {
    if (this.status === "idle") return false;
    this.status = "idle";
    this._sync(now);
    this.sessionId = null;
    this.sessionStartedAt = null;
    return true;
  }

  // ---------------------------------------------------------- browser events
  setPage(page, now) {
    this.page = page ? { domain: page.domain, category: page.category || UNCLASSIFIED } : null;
    this._sync(now);
  }

  /** Apply an async classification result if it is still for the active page. */
  setCategory(domain, category, now) {
    if (!this.page || this.page.domain !== domain) return false;
    this.page.category = category;
    this._sync(now);
    return true;
  }

  setFocused(focused, now) {
    this.focused = focused;
    this._sync(now);
  }

  setUserIdle(idle, now) {
    this.userIdle = idle;
    this._sync(now);
  }

  /** Periodic heartbeat: split long segments so data is uploaded regularly. */
 tick(now) {
  if (this.segment) {
    const seg = { domain: this.segment.domain, category: this.segment.category };

    // If the heartbeat was delayed, don't count the inactive gap.
    if (this.lastSeen && now - this.lastSeen > STALE_AFTER_MS) {
      this._close(this.lastSeen);

      if (this._shouldTrack()) {
        this.segment = { ...seg, start: now };
      }
    } else {
      // Normal heartbeat: close the segment and preserve tracked time.
      this._close(now);

      if (this._shouldTrack()) {
        this.segment = { ...seg, start: now };
      }
    }
  }

  this.lastSeen = now;
}

  /**
   * Called when the service worker restarts. If the worker was gone for a
   * long time, end the open segment at the last time we know we were alive
   * instead of counting the gap.
   */
 recover(now) {
  if (this.segment && this.lastSeen && now - this.lastSeen > STALE_AFTER_MS) {
    this._close(this.lastSeen);

    // Start a fresh session after a long worker interruption.
    if (this.status === "running") {
      this.sessionId = newSessionId(now);
      this.sessionStartedAt = now;
      this.totals = {};
    }

    if (this._shouldTrack()) {
      this.segment = {
        domain: this.page.domain,
        category: this.page.category,
        start: now
      };
    }
  }

  this.lastSeen = now;
}

  takePending(max = 500) {
    return this.pending.slice(0, max);
  }

  ackPending(count) {
    this.pending.splice(0, count);
  }

  /** Totals per category (seconds), including the open segment. */
  summary(now) {
    const byCategory = {};
    const byDomain = {};
    const add = (domain, category, s) => {
      byCategory[category] = Math.round(((byCategory[category] || 0) + s) * 10) / 10;
      const k = `${domain}|${category}`;
      byDomain[k] = Math.round(((byDomain[k] || 0) + s) * 10) / 10;
    };
    for (const [key, s] of Object.entries(this.totals)) {
      const [domain, category] = key.split("|");
      add(domain, category, s);
    }
    if (this.segment) add(this.segment.domain, this.segment.category, (now - this.segment.start) / 1000);
    const domains = Object.entries(byDomain)
      .map(([k, s]) => ({ domain: k.split("|")[0], category: k.split("|")[1], seconds: s }))
      .sort((a, b) => b.seconds - a.seconds);
    return { status: this.status, sessionId: this.sessionId, byCategory, domains };
  }
}
