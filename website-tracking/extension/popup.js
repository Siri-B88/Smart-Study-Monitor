import { normalizeSettings, DEFAULT_SETTINGS } from "./src/settings.js";

const LABELS = {
  educational: "Educational",
  focus_support: "Focus support",
  entertainment: "Entertainment",
  uncertain: "Uncertain",
  unclassified: "Unclassified",
};

const $ = (id) => document.getElementById(id);

function fmt(seconds) {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`;
}

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text; // textContent: never HTML
  if (cls) node.className = cls;
  return node;
}

async function send(type) {
  const res = await chrome.runtime.sendMessage({ type });
  if (!res?.ok && res?.error) showError(res.error);
  await render();
}

function showError(message) {
  $("error").textContent = message || "";
  $("error").hidden = !message;
}

async function render() {
  const res = await chrome.runtime.sendMessage({ type: "status" });
  if (!res?.ok) return showError(res?.error || "Extension not ready");
  const { summary, statusInfo } = res;

  $("status").textContent = summary.status === "idle" ? "Stopped" : summary.status === "paused" ? "Paused" : "Tracking";
  $("status").dataset.state = summary.status;
  $("start").hidden = summary.status !== "idle";
  $("pause").hidden = summary.status !== "running";
  $("resume").hidden = summary.status !== "paused";
  $("stop").hidden = summary.status === "idle";

  const page = summary.page;
  $("current").textContent = page && summary.status === "running"
    ? `${page.domain} — ${LABELS[page.category] || page.category}`
    : summary.status === "paused" ? "Paused (not counting time)" : "Not tracking";

  const total = Object.values(summary.byCategory).reduce((a, b) => a + b, 0);
  const list = $("categories");
  list.replaceChildren();
  for (const key of Object.keys(LABELS)) {
    const secs = summary.byCategory[key] || 0;
    if (!secs) continue;
    const li = el("li");
    li.dataset.category = key;
    li.append(el("span", LABELS[key]), el("span", fmt(secs), "num"));
    const bar = el("div", undefined, "bar");
    bar.style.width = `${total ? (100 * secs) / total : 0}%`;
    li.append(bar);
    list.append(li);
  }
  if (!total) list.append(el("li", "No time recorded yet", "muted"));

  const domains = $("domains");
  domains.replaceChildren();
  for (const d of summary.domains.slice(0, 5)) {
    domains.append(el("li", `${d.domain} · ${LABELS[d.category] || d.category} · ${fmt(d.seconds)}`));
  }
  showError(statusInfo?.lastError || "");
}

async function checkApi() {
  const { settings } = await chrome.storage.local.get("settings");
  let base = DEFAULT_SETTINGS.apiBase;
  try { base = normalizeSettings(settings).apiBase; } catch { /* use default */ }
  try {
    const res = await fetch(`${base}/health`);
    const body = await res.json();
    $("api").textContent = body.model_loaded ? "API: connected" : "API: model not loaded";
  } catch {
    $("api").textContent = `API: offline (${base})`;
  }
}

for (const action of ["start", "pause", "resume", "stop"]) {
  $(action).addEventListener("click", () => send(action));
}
render();
checkApi();
setInterval(render, 2000);
