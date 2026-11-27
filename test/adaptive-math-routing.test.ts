import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  adaptivePracticeRoute,
  createMixedExamQuestionSets,
  gradeExamModule,
  selectAdaptiveMixedMathQuestions,
  selectAdaptiveNumericMathQuestions,
  normalizeExamData,
  completeExam,
} from "../lib/domain/mock-exams.ts";
import {
  mathInputQuestions,
  satExamMathInputQuestions,
  parseMathResponse,
} from "../lib/domain/math-response.ts";
import type { Question } from "../lib/domain/types.ts";

const original = JSON.parse(
  readFileSync(new URL("../lib/questions.json", import.meta.url), "utf8"),
) as Question[];
const numericIds = new Set(satExamMathInputQuestions.map(question => question.id));

test("adaptive exam numeric bank expands safely without changing the standalone 12-item drill", () => {
  assert.equal(mathInputQuestions.length, 12);
  assert.equal(satExamMathInputQuestions.length, 24);
  assert.deepEqual(satExamMathInputQuestions.slice(0, 12), mathInputQuestions);
  assert.equal(numericIds.size, 24);
  assert.ok(satExamMathInputQuestions.every(question =>
    question.id && question.prompt && question.category && question.explanation &&
    parseMathResponse(String(question.answer)) !== null &&
    Math.abs(parseMathResponse(String(question.answer))! - question.answer) <= 1e-8,
  ));
  assert.equal(satExamMathInputQuestions.filter(question => question.difficulty === "hard").length, 12);
  assert.equal(new Set([...original.map(q => q.id), ...numericIds]).size,
    original.length + satExamMathInputQuestions.length);
});

test("Math routing applies the same documented 62.5% threshold to numeric and choice items", () => {
  assert.equal(adaptivePracticeRoute(13, 22), "foundation");
  assert.equal(adaptivePracticeRoute(14, 22), "challenge");
  assert.equal(adaptivePracticeRoute(0, 0), "foundation");
  assert.equal(adaptivePracticeRoute(17, 27), "challenge");
  assert.equal(adaptivePracticeRoute(16, 27), "foundation");
});

test("full-length adaptive exams use distinct, difficulty-responsive numeric Math questions", () => {
  const first = createMixedExamQuestionSets(
    original, satExamMathInputQuestions, () => 0.5, "sat-adaptive",
  );
  assert.deepEqual(first.map(module => module.length), [27, 0, 22, 0]);
  assert.equal(first[2].filter(id => numericIds.has(id)).length, 6);
  const assigned = first.flat();
  const core = selectAdaptiveMixedMathQuestions(
    original, satExamMathInputQuestions, assigned, 4, 22,
  );
  const challenge = selectAdaptiveMixedMathQuestions(
    original, satExamMathInputQuestions, assigned, 21, 22,
  );
  assert.equal(core.length, 22);
  assert.equal(challenge.length, 22);
  const coreNumeric = core.filter(id => numericIds.has(id));
  const hardNumeric = challenge.filter(id => numericIds.has(id));
  assert.equal(coreNumeric.length, 6);
  assert.equal(hardNumeric.length, 6);
  const numericDifficulty = (id: string) =>
    satExamMathInputQuestions.find(item => item.id === id)?.difficulty;
  const difficultyRank = (id: string) => {
    const difficulty = numericDifficulty(id);
    return difficulty === "hard" ? 3 : difficulty === "easy" ? 1 : 2;
  };
  const coreAverage = coreNumeric.reduce((sum,id)=>sum+difficultyRank(id),0)/coreNumeric.length;
  const challengeAverage = hardNumeric.reduce((sum,id)=>sum+difficultyRank(id),0)/hardNumeric.length;
  assert.equal(coreAverage, 2, "Foundation routing should prefer the easiest available item in each domain.");
  assert.ok(challengeAverage > coreAverage,
    "Challenge routing should raise the average difficulty within the same domain quotas.");
  assert.notDeepEqual(coreNumeric, hardNumeric);
  assert.deepEqual(
    [new Set([...assigned, ...core]).size, new Set([...assigned, ...challenge]).size],
    [71, 71],
  );
  assert.ok(challenge.filter(id => !numericIds.has(id))
    .every(id => original.some(item => item.id === id && item.section === "math")));
});

test("adaptive first Math module preserves both foundation and challenge numeric routes", () => {
  const initial = createMixedExamQuestionSets(
    original, satExamMathInputQuestions, () => 0.5, "sat-adaptive",
  );
  const assigned = initial.flat();
  const foundation = selectAdaptiveNumericMathQuestions(
    satExamMathInputQuestions, assigned, 4, 22,
  );
  const challenge = selectAdaptiveNumericMathQuestions(
    satExamMathInputQuestions, assigned, 20, 22,
  );
  assert.equal(foundation.length, 6);
  assert.equal(challenge.length, 6);
  assert.ok(foundation.every(id => /^grid-(?:0[1-9]|1[0-2])$/.test(id)));
  const rank = (id: string) => {
    const difficulty = satExamMathInputQuestions.find(item => item.id === id)?.difficulty;
    return difficulty === "hard" ? 3 : difficulty === "easy" ? 1 : 2;
  };
  const average = (ids: string[]) => ids.reduce((sum, id) => sum + rank(id), 0) / ids.length;
  assert.ok(average(challenge) > average(foundation));
  assert.equal(new Set([...assigned, ...foundation]).size, assigned.length + 6);
  assert.equal(new Set([...assigned, ...challenge]).size, assigned.length + 6);
});

test("adaptive routing tolerates hard questions in Math Module 1, avoids duplicates, and rejects undersized banks", () => {
  const alreadyAssigned = satExamMathInputQuestions.filter(q => q.difficulty === "hard")
    .slice(0, 6).map(q => q.id);
  const hard = selectAdaptiveNumericMathQuestions(
    satExamMathInputQuestions, alreadyAssigned, 20, 22,
  );
  assert.equal(hard.length, 6);
  assert.ok(hard.every(id => !alreadyAssigned.includes(id)));
  const categoryCounts: Record<string, number> = {};
  for (const id of hard) {
    const category = satExamMathInputQuestions.find(item => item.id === id)!.category;
    categoryCounts[category] = (categoryCounts[category] ?? 0) + 1;
  }
  assert.deepEqual(categoryCounts, {
    "Algebra": 2,
    "Advanced Math": 2,
    "Problem Solving & Data Analysis": 1,
    "Geometry & Trigonometry": 1,
  });
  assert.throws(() =>
    selectAdaptiveNumericMathQuestions(satExamMathInputQuestions, [
      ...satExamMathInputQuestions.slice(0, 23).map(q => q.id),
    ], 20, 22), /Not enough/);
  assert.throws(() =>
    selectAdaptiveNumericMathQuestions([
      satExamMathInputQuestions[0], satExamMathInputQuestions[0],
      satExamMathInputQuestions[1],
    ], [], 20, 22, 2), /Not enough distinct/);
});

test("high-route numeric responses grade correctly and remain in completed and restored 98-item exam results", () => {
  const initial = createMixedExamQuestionSets(
    original, satExamMathInputQuestions, () => 0.5, "sat-adaptive",
  );
  const rwSecond = original.filter(q=>q.section==="rw" && !initial[0].includes(q.id))
    .slice(0, 27).map(q=>q.id);
  const secondMath = selectAdaptiveMixedMathQuestions(
    original, satExamMathInputQuestions, [...initial.flat(), ...rwSecond], 20, 22,
  );
  const numericAnswers: Record<string, number | string> = {};
  for (const id of secondMath)
    if (numericIds.has(id)) numericAnswers[id] = String(satExamMathInputQuestions.find(q=>q.id===id)!.answer);
  const modules = [initial[0], rwSecond, initial[2], secondMath].map((ids, index) =>
    gradeExamModule(original, ids, index === 3 ? numericAnswers : {}, index,
      90, false, "sat-adaptive", satExamMathInputQuestions),
  );
  assert.deepEqual(modules.map(module => module.total), [27,27,22,22]);
  assert.equal(modules[3].review.filter(item=>item.answerType==="numeric").length, 6);
  assert.equal(modules[3].correct, 6);
  assert.ok(modules[3].review.filter(item=>item.answerType==="numeric").every(item=>item.isCorrect));
  const result = completeExam("adaptive-num-review",
    "2026-11-09T10:00:00Z", "2026-11-09T12:24:00Z", modules, "sat-adaptive");
  assert.equal(result.total, 98);
  assert.equal(new Set(result.modules.flatMap(m=>m.review.map(item=>item.id))).size, 98);
  const restored = normalizeExamData({mockExams:[result]});
  assert.equal(restored.mockExams?.[0].total, 98);
  assert.equal(restored.mockExams?.[0].modules[3].correct, 6);
  assert.equal(restored.mockExams?.[0].modules[3].review.filter(item=>item.answerType==="numeric").length, 6);
});
