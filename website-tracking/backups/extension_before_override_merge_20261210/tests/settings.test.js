import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, normalizeSettings, parseOverrides } from "../src/settings.js";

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
    { "youtube.com": "entertainment", "docs.python.org": "educational" });
  assert.throws(() => parseOverrides("youtube.com"), /Invalid override/);
  assert.throws(() => normalizeSettings({ categoryOverrides: { "a.com": "social" } }), /Unknown category/);
});
