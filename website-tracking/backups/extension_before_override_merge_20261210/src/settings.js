// Settings shared by the service worker, popup and options page.
import { CATEGORIES } from "./core.js";

export const DEFAULT_SETTINGS = {
  apiBase: "http://127.0.0.1:8000",
  sendTitles: true,          // send page titles to the local API for classification
  idleSeconds: 300,          // pause accounting after this long without input
  excludedDomains: [],       // never tracked
  categoryOverrides: {
    "chatgpt.com": "educational",
    "instagram.com": "entertainment",
    "whatsapp.com": "entertainment",
    "youtube.com": "entertainment",
  },                         // domain -> category, skips the model
};

const LOCAL_API = /^http:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?$/;

/** Validate and normalise user-provided settings. Throws on invalid input. */
export function normalizeSettings(raw) {
  const s = {
  ...DEFAULT_SETTINGS,
  ...(raw || {}),
  categoryOverrides: {
    ...DEFAULT_SETTINGS.categoryOverrides,
    ...((raw || {}).categoryOverrides || {}),
  },
};
  const apiBase = String(s.apiBase).trim().replace(/\/+$/, "");
  if (!LOCAL_API.test(apiBase)) {
    throw new Error("API address must be http://127.0.0.1:<port> or http://localhost:<port>");
  }
  const idle = Number(s.idleSeconds);
  if (!Number.isInteger(idle) || idle < 60 || idle > 3600) {
    throw new Error("Idle timeout must be a whole number between 60 and 3600 seconds");
  }
  const cleanDomain = (d) => String(d).trim().toLowerCase().replace(/^www\./, "");
  const excluded = [...new Set((s.excludedDomains || []).map(cleanDomain).filter(Boolean))];
  const overrides = {};
  for (const [d, c] of Object.entries(s.categoryOverrides || {})) {
    if (!CATEGORIES.includes(c)) throw new Error(`Unknown category "${c}" for ${d}`);
    overrides[cleanDomain(d)] = c;
  }
  return { apiBase, sendTitles: !!s.sendTitles, idleSeconds: idle,
           excludedDomains: excluded, categoryOverrides: overrides };
}

/** Parse "domain=category" lines from the options textarea. */
export function parseOverrides(text) {
  const out = {};
  for (const line of String(text).split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const [d, c] = t.split("=").map((x) => (x || "").trim());
    if (!d || !c) throw new Error(`Invalid override line: "${t}" (use domain=category)`);
    out[d] = c;
  }
  return out;
}
