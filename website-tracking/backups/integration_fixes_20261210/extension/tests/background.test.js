// Integration test: runs the real background.js against a fake chrome.* API.
//
//   node --test tests/background.test.js                 # stubbed API
//   SSM_API_BASE=http://127.0.0.1:8000 node --test ...   # live local API
import { test } from "node:test";
import assert from "node:assert/strict";

const LIVE_API = process.env.SSM_API_BASE || null;

// ------------------------------------------------------------ fake chrome
function makeEvent() {
  const listeners = [];
  return {
    addListener: (fn) => listeners.push(fn),
    fire: (...args) => Promise.all(listeners.map((fn) => fn(...args))),
  };
}
function makeArea() {
  const data = {};
  return {
    data,
    get: async (key) => (key in data ? { [key]: structuredClone(data[key]) } : {}),
    set: async (obj) => { for (const [k, v] of Object.entries(obj)) data[k] = structuredClone(v); },
  };
}
let clock = Date.UTC(2026, 10, 29, 9, 0, 0);
const realNow = Date.now;
Date.now = () => clock;
const advance = (seconds) => { clock += seconds * 1000; };

let activeTab = { id: 1, url: "chrome://newtab/", title: "New Tab", active: true, incognito: false };
const requests = [];
const chrome = {
  storage: { local: makeArea(), session: makeArea(), onChanged: makeEvent() },
  tabs: { query: async () => [activeTab], onActivated: makeEvent(), onUpdated: makeEvent() },
  windows: { WINDOW_ID_NONE: -1, onFocusChanged: makeEvent() },
  idle: { setDetectionInterval: () => {}, onStateChanged: makeEvent() },
  alarms: { _a: {}, get: async (n) => chrome.alarms._a[n], create: async (n, o) => { chrome.alarms._a[n] = o; }, onAlarm: makeEvent() },
  runtime: { id: "test-ext", onStartup: makeEvent(), onInstalled: makeEvent(), onMessage: makeEvent() },
  action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
};
globalThis.chrome = chrome;

if (!LIVE_API) {
  globalThis.fetch = async (url, opts = {}) => {
    const body = opts.body ? JSON.parse(opts.body) : null;
    requests.push({ url, body });
    if (url.endsWith("/classify")) {
      const title = (body.title || "").toLowerCase();
      const category = title.includes("lecture") ? "educational" : title.includes("trailer") ? "entertainment" : "uncertain";
      return new Response(JSON.stringify({ category }), { status: 200 });
    }
    if (url.endsWith("/activity")) return new Response(JSON.stringify({ stored: body.records.length }), { status: 200 });
    return new Response("{}", { status: 404 });
  };
} else {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    requests.push({ url, body: opts.body ? JSON.parse(opts.body) : null });
    return realFetch(url, opts);
  };
}

const settle = () => new Promise((r) => setTimeout(r, LIVE_API ? 400 : 20));
await import("../background.js");
await chrome.storage.local.set({ settings: { apiBase: LIVE_API || "http://127.0.0.1:8000" } });
await chrome.runtime.onInstalled.fire();
await settle();

const send = (type) => new Promise((resolve) => {
  chrome.runtime.onMessage.fire({ type }, { id: "test-ext" }, resolve);
});
async function visit(url, title) {
  activeTab = { ...activeTab, url, title };
  await chrome.tabs.onActivated.fire({ tabId: 1 });
  await settle();
}

test("background.js end-to-end session flow", async () => {
  assert.ok(chrome.alarms._a["ssm-heartbeat"], "heartbeat alarm registered");

  // Before a session starts nothing is sent anywhere.
  await visit("https://uni.example.edu/notes?id=42", "Thermodynamics lecture notes");
  assert.equal(requests.length, 0, "no network traffic before start");

  assert.deepEqual(await send("start"), { ok: true });
  await settle();
  const classify = requests.find((r) => r.url.endsWith("/classify"));
  assert.ok(classify, "page classified after start");
  assert.equal(classify.body.url, "https://uni.example.edu/", "only the bare domain is sent");
  assert.ok(!JSON.stringify(classify.body).includes("id=42"));

  advance(30);
  await visit("https://movies.example.com/watch/1", "Official trailer");
  advance(20);
  await chrome.windows.onFocusChanged.fire(-1);     // browser loses focus
  advance(100);                                     // not counted
  await chrome.windows.onFocusChanged.fire(1);
  await settle();
  advance(10);
  await chrome.idle.onStateChanged.fire("idle");    // user idle
  advance(300);                                     // not counted
  await chrome.idle.onStateChanged.fire("active");
  advance(5);
  await visit("chrome://settings/", "Settings");    // internal page: not tracked
  advance(50);
  await visit("https://movies.example.com/watch/1", "Official trailer");
  advance(5);

  const status = await send("status");
  assert.equal(status.summary.status, "running");
  const byCat = status.summary.byCategory;
  if (!LIVE_API) {
    assert.deepEqual(byCat, { educational: 30, entertainment: 40 });
  } else {
    const total = Object.values(byCat).reduce((a, b) => a + b, 0);
    assert.equal(Math.round(total), 70, JSON.stringify(byCat));
  }

  assert.deepEqual(await send("pause"), { ok: true });
  advance(60);
  assert.deepEqual((await send("status")).summary.byCategory, byCat, "paused time not counted");

  assert.deepEqual(await send("stop"), { ok: true });
  await settle();
  const uploads = requests.filter((r) => r.url.endsWith("/activity"));
  assert.ok(uploads.length >= 1, "activity uploaded on stop/pause");
  const records = uploads.flatMap((u) => u.body.records);
  assert.equal(Math.round(records.reduce((a, r) => a + r.seconds, 0)), 70);
  for (const r of records) {
    assert.deepEqual(Object.keys(r).sort(), ["category", "domain", "ended_at", "seconds", "session_id", "started_at"]);
    assert.ok(!r.domain.includes("/"));
  }
  const stored = chrome.storage.local.data.tracker;
  assert.equal(stored.pending.length, 0, "queue emptied after successful upload");
  const dump = JSON.stringify(chrome.storage.local.data);
  assert.ok(!dump.includes("lecture notes") && !dump.includes("trailer") && !dump.includes("id=42"),
    "titles and URLs are never persisted");

  // Unknown senders are ignored.
  let replied = false;
  await chrome.runtime.onMessage.fire({ type: "start" }, { id: "other-extension" }, () => { replied = true; });
  assert.equal(replied, false);
});

test("default domain overrides bypass classification; user overrides win", async () => {
  // Stored settings come from before the defaults existed (apiBase only).
  const mark = requests.length;
  assert.deepEqual(await send("start"), { ok: true });
  await visit("https://m.youtube.com/watch?v=abc", "Calculus lecture 3");   // sub-domain of a default
  advance(10);
  await visit("https://chatgpt.com/c/123", "Private chat title");
  advance(5);
  const sent = requests.slice(mark).filter((r) => r.url.endsWith("/classify"));
  assert.equal(sent.length, 0, "override domains never reach the classifier");
  let byCat = (await send("status")).summary.byCategory;
  if (!LIVE_API) assert.deepEqual(byCat, { entertainment: 10, educational: 5 });

  // Other websites still use the model.
  await visit("https://uni.example.edu/b", "Algebra lecture");
  advance(4);
  const other = requests.slice(mark).filter((r) => r.url.endsWith("/classify"));
  assert.equal(other.length, 1);
  assert.deepEqual(other[0].body, { title: "Algebra lecture", url: "https://uni.example.edu/" });

  // A user override for a default domain takes priority without a restart.
  const { settings } = await chrome.storage.local.get("settings");
  await chrome.storage.local.set({ settings: { ...settings, categoryOverrides: { "youtube.com": "educational" } } });
  await visit("https://www.youtube.com/watch?v=xyz", "Some video");
  advance(6);
  byCat = (await send("status")).summary.byCategory;
  if (!LIVE_API) assert.deepEqual(byCat, { entertainment: 10, educational: 15 });
  assert.equal(requests.slice(mark).filter((r) => r.url.endsWith("/classify")).length, 1);

  assert.deepEqual(await send("stop"), { ok: true });
  await settle();
  await chrome.storage.local.set({ settings });   // restore for later tests
  const dump = JSON.stringify(chrome.storage.local.data);
  assert.ok(!dump.includes("Calculus lecture 3") && !dump.includes("Private chat"), "titles never persisted");
});

test("upload failure keeps data for retry", { skip: !!LIVE_API }, async () => {
  const ok = globalThis.fetch;
  globalThis.fetch = async (url, opts) => (url.endsWith("/activity") ? new Response("", { status: 500 }) : ok(url, opts));
  await send("start");
  await visit("https://uni.example.edu/a", "Calculus lecture");
  advance(12);
  await send("stop");
  await settle();
  assert.equal(chrome.storage.local.data.tracker.pending.length, 1);
  assert.match((await chrome.storage.session.get("statusInfo")).statusInfo.lastError, /Upload failed/);
  globalThis.fetch = ok;
  await chrome.alarms.onAlarm.fire({ name: "ssm-heartbeat" });
  await settle();
  assert.equal(chrome.storage.local.data.tracker.pending.length, 0, "retried on heartbeat");
  Date.now = realNow;
});
