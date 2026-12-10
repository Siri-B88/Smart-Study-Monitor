// Run with: node --test website-tracking/extension/tests
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Tracker, domainFromUrl, domainMatches, describeTab, newSessionId,
  STALE_AFTER_MS, MAX_PENDING, UNCLASSIFIED,
} from "../src/core.js";

const T0 = Date.UTC(2026, 10, 29, 10, 0, 0);
const s = (n) => T0 + n * 1000;
const page = (domain, category = "educational") => ({ domain, category });
const settings = { excludedDomains: ["bank.com"], categoryOverrides: { "youtube.com": "entertainment", "x.com": "bogus" } };

test("domainFromUrl", () => {
  assert.equal(domainFromUrl("https://www.Example.com/a?b=secret"), "example.com");
  assert.equal(domainFromUrl("http://docs.python.org:8080/x"), "docs.python.org");
  for (const bad of ["chrome://newtab", "file:///C:/x", "chrome-extension://abc/p.html", "about:blank", "", null, "nonsense"]) {
    assert.equal(domainFromUrl(bad), null, String(bad));
  }
});

test("domainMatches handles sub-domains but not look-alikes", () => {
  assert.ok(domainMatches("m.youtube.com", ["youtube.com"]));
  assert.ok(!domainMatches("notyoutube.com", ["youtube.com"]));
});

test("describeTab prefers the most specific override", () => {
  const o = { categoryOverrides: { "youtube.com": "entertainment", "music.youtube.com": "focus_support" } };
  const r = { categoryOverrides: { "music.youtube.com": "focus_support", "youtube.com": "entertainment" } };
  for (const st of [o, r]) {
    assert.equal(describeTab({ url: "https://music.youtube.com/x" }, st).overrideCategory, "focus_support");
    assert.equal(describeTab({ url: "https://m.youtube.com/x" }, st).overrideCategory, "entertainment");
    assert.equal(describeTab({ url: "https://example.com/x" }, st).overrideCategory, null);
  }
});

test("describeTab respects incognito, exclusions and overrides", () => {
  assert.equal(describeTab({ url: "https://a.com", incognito: true }, settings), null);
  assert.equal(describeTab({ url: "https://online.bank.com/login" }, settings), null);
  assert.equal(describeTab({ url: "chrome://settings" }, settings), null);
  assert.equal(describeTab({ url: "https://m.youtube.com/w", title: "t" }, settings).overrideCategory, "entertainment");
  assert.equal(describeTab({ url: "https://x.com/" }, settings).overrideCategory, null); // invalid override ignored
});

test("session ids are unique-ish and valid for the API", () => {
  const id = newSessionId(T0, () => 0.5);
  assert.match(id, /^[A-Za-z0-9_-]{1,64}$/);
  assert.notEqual(newSessionId(T0), newSessionId(T0));
});

test("no time is counted without a running session", () => {
  const t = new Tracker();
  t.setPage(page("a.com"), s(0));
  t.setPage(page("b.com"), s(100));
  assert.deepEqual(t.pending, []);
});

test("start/pause/resume/stop accounting", () => {
  const t = new Tracker();
  t.setPage(page("a.com"), s(0));
  assert.ok(t.start(s(0)));
  assert.ok(!t.start(s(1)), "cannot start twice");
  t.pause(s(60));
  t.resume(s(120)); // 60s paused, not counted
  t.setPage(page("b.com", "entertainment"), s(150));
  const sid = t.sessionId;
  t.stop(s(180));
  assert.equal(t.status, "idle");
  assert.deepEqual(t.pending.map((r) => [r.domain, r.category, r.seconds]),
    [["a.com", "educational", 60], ["a.com", "educational", 30], ["b.com", "entertainment", 30]]);
  assert.ok(t.pending.every((r) => r.session_id === sid));
  assert.equal(t.pending[0].started_at, new Date(s(0)).toISOString());
});

test("browser focus loss and user idle pause accounting", () => {
  const t = new Tracker();
  t.start(s(0));
  t.setPage(page("a.com"), s(0));
  t.setFocused(false, s(10));
  t.setFocused(true, s(50));
  t.setUserIdle(true, s(60));
  t.setUserIdle(false, s(300));
  t.stop(s(310));
  assert.deepEqual(t.pending.map((r) => r.seconds), [10, 10, 10]);
});

test("tab switches create one record per page visit; same page keeps segment", () => {
  const t = new Tracker();
  t.start(s(0));
  t.setPage(page("a.com"), s(0));
  t.setPage(page("a.com"), s(5)); // same page update (e.g. title change) — no split
  t.setPage(page("b.com"), s(20));
  t.setPage(null, s(30));         // e.g. chrome://newtab
  t.setPage(page("a.com"), s(40));
  t.stop(s(45));
  assert.deepEqual(t.pending.map((r) => [r.domain, r.seconds]), [["a.com", 20], ["b.com", 10], ["a.com", 5]]);
});

test("async classification updates the open segment only for the active page", () => {
  const t = new Tracker();
  t.start(s(0));
  t.setPage({ domain: "a.com" }, s(0));
  assert.equal(t.segment.category, UNCLASSIFIED);
  assert.ok(t.setCategory("a.com", "educational", s(2)));
  assert.ok(!t.setCategory("other.com", "entertainment", s(3)), "stale result ignored");
  t.stop(s(10));
  assert.deepEqual(t.pending.map((r) => [r.category, r.seconds]), [[UNCLASSIFIED, 2], ["educational", 8]]);
});

test("segments shorter than 1s are dropped", () => {
  const t = new Tracker();
  t.start(s(0));
  t.setPage(page("a.com"), s(0));
  t.setPage(page("b.com"), s(0.5));
  t.stop(s(5));
  assert.deepEqual(t.pending.map((r) => r.domain), ["b.com"]);
});

test("tick splits long segments without losing time", () => {
  const t = new Tracker();
  t.start(s(0));
  t.setPage(page("a.com"), s(0));
  t.tick(s(60));
  t.tick(s(120));
  t.stop(s(130));
  assert.deepEqual(t.pending.map((r) => r.seconds), [60, 60, 10]);
  assert.equal(t.summary(s(130)).byCategory.educational, 130);
});

test("recover does not count time while the worker was dead", () => {
  const t = new Tracker();
  t.start(s(0));
  t.setPage(page("a.com"), s(0));
  t.tick(s(30));
  const restored = new Tracker(JSON.parse(JSON.stringify(t)));
  restored.recover(s(30) + STALE_AFTER_MS + 1000);
  restored.stop(s(30) + STALE_AFTER_MS + 11000);
  // 30s before the heartbeat, then 0s for the dead gap, then 10s after recovery.
  assert.deepEqual(restored.pending.map((r) => r.seconds), [30, 10]);
});

test("state survives JSON round-trip", () => {
  const t = new Tracker();
  t.start(s(0));
  t.setPage(page("a.com"), s(0));
  const r = new Tracker(JSON.parse(JSON.stringify(t)));
  r.stop(s(20));
  assert.deepEqual(r.pending.map((x) => x.seconds), [20]);
});

test("pending queue is bounded and acked in order", () => {
  const t = new Tracker();
  t.start(s(0));
  for (let i = 0; i < MAX_PENDING + 10; i++) t.setPage(page(i % 2 ? "a.com" : "b.com"), s(i * 2));
  t.stop(s((MAX_PENDING + 10) * 2));
  assert.equal(t.pending.length, MAX_PENDING);
  const first = t.takePending(5);
  t.ackPending(first.length);
  assert.equal(t.pending.length, MAX_PENDING - 5);
});

test("summary includes the open segment", () => {
  const t = new Tracker();
  t.start(s(0));
  t.setPage(page("a.com"), s(0));
  t.setPage(page("b.com", "entertainment"), s(30));
  const sum = t.summary(s(45));
  assert.deepEqual(sum.byCategory, { educational: 30, entertainment: 15 });
  assert.equal(sum.domains[0].domain, "a.com");
});

test("tick does not count a long gap after a missed heartbeat", () => {
  const t = new Tracker();
  t.start(s(0));
  t.setPage(page("a.com"), s(0));

  t.tick(s(30));

  // Simulate a missed heartbeat lasting more than 24 hours.
  t.tick(s(126331.9));

  // Only the 30 seconds before the missed heartbeat should be counted.
  assert.deepEqual(t.pending.map((record) => record.seconds), [30]);

  // Tracking should resume from the new heartbeat.
  t.stop(s(126341.9));
  assert.deepEqual(t.pending.map((record) => record.seconds), [30, 10]);
});
test("recover starts a new session after a long worker interruption", () => {
  const t = new Tracker();

  t.start(s(0));
  t.setPage(page("a.com"), s(0));

  const oldSessionId = t.sessionId;

  t.tick(s(30));

  const restored = new Tracker(JSON.parse(JSON.stringify(t)));
  const recoveryTime = s(30) + STALE_AFTER_MS + 1000;

  restored.recover(recoveryTime);

  // Recovery must create a separate session.
  assert.notEqual(restored.sessionId, oldSessionId);
  assert.equal(restored.sessionStartedAt, recoveryTime);

  restored.stop(recoveryTime + 10_000);

  // Old activity retains its original session ID.
  assert.ok(restored.pending.some(
    (r) => r.session_id === oldSessionId
  ));

  // New activity belongs to the new session.
  assert.ok(restored.pending.some(
    (r) => r.session_id === restored.pending.at(-1).session_id &&
           r.session_id !== oldSessionId
  ));
});
// ------------------------------------------------------------ overlap regression
import { recordKey } from "../src/core.js";

function assertNoOverlap(records) {
  const sorted = [...records].sort((a, b) => a.started_at.localeCompare(b.started_at));
  for (const r of sorted) {
    assert.ok(r.ended_at > r.started_at, `ended after start: ${JSON.stringify(r)}`);
    const span = (Date.parse(r.ended_at) - Date.parse(r.started_at)) / 1000;
    assert.ok(Math.abs(span - r.seconds) <= 0.1, `seconds match timestamps: ${JSON.stringify(r)}`);
  }
  for (let i = 1; i < sorted.length; i++) {
    assert.ok(sorted[i].started_at >= sorted[i - 1].ended_at,
      `segment ${JSON.stringify(sorted[i])} starts before ${JSON.stringify(sorted[i - 1])} ends`);
  }
}

test("an out-of-order (stale) event cannot start a segment in the past", () => {
  const t = new Tracker();
  t.start(s(0));
  t.setPage(page("a.com"), s(10));
  t.setPage(page("b.com", "entertainment"), s(20));
  t.setPage(page("a.com"), s(15));          // timestamp captured before b.com's event
  t.stop(s(30));
  assertNoOverlap(t.pending);
  assert.deepEqual(t.pending.map((r) => [r.domain, r.seconds]), [["a.com", 10], ["a.com", 10]]);
  assert.equal(t.pending.reduce((a, r) => a + r.seconds, 0), 20, "no time double-counted");
});

test("the audited overlap (heartbeat applied before an older tab change) no longer happens", () => {
  // Real records 226/227: youtube.com started 16:01:54.9 but chatgpt.com ran 16:02:07-16:02:16.
  const t = new Tracker();
  t.start(s(0));
  t.setPage(page("chatgpt.com", "uncertain"), s(13));
  t.setFocused(false, s(22));
  t.setFocused(true, s(23));
  t.setPage(page("youtube.com", UNCLASSIFIED), s(1));   // stale `now` from before the queue
  t.tick(s(60));
  t.stop(s(61));
  assertNoOverlap(t.pending);
  const yt = t.pending.filter((r) => r.domain === "youtube.com");
  assert.ok(yt.every((r) => Date.parse(r.started_at) >= s(23)));
});

test("tick or stop with an older timestamp never produces negative or overlapping time", () => {
  const t = new Tracker();
  t.start(s(0));
  t.setPage(page("a.com"), s(0));
  t.tick(s(60));
  t.tick(s(59));                 // late alarm delivered with an older clock reading
  t.setPage(page("b.com"), s(90));
  t.stop(s(85));
  assertNoOverlap(t.pending);
  assert.equal(t.pending.reduce((a, r) => a + r.seconds, 0), 90);
});

test("randomised event order keeps segments ordered and non-overlapping", () => {
  let seed = 42;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const t = new Tracker();
  t.start(s(0));
  let clock = 0;
  const domains = ["a.com", "b.com", "c.com"];
  for (let i = 0; i < 400; i++) {
    clock += rnd() * 20;
    const at = s(clock - rnd() * 15);   // events may carry an earlier timestamp
    const pick = Math.floor(rnd() * 5);
    if (pick === 0) t.setPage(page(domains[Math.floor(rnd() * 3)]), at);
    else if (pick === 1) t.setFocused(rnd() > 0.3, at);
    else if (pick === 2) t.setUserIdle(rnd() > 0.8, at);
    else if (pick === 3) t.tick(at);
    else t.setCategory(t.page?.domain, "entertainment", at);
  }
  t.stop(s(clock + 1));
  assert.ok(t.pending.length > 50);
  assertNoOverlap(t.pending);
});

test("normal heartbeat output is unchanged by the monotonic clock", () => {
  const t = new Tracker();
  t.start(s(0));
  t.setPage(page("a.com"), s(0));
  t.tick(s(60));
  t.tick(s(120));
  t.stop(s(150));
  assert.deepEqual(t.pending.map((r) => [r.started_at, r.ended_at, r.seconds]), [
    [new Date(s(0)).toISOString(), new Date(s(60)).toISOString(), 60],
    [new Date(s(60)).toISOString(), new Date(s(120)).toISOString(), 60],
    [new Date(s(120)).toISOString(), new Date(s(150)).toISOString(), 30],
  ]);
});

// ------------------------------------------------------------ queue identity
function trackerWithRecords(n, startAt = 0) {
  const t = new Tracker();
  t.start(s(startAt));
  for (let i = 0; i < n; i++) t.setPage(page(i % 2 ? "a.com" : "b.com"), s(startAt + i * 2));
  t.setPage(null, s(startAt + n * 2));
  return t;
}

test("ack removes exactly the uploaded records when more were queued in flight", () => {
  const t = trackerWithRecords(4);
  const batch = JSON.parse(JSON.stringify(t.takePending(500)));   // as stored/sent
  assert.equal(batch.length, 4);
  t.setPage(page("c.com"), s(100));
  t.setPage(page("d.com"), s(110));
  t.setPage(null, s(120));                                         // 2 new records meanwhile
  assert.equal(t.ackPending(batch), 4);
  assert.deepEqual(t.pending.map((r) => r.domain), ["c.com", "d.com"]);
});

test("ack after the queue was trimmed in flight does not drop unsent records", () => {
  const t = trackerWithRecords(MAX_PENDING);
  const batch = t.takePending(5);
  const unsentBefore = t.pending.slice(5).map(recordKey);
  // 3 more records push the 3 oldest (all in the in-flight batch) out of the bounded queue.
  t.setPage(page("x.com"), s(10_000));
  t.setPage(page("y.com"), s(10_010));
  t.setPage(page("z.com"), s(10_020));
  t.setPage(null, s(10_030));
  assert.equal(t.pending.length, MAX_PENDING);
  assert.equal(t.ackPending(batch), 2, "only the 2 sent records still queued are removed");
  const keys = new Set(t.pending.map(recordKey));
  assert.ok(unsentBefore.every((k) => keys.has(k)), "no unsent record lost");
  assert.ok(batch.every((r) => !keys.has(recordKey(r))));
  assert.deepEqual(t.pending.slice(-3).map((r) => r.domain), ["x.com", "y.com", "z.com"]);
});

test("failed upload is retried with new records and a second ack is harmless", () => {
  const t = trackerWithRecords(2);
  const first = t.takePending(500);                   // upload fails: no ack
  t.setPage(page("c.com"), s(50));
  t.setPage(null, s(60));
  const retry = t.takePending(500);
  assert.deepEqual(retry.slice(0, 2), first, "retry re-sends the same records first");
  assert.equal(retry.length, 3);
  assert.equal(t.ackPending(retry), 3);
  assert.equal(t.pending.length, 0);
  assert.equal(t.ackPending(retry), 0, "a duplicate acknowledgement removes nothing");
  assert.equal(t.ackPending([{ session_id: "other", domain: "a.com" }]), 0);
});

test("ack survives a storage round-trip between take and ack", () => {
  const t = trackerWithRecords(3);
  const batch = t.takePending(500);
  const restored = new Tracker(JSON.parse(JSON.stringify(t)));
  assert.equal(restored.ackPending(JSON.parse(JSON.stringify(batch))), 3);
});
