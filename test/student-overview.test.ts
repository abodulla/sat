import assert from "node:assert/strict";
import test from "node:test";
import { overviewOrder, sectionId } from "../lib/domain/overview.ts";

test("student overview puts classroom work immediately after shortcuts in both layouts", () => {
  for (const dynamic of [true, false]) {
    const standard = overviewOrder(dynamic, "default");
    assert.equal(standard.customized, false);
    const ids = standard.sections
      .filter((id) => id !== "heading")
      .map(sectionId);
    assert.deepEqual(ids.slice(0, 5), [
      "focus",
      ...(dynamic ? ["score", "study-plan"] : ["study-plan", "score"]),
      "quick-actions",
      "classrooms",
    ]);
    assert.equal(new Set(ids).size, 10);
    const custom = [
      "performance",
      "hide-study-plan",
      "hide-quick-actions",
      "classrooms",
      "score",
      "hide-focus",
    ];
    for (const preset of ["study", "progress", "default"] as const) {
      const result = overviewOrder(dynamic, preset, custom);
      const visible = result.sections
        .filter((section) => section !== "heading")
        .map(sectionId);
      assert.equal(result.customized, true);
      assert.deepEqual(visible.slice(0, 3), [
        "performance",
        "classrooms",
        "score",
      ]);
      assert.deepEqual(
        visible.filter((id) => custom.includes("hide-" + id)),
        [],
      );
      assert.equal(visible.length, 7);
    }
    assert.deepEqual(overviewOrder(dynamic, "default", []), standard);
  }
});
