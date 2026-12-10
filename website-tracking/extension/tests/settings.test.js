import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SETTINGS, DEFAULT_CATEGORY_OVERRIDES, normalizeSettings, parseOverrides, overridesFromEditor,
} from "../src/settings.js";

const FOUR_DEFAULTS = {
  "chatgpt.com": "educational",
  "instagram.com": "entertainment",
  "whatsapp.com": "entertainment",
  "youtube.com": "entertainment",
};

test("defaults are valid", () => {
  assert.deepEqual(normalizeSettings(undefined), DEFAULT_SETTINGS);
});

test("API address must be local", () => {
  assert.equal(normalizeSettings({ apiBase: "http://localhost:9000/" }).apiBase, "http://localhost:9000");
  for (const bad of ["https://example.com", "http://127.0.0.1.evil.com", "http://192.168.1.5:8000", "file:///x", "http://localhost:8000/path"]) {
    assert.throws(() => normalizeSettings({ apiBase: bad }), /API address/, bad);
  }
});

test("idle timeout bounds", () => {
  for (const bad of [10, 5000, 90.5, "abc"]) {
    assert.throws(() => normalizeSettings({ idleSeconds: bad }), /Idle timeout/);
  }
  assert.equal(normalizeSettings({ idleSeconds: "120" }).idleSeconds, 120);
});

test("domains are normalised and de-duplicated", () => {
  const s = normalizeSettings({ excludedDomains: ["WWW.Bank.com", "bank.com", " ", ""] });
  assert.deepEqual(s.excludedDomains, ["bank.com"]);
});

test("overrides parse and validate", () => {
  const o = parseOverrides("# comment\nyoutube.com = entertainment\n\nwww.Docs.python.org=educational");
  assert.deepEqual(normalizeSettings({ categoryOverrides: o }).categoryOverrides,
    { ...FOUR_DEFAULTS, "youtube.com": "entertainment", "docs.python.org": "educational" });
  assert.throws(() => parseOverrides("youtube.com"), /Invalid override/);
  assert.throws(() => normalizeSettings({ categoryOverrides: { "a.com": "social" } }), /Unknown category/);
});

// ------------------------------------------------------------ built-in domain overrides
test("the four domain defaults exist", () => {
  assert.deepEqual(DEFAULT_CATEGORY_OVERRIDES, FOUR_DEFAULTS);
  assert.deepEqual(DEFAULT_SETTINGS.categoryOverrides, FOUR_DEFAULTS);
  assert.deepEqual(DEFAULT_SETTINGS.removedDefaultOverrides, []);
});

test("fresh installation gets all four defaults", () => {
  for (const fresh of [undefined, null, {}]) {
    const s = normalizeSettings(fresh);
    assert.deepEqual(s.categoryOverrides, FOUR_DEFAULTS);
    assert.deepEqual(s.removedDefaultOverrides, []);
  }
});

test("existing saved settings receive missing defaults and keep other settings", () => {
  const saved = {   // shape written by versions before the defaults existed
    apiBase: "http://localhost:9000",
    sendTitles: false,
    idleSeconds: 600,
    excludedDomains: ["bank.com"],
    categoryOverrides: { "chatgpt.com": "educational", "instagram.com": "entertainment" },
  };
  const s = normalizeSettings(saved);
  assert.deepEqual(s.categoryOverrides, FOUR_DEFAULTS, "whatsapp.com and youtube.com added");
  assert.equal(s.apiBase, "http://localhost:9000");
  assert.equal(s.sendTitles, false);
  assert.equal(s.idleSeconds, 600);
  assert.deepEqual(s.excludedDomains, ["bank.com"]);
  // Settings saved with no overrides at all (or an empty object) also get them.
  assert.deepEqual(normalizeSettings({ apiBase: "http://127.0.0.1:8000" }).categoryOverrides, FOUR_DEFAULTS);
  assert.deepEqual(normalizeSettings({ categoryOverrides: {} }).categoryOverrides, FOUR_DEFAULTS);
});

test("user overrides take priority over defaults", () => {
  const s = normalizeSettings({ categoryOverrides: { "youtube.com": "educational" } });
  assert.equal(s.categoryOverrides["youtube.com"], "educational");
  // Also when the user's key is written differently.
  const t = normalizeSettings({ categoryOverrides: { "WWW.YouTube.com": "focus_support" } });
  assert.equal(t.categoryOverrides["youtube.com"], "focus_support");
  assert.equal(Object.keys(t.categoryOverrides).filter((d) => d === "youtube.com").length, 1);
  // The result is stable: normalising again changes nothing.
  assert.deepEqual(normalizeSettings(s), s);
  assert.deepEqual(normalizeSettings(t), t);
});

test("custom unrelated domains remain preserved", () => {
  const s = normalizeSettings({ categoryOverrides: { "leetcode.com": "focus_support", "netflix.com": "entertainment" } });
  assert.deepEqual(s.categoryOverrides,
    { ...FOUR_DEFAULTS, "leetcode.com": "focus_support", "netflix.com": "entertainment" });
});

test("override domains are normalised", () => {
  const s = normalizeSettings({ categoryOverrides: { " WWW.Docs.Python.ORG ": "educational", "": "educational" } });
  assert.equal(s.categoryOverrides["docs.python.org"], "educational");
  assert.ok(!("" in s.categoryOverrides), "blank domain dropped");
  assert.ok(!Object.keys(s.categoryOverrides).some((d) => d !== d.trim().toLowerCase() || d.startsWith("www.")));
});

test("invalid override categories are rejected", () => {
  for (const bad of ["social", "", "Educational", null, 3]) {
    assert.throws(() => normalizeSettings({ categoryOverrides: { "youtube.com": bad } }), /Unknown category/, String(bad));
  }
});

test("a removed default stays removed until the user adds it back", () => {
  const s = normalizeSettings({ categoryOverrides: {}, removedDefaultOverrides: ["WWW.YouTube.com", "unknown.com"] });
  assert.ok(!("youtube.com" in s.categoryOverrides));
  assert.equal(Object.keys(s.categoryOverrides).length, 3);
  assert.deepEqual(s.removedDefaultOverrides, ["youtube.com"], "only built-in domains are tracked");
  assert.deepEqual(normalizeSettings(s), s, "stays removed after reload");
  // Re-adding it with any category clears the removal.
  const back = normalizeSettings({ ...s, categoryOverrides: { "youtube.com": "educational" } });
  assert.equal(back.categoryOverrides["youtube.com"], "educational");
  assert.deepEqual(back.removedDefaultOverrides, []);
});

// ------------------------------------------------------------ options page round trip
// Mirrors options.js: load() renders the effective overrides as text, submit
// parses the edited text with overridesFromEditor() and saves normalizeSettings().
const render = (s) => Object.entries(s.categoryOverrides).map(([d, c]) => `${d}=${c}`).join("\n");
const save = (loaded, text) => normalizeSettings({
  apiBase: loaded.apiBase, sendTitles: loaded.sendTitles, idleSeconds: loaded.idleSeconds,
  excludedDomains: loaded.excludedDomains, ...overridesFromEditor(text),
});

test("options page shows all four defaults and saving unchanged keeps them", () => {
  const loaded = normalizeSettings(undefined);
  const text = render(loaded);
  for (const [d, c] of Object.entries(FOUR_DEFAULTS)) assert.ok(text.includes(`${d}=${c}`), d);
  const saved = save(loaded, text);
  assert.deepEqual(saved.categoryOverrides, FOUR_DEFAULTS);
  assert.deepEqual(normalizeSettings(saved), saved, "reload shows the same settings");
});

test("options page edit, add and remove keep the other defaults", () => {
  const loaded = normalizeSettings({ categoryOverrides: { "leetcode.com": "focus_support" } });
  const edited = render(loaded)
    .replace("youtube.com=entertainment", "youtube.com=educational")   // edit a default
    .replace("instagram.com=entertainment\n", "")                      // remove a default
    + "\nreddit.com=entertainment";                                     // add a custom one
  const saved = save(loaded, edited);
  assert.deepEqual(saved.categoryOverrides, {
    "chatgpt.com": "educational", "whatsapp.com": "entertainment", "youtube.com": "educational",
    "leetcode.com": "focus_support", "reddit.com": "entertainment",
  });
  assert.deepEqual(saved.removedDefaultOverrides, ["instagram.com"]);
  const reloaded = normalizeSettings(saved);   // what the next load() and background.js see
  assert.deepEqual(reloaded, saved);
  assert.ok(!("instagram.com" in reloaded.categoryOverrides), "removed default not re-added");
});

test("options page rejects invalid categories", () => {
  const loaded = normalizeSettings(undefined);
  assert.throws(() => save(loaded, render(loaded) + "\nreddit.com=social"), /Unknown category/);
  assert.throws(() => overridesFromEditor("reddit.com"), /Invalid override/);
});
