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