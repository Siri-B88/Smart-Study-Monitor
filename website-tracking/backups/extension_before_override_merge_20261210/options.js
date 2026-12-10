import { DEFAULT_SETTINGS, normalizeSettings, parseOverrides } from "./src/settings.js";

const $ = (id) => document.getElementById(id);

function showError(message) {
  $("error").textContent = message || "";
  $("error").hidden = !message;
}

async function load() {
  const { settings } = await chrome.storage.local.get("settings");
  let s;
  try { s = normalizeSettings(settings); } catch { s = { ...DEFAULT_SETTINGS }; }
  $("apiBase").value = s.apiBase;
  $("sendTitles").checked = s.sendTitles;
  $("idleSeconds").value = s.idleSeconds;
  $("excluded").value = s.excludedDomains.join("\n");
  $("overrides").value = Object.entries(s.categoryOverrides).map(([d, c]) => `${d}=${c}`).join("\n");
}

$("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("saved").hidden = true;
  try {
    const settings = normalizeSettings({
      apiBase: $("apiBase").value,
      sendTitles: $("sendTitles").checked,
      idleSeconds: Number($("idleSeconds").value),
      excludedDomains: $("excluded").value.split(/\r?\n/),
      categoryOverrides: parseOverrides($("overrides").value),
    });
    await chrome.storage.local.set({ settings });
    showError("");
    $("saved").hidden = false;
    await load();
  } catch (err) {
    showError(err.message);
  }
});

$("clear").addEventListener("click", async () => {
  const res = await chrome.runtime.sendMessage({ type: "clearLocal" });
  if (res?.ok) {
    $("cleared").hidden = false;
    showError("");
  } else {
    showError(res?.error || "Could not clear data");
  }
});

load();
