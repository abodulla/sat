import test from "node:test";
import assert from "node:assert/strict";
import {
  nextWorkspaceTheme,
  normalizeWorkspaceTheme,
  WORKSPACE_THEME_STORAGE_KEY,
} from "../features/dashboard/workspaceTheme.ts";

test("only supported appearance preferences are accepted", () => {
  assert.equal(normalizeWorkspaceTheme("light"), "light");
  assert.equal(normalizeWorkspaceTheme("dark"), "dark");
  assert.equal(normalizeWorkspaceTheme(null), null);
  assert.equal(normalizeWorkspaceTheme("system"), null);
  assert.equal(normalizeWorkspaceTheme({ theme: "dark" }), null);
});

test("theme switch cycles without affecting workspace identity", () => {
  assert.equal(nextWorkspaceTheme("light"), "dark");
  assert.equal(nextWorkspaceTheme("dark"), "light");
  assert.ok(WORKSPACE_THEME_STORAGE_KEY.startsWith("sat-studio."));
});
