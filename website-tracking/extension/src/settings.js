// Settings shared by the service worker, popup and options page.
import { CATEGORIES } from "./core.js";

/** Built-in domain -> category overrides applied to every installation. */
export const DEFAULT_CATEGORY_OVERRIDES = Object.freeze({
  "chatgpt.com": "educational",
  "instagram.com": "entertainment",
  "whatsapp.com": "entertainment",
  "youtube.com": "entertainment",
});

export const DEFAULT_SETTINGS = {
  apiBase: "http://127.0.0.1:8000",
  sendTitles: true,          // send page titles to the local API for classification
  idleSeconds: 300,          // pause accounting after this long without input
  excludedDomains: [],       // never tracked
  categoryOverrides: { ...DEFAULT_CATEGORY_OVERRIDES }, // domain -> category, skips the model
  removedDefaultOverrides: [], // built-in overrides the user deleted; not re-added
};

const LOCAL_API = /^http:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?$/;

export const cleanDomain = (d) => String(d).trim().toLowerCase().replace(/^www\./, "");

/**
 * Validate and normalise settings. Throws on invalid input.
 *
 * Saved settings are merged over the defaults. Category overrides are merged
 * per domain: user-defined entries always win, and built-in defaults are added
 * when missing unless listed in `removedDefaultOverrides`.
 */
export function normalizeSettings(raw) {
  const s = { ...DEFAULT_SETTINGS, ...(raw || {}) };
  const apiBase = String(s.apiBase).trim().replace(/\/+$/, "");
  if (!LOCAL_API.test(apiBase)) {
    throw new Error("API address must be http://127.0.0.1:<port> or http://localhost:<port>");
  }
  const idle = Number(s.idleSeconds);
  if (!Number.isInteger(idle) || idle < 60 || idle > 3600) {
    throw new Error("Idle timeout must be a whole number between 60 and 3600 seconds");
  }
  const excluded = [...new Set((s.excludedDomains || []).map(cleanDomain).filter(Boolean))];

  // User-defined overrides (only those actually saved), validated and normalised.
  const userOverrides = {};
  const savedOverrides = raw && raw.categoryOverrides ? raw.categoryOverrides : {};
  for (const [d, c] of Object.entries(savedOverrides)) {
    if (!CATEGORIES.includes(c)) throw new Error(`Unknown category "${c}" for ${d}`);
    const domain = cleanDomain(d);
    if (domain) userOverrides[domain] = c;
  }
  // A default counts as removed only while the user has no override for it.
  const removed = [...new Set((s.removedDefaultOverrides || []).map(cleanDomain))]
    .filter((d) => d in DEFAULT_CATEGORY_OVERRIDES && !(d in userOverrides));

  const overrides = {};
  for (const [d, c] of Object.entries(DEFAULT_CATEGORY_OVERRIDES)) {
    if (!removed.includes(d)) overrides[d] = c;
  }
  Object.assign(overrides, userOverrides);

  return { apiBase, sendTitles: !!s.sendTitles, idleSeconds: idle,
           excludedDomains: excluded, categoryOverrides: overrides,
           removedDefaultOverrides: removed };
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

/**
 * Turn the options-page override text into the settings fields to save.
 * The textarea shows the full effective list, so any built-in default the
 * user deleted from it is recorded as removed instead of being re-added.
 */
export function overridesFromEditor(text) {
  const categoryOverrides = parseOverrides(text);
  const present = new Set(Object.keys(categoryOverrides).map(cleanDomain));
  const removedDefaultOverrides = Object.keys(DEFAULT_CATEGORY_OVERRIDES).filter((d) => !present.has(d));
  return { categoryOverrides, removedDefaultOverrides };
}
