import assert from "node:assert/strict";
import test from "node:test";
import { pageGuidance } from "../features/ai/guidance.ts";
import {
  mayOpenPage,
  navigationForRole,
} from "../features/studio/navigation.ts";
import type { Page } from "../features/studio/model";

for (const role of [
  "student",
  "instructor",
  "parent",
  "center",
  "admin",
] as const) {
  test("Internal guidance is actionable and role-scoped for " + role, () => {
    const pages: Page[] = navigationForRole(role).flatMap((g) =>
      g.items.map((i) => i.id),
    );
    pages.push("help");
    if (role === "student") pages.push("add-test", "daily");
    for (const page of pages) {
      const guide = pageGuidance(role, page);
      if (["tutor", "agent", "dashboard"].includes(page)) {
        assert.equal(guide, undefined);
        continue;
      }
      assert.ok(guide, page);
      assert.notEqual(guide.next, page);
      assert.ok(mayOpenPage(role, guide.next), page);
      assert.ok(guide.label && guide.insight && guide.prompts.length);
      assert.ok(guide.prompts.every((p) => p.answer && p.label));
    }
    assert.equal(
      pageGuidance(role, role === "admin" ? "practice" : "admin-users"),
      undefined,
    );
  });
}
