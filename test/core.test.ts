import { sampleWorkspace } from "./workspace-fixture.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  validScore,
  validTarget,
  weakestArea,
  emptyData,
  latestTest,
  accuracy,
  parseImport,
  csvExport,
  progressTests,
} from "../lib/core.ts";
test("scores must be official 10-point increments", () => {
  assert.equal(validScore(200), true);
  assert.equal(validScore(800), true);
  assert.equal(validScore(205), false);
  assert.equal(validScore(190), false);
  assert.equal(validScore(810), false);
});
test("target accepts up to 1600", () => {
  assert.equal(validTarget(1500), true);
  assert.equal(validTarget(1600), true);
  assert.equal(validTarget(1650), false);
});
test("weakest area comes from mistakes", () => {
  const d = sampleWorkspace();
  assert.equal(weakestArea(d), "Craft & Structure");
});
test("test order and total scores", () => {
  const d = sampleWorkspace();
  assert.equal(d.tests.length, 4);
  assert.equal(latestTest(d.tests)?.rw, 580);
  assert.equal(progressTests(d.tests)[0].rw, 470);
});
test("practice accuracy handles empty sessions", () => {
  assert.equal(accuracy(emptyData()), null);
  const d = emptyData();
  d.practices.push({
    id: "1",
    date: "2026-10-18",
    section: "math",
    category: "Algebra",
    correct: 3,
    total: 4,
    seconds: 80,
    categoryStats: { Algebra: { correct: 3, total: 4 } },
    answers: {},
    questionIds: [],
  });
  assert.equal(accuracy(d), 75);
});
test("backup round-trip and CSV escaping", () => {
  const d = sampleWorkspace();
  d.tests[0].notes = "=SUM(1,2)";
  const restored = parseImport(JSON.parse(JSON.stringify(d)));
  assert.equal(restored.tests.length, 4);
  assert.equal(csvExport(restored.tests).includes("=SUM"), true);
});
test("backup rejects invalid or impossible scores", () => {
  assert.throws(() => parseImport({}), /missing/i);
  const d = sampleWorkspace();
  d.tests[0].rw = 900;
  assert.throws(() => parseImport(d), /Invalid test/);
});
