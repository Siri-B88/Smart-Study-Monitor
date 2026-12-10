// End-to-end check: real browser + unpacked extension + running local API.
//
//   node tests/e2e/run_e2e.mjs <browser.exe> <api_base> <test_page_url>
//
// The API must already be running. Uses only Node built-ins (fetch, WebSocket).
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const [browser, apiBase, pageUrl] = process.argv.slice(2);
if (!browser || !apiBase || !pageUrl) {
  console.error("usage: run_e2e.mjs <browser.exe> <api_base> <test_page_url>");
  process.exit(2);
}
const EXT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 9333;
const profile = mkdtempSync(join(tmpdir(), "ssm-e2e-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const proc = spawn(browser, [
  "--headless=new", `--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`,
  `--load-extension=${EXT_DIR}`, `--disable-extensions-except=${EXT_DIR}`,
  "--no-first-run", "--no-default-browser-check",
  // Branded Chrome/Edge 137+ ignore --load-extension unless this switch is disabled.
  "--disable-features=DisableLoadExtensionCommandLineSwitch", "about:blank",
], { stdio: "ignore" });

async function targets() {
  return (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
}

function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
  };
  const ready = new Promise((r) => (ws.onopen = r));
  return {
    ready,
    async eval(expression) {
      await ready;
      const msgId = ++id;
      ws.send(JSON.stringify({ id: msgId, method: "Runtime.evaluate",
        params: { expression, awaitPromise: true, returnByValue: true } }));
      const res = await new Promise((r) => waiting.set(msgId, r));
      if (res.result?.exceptionDetails) throw new Error(JSON.stringify(res.result.exceptionDetails));
      return res.result?.result?.value;
    },
    close: () => ws.close(),
  };
}

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
};

try {
  // Find *our* worker: component extensions may also use "background.js".
  let worker = null;
  for (let i = 0; i < 40 && !worker; i++) {
    await sleep(500);
    let list = [];
    try { list = await targets(); } catch { continue; }
    for (const t of list.filter((x) => x.type === "service_worker" && x.url.startsWith("chrome-extension://"))) {
      const probe = cdp(t.webSocketDebuggerUrl);
      const name = await probe.eval("chrome.runtime.getManifest ? chrome.runtime.getManifest().name : ''").catch(() => "");
      probe.close();
      if (name === "Smart Study Monitor - Website Tracker") { worker = t; break; }
    }
  }
  check("extension service worker started", !!worker,
    worker?.url || "not loaded: branded Chrome/Edge ignore --load-extension; use Chromium or Chrome for Testing");
  if (!worker) throw new Error("abort");

  // Drive the real message handler inside the service worker. (Headless
  // browsers do not reliably render extension pages for DevTools.)
  const sw = cdp(worker.webSocketDebuggerUrl);
  const msg = (type) => sw.eval(`ssmHandleMessage({type: ${JSON.stringify(type)}})`);

  await sw.eval(`chrome.storage.local.set({settings: {apiBase: ${JSON.stringify(apiBase)}}}).then(() => true)`);
  check("start session", (await msg("start"))?.ok === true);

  await sw.eval(`chrome.tabs.create({url: ${JSON.stringify(pageUrl)}, active: true}).then(() => true)`);
  await sleep(6000);
  const status = await msg("status");
  const page = status.summary.page;
  check("active page tracked by domain", page?.domain === new URL(pageUrl).hostname, JSON.stringify(page));
  check("page classified via API", !!page && page.category !== "unclassified", page?.category);

  check("pause", (await msg("pause"))?.ok === true);
  const pausedAt = (await msg("status")).summary.byCategory;
  await sleep(3000);
  const later = (await msg("status")).summary.byCategory;
  check("time recorded before pause", Object.values(pausedAt).some((v) => v > 0), JSON.stringify(pausedAt));
  check("no time accumulates while paused", JSON.stringify(pausedAt) === JSON.stringify(later),
    `${JSON.stringify(pausedAt)} vs ${JSON.stringify(later)}`);

  await msg("resume");
  await sw.eval("chrome.tabs.create({url: 'chrome://version', active: true}).then(() => true)");
  await sleep(2500);
  const internal = await msg("status");
  check("browser-internal pages are not tracked", internal.summary.page === null, JSON.stringify(internal.summary.page));

  check("stop", (await msg("stop"))?.ok === true);
  await sleep(2000);
  const stored = await sw.eval("chrome.storage.local.get('tracker').then(r => r.tracker)");
  check("records uploaded and queue emptied", stored.pending.length === 0, `pending=${stored.pending.length}`);
  const dump = JSON.stringify(stored);
  check("no titles or URLs persisted in extension storage",
    !dump.includes("Swagger") && !dump.includes("/docs") && !dump.includes("http"));

  const sessions = await (await fetch(`${apiBase}/activity/sessions`)).json();
  check("API received the session", sessions.some((s) => s.session_id === stored.pending[0]?.session_id || s.seconds > 0),
    JSON.stringify(sessions));
  const summary = await (await fetch(`${apiBase}/activity/summary`)).json();
  check("API summary is domain-level only", summary.by_domain.every((d) => !d.domain.includes("/")),
    JSON.stringify(summary.by_domain));
  sw.close();
} catch (err) {
  if (err.message !== "abort") check("unexpected error", false, err.message);
} finally {
  proc.kill();
  await sleep(1000);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* locked files */ }
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
