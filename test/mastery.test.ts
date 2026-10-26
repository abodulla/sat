import assert from "node:assert/strict";
import test from "node:test";
import { analyzeSkillMastery, nextPracticeSkill } from "../lib/domain/mastery.ts";

test("returns no recommendation without answers", () => {
  assert.deepEqual(analyzeSkillMastery([]), []);
  assert.equal(nextPracticeSkill([]), null);
});
test("prioritizes weakest category and isolates sections", () => {
  const reviews = [
    ...Array.from({length: 8}, (_, i) => ({id: "a"+i, section: "rw" as const, category: "Craft & Structure", isCorrect: i < 2})),
    ...Array.from({length: 8}, (_, i) => ({id: "b"+i, section: "math" as const, category: "Algebra", isCorrect: i < 7}))
  ];
  const result = analyzeSkillMastery(reviews);
  assert.equal(result[0].category, "Craft & Structure");
  assert.equal(result[0].mastery, "needs-practice");
  assert.equal(result[0].accuracy, 25);
  assert.equal(result[1].mastery, "proficient");
});
test("does not declare mastery from one lucky answer", () => {
  const result = analyzeSkillMastery([{id:"x",section:"rw",category:"Grammar",isCorrect:true}]);
  assert.equal(result[0].mastery, "needs-practice");
});
test("ignores malformed records", () => {
  const result = analyzeSkillMastery([{id:"x",section:"rw",category:" ",isCorrect:true}]);
  assert.deepEqual(result, []);
});
