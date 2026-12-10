// Service worker: wires browser events to the pure Tracker state machine.
import { Tracker, describeTab, CATEGORIES } from "./src/core.js";
import { DEFAULT_SETTINGS, normalizeSettings } from "./src/settings.js";

const HEARTBEAT = "ssm-heartbeat";
const CLASSIFY_TIMEOUT_MS = 8000;
const titleCache = new Map(); // in-memory only; never persisted
const TITLE_CACHE_MAX = 200;

// ------------------------------------------------------------ storage helpers
async function getSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  try {
    return normalizeSettings(settings);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

async function setStatusInfo(patch) {
  const { statusInfo = {} } = await chrome.storage.session.get("statusInfo");
  await chrome.storage.session.set({ statusInfo: { ...statusInfo, ...patch } });
}

// Serialise all tracker mutations so concurrent events cannot lose updates.
let queue = Promise.resolve();
function withTracker(fn) {
  const run = queue.then(async () => {
    const { tracker } = await chrome.storage.local.get("tracker");
    const t = new Tracker(tracker || {});
    const result = await fn(t);
    await chrome.storage.local.set({ tracker: t.toJSON() });
    await updateBadge(t.status);
    return result;
  });
  queue = run.catch((err) => console.error("tracker update failed", err));
  return run;
}

async function updateBadge(status) {
  const text = status === "running" ? "ON" : status === "paused" ? "II" : "";
  await chrome.action.setBadgeText({ text });
  if (text) await chrome.action.setBadgeBackgroundColor({ color: status === "running" ? "#2e7d32" : "#ef6c00" });
}

// ------------------------------------------------------------ API calls
async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLASSIFY_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function classify(info, settings) {
  const key = `${info.domain}\n${info.title}`;
  if (titleCache.has(key)) return titleCache.get(key);
  // Only the title and bare domain leave the browser, and only to localhost.
  const body = { title: info.title, url: `https://${info.domain}/` };
  const data = await fetchJson(`${settings.apiBase}/classify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const category = CATEGORIES.includes(data.category) ? data.category : "uncertain";
  titleCache.set(key, category);
  if (titleCache.size > TITLE_CACHE_MAX) titleCache.delete(titleCache.keys().next().value);
  return category;
}

let flushing = false;
async function flush() {
  if (flushing) return;
  flushing = true;
  try {
    const settings = await getSettings();
    const batch = await withTracker((t) => t.takePending(500));
    if (!batch || batch.length === 0) return;
    await fetchJson(`${settings.apiBase}/activity`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ records: batch }),
    });
    // Remove exactly the uploaded records: others may have been queued meanwhile.
    await withTracker((t) => t.ackPending(batch));
    await setStatusInfo({ lastUploadAt: Date.now(), lastError: null });
  } catch (err) {
    await setStatusInfo({ lastError: `Upload failed: ${err.message}. Data is kept and retried.` });
  } finally {
    flushing = false;
  }
}

// ------------------------------------------------------------ page tracking
// Timestamps are read inside withTracker callbacks, i.e. when the update is
// applied in queue order, never before an await (which caused overlaps).
let refreshSeq = 0;
async function refreshActivePage() {
  const seq = ++refreshSeq;
  const settings = await getSettings();
  let tab = null;
  try {
    [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  } catch {
    tab = null;
  }
  const info = describeTab(tab, settings);
  // A newer refresh started while this one awaited: its tab state is fresher.
  if (!info) {
    await withTracker((t) => {
      if (seq === refreshSeq) t.setPage(null, Date.now());
    });
    return;
  }
  const status = await withTracker((t) => {
    if (seq !== refreshSeq) return null;
    t.setPage({ domain: info.domain, category: info.overrideCategory }, Date.now());
    return t.status;
  });
  // Never send anything while no session is running or if the user disabled it.
  if (info.overrideCategory || status !== "running" || !settings.sendTitles) return;
  try {
    const category = await classify(info, settings);
    await withTracker((t) => t.setCategory(info.domain, category, Date.now()));
    await setStatusInfo({ lastError: null, currentCategory: category });
  } catch (err) {
    await setStatusInfo({ lastError: `Classification unavailable (${err.message}). Is the API running?` });
  }
}

// ------------------------------------------------------------ event wiring
chrome.tabs.onActivated.addListener(() => refreshActivePage());
chrome.tabs.onUpdated.addListener((_id, change, tab) => {
  if (tab.active && (change.url || change.title || change.status === "complete")) return refreshActivePage();
  return undefined;
});
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  const focused = windowId !== chrome.windows.WINDOW_ID_NONE;
  await withTracker((t) => t.setFocused(focused, Date.now()));
  if (focused) await refreshActivePage();
});
chrome.idle.onStateChanged.addListener((state) =>
  withTracker((t) => t.setUserIdle(state !== "active", Date.now()))
);
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== HEARTBEAT) return;
  await withTracker((t) => t.tick(Date.now()));
  await flush();
});

async function init() {
  const settings = await getSettings();
  chrome.idle.setDetectionInterval(settings.idleSeconds);
  if (!(await chrome.alarms.get(HEARTBEAT))) {
    await chrome.alarms.create(HEARTBEAT, { periodInMinutes: 1 });
  }
  await withTracker((t) => t.recover(Date.now()));
  refreshActivePage();
}
chrome.runtime.onStartup.addListener(init);
chrome.runtime.onInstalled.addListener(init);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings) {
    titleCache.clear();
    getSettings().then((s) => chrome.idle.setDetectionInterval(s.idleSeconds));
  }
});

// ------------------------------------------------------------ popup messages
async function handleMessage(msg) {
  switch (msg?.type) {
    case "start":
    case "pause":
    case "resume":
    case "stop": {
      const ok = await withTracker((t) => t[msg.type](Date.now()));
      if (msg.type === "start" || msg.type === "resume") await refreshActivePage();
      if (msg.type === "stop" || msg.type === "pause") await flush();
      return { ok };
    }
    case "status": {
      const summary = await withTracker((t) => ({ ...t.summary(Date.now()), page: t.page }));
      const { statusInfo = {} } = await chrome.storage.session.get("statusInfo");
      return { ok: true, summary, statusInfo };
    }
    case "clearLocal": {
      await withTracker((t) => {
        if (t.status !== "idle") throw new Error("Stop the session before clearing data");
        t.totals = {};
        t.pending = [];
      });
      titleCache.clear();
      return { ok: true };
    }
    default:
      return { ok: false, error: "unknown message" };
  }
}

// Exposed on the worker's own global scope for the end-to-end test
// (tests/e2e/run_e2e.mjs). Web pages and other extensions cannot reach it.
globalThis.ssmHandleMessage = handleMessage;

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  handleMessage(msg)
    .then(sendResponse)
    .catch((err) => sendResponse({ ok: false, error: err.message }));
  return true; // async response
});
