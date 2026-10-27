import test from "node:test";
import assert from "node:assert/strict";
import { calculateScoreScenario } from "../lib/domain/score-planner.ts";

test("calculates a hypothetical score against the student's target", () => {
  const input = { baselineRW: 550, baselineMath: 620, plannedRW: 690, plannedMath: 740, target: 1500 };
  const result = calculateScoreScenario(input);
  assert.deepEqual(result.baseline, {rw:550, math:620, total:1170});
  assert.deepEqual(result.planned, {rw:690, math:740, total:1430});
  assert.deepEqual(result.changes, {rw:140, math:120, total:260});
  assert.equal(result.baselineGap, 330);
  assert.equal(result.plannedGap, 70);
  assert.equal(result.reachesTarget, false);
  assert.deepEqual(input, { baselineRW: 550, baselineMath: 620, plannedRW: 690, plannedMath: 740, target: 1500 });
});

test("reports reaching a target without inventing a score prediction", () => {
  const result = calculateScoreScenario({
    baselineRW: 700, baselineMath: 750, plannedRW: 760, plannedMath: 790, target: 1500,
  });
  assert.equal(result.reachesTarget, true);
  assert.equal(result.plannedGap, 0);
  assert.equal(result.planned.total, 1550);
});

test("accepts lower hypothetical scores and shows negative change", () => {
  const result = calculateScoreScenario({
    baselineRW: 800, baselineMath: 800, plannedRW: 200, plannedMath: 200, target: 1600,
  });
  assert.equal(result.changes.total, -1200);
  assert.equal(result.plannedGap, 1200);
});

test("rejects missing, forged, nonfinite and out-of-range input", () => {
  const valid = { baselineRW: 600, baselineMath: 600, plannedRW: 750, plannedMath: 750, target: 1500 };
  for (const input of [
    null, [], {}, {...valid, plannedRW: "750"}, {...valid, plannedMath: NaN},
    {...valid, target: 2000}, {...valid, plannedRW: 805},
    {...valid, baselineRW: -200}, {...valid, plannedMath: 210.5},
    {...valid, target: undefined},
  ]) {
    assert.throws(() => calculateScoreScenario(input), /score|target|Provide/i);
  }
});
