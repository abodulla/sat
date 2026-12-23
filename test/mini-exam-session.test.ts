import test from "node:test";
import assert from "node:assert/strict";
import {
  completeExam,
  createExamQuestionSets,
  examModules,
  gradeExamModule,
  isMiniExam,
  normalizeExamData,
  scheduledSatBreak,
} from "../lib/domain/mock-exams.ts";
import { mergeExamHistory } from "../lib/domain/exam-history.ts";
import type { Question } from "../lib/domain/types.ts";

for (const section of ["rw", "math"] as const) {
  test(`Mini ${section} uses one timed module and preserves a single receipt and skill history`, () => {
    const format = `mini-${section}` as const;
    assert.equal(isMiniExam(format), true);
    const modules = examModules(format);
    assert.equal(modules.length, 1);
    assert.equal(modules[0].count, 5);
    assert.equal(modules[0].section, section);
    assert.equal(modules[0].durationSeconds, 420);
    assert.equal(scheduledSatBreak(format, true, 1, Date.now()), null);
    assert.throws(() => examModules(format, 0), /standalone/);
    assert.throws(() => examModules(format, undefined, section), /section/);

    const skill = section === "rw" ? "words-context" : "linear-one";
    const questions: Question[] = Array.from({ length: 5 }, (_, i) => ({
      id: `item-${i}`,
      section,
      category: section === "rw" ? "Craft & Structure" : "Algebra",
      skill,
      passage: "",
      prompt: `Test item ${i}`,
      difficulty: "easy",
      options: ["one", "two", "three", "four"],
      correct: 0,
      explanation: "Choice A",
    }));
    // A generic exam draw must never supply the protected exam pool.
    assert.throws(
      () => createExamQuestionSets(questions, Math.random, format),
      /personalized/,
    );
    const module = gradeExamModule(
      questions,
      questions.map((q) => q.id),
      { "item-0": 0, "item-1": 1 },
      0,
      499,
      true,
      format,
    );
    assert.equal(module.seconds, 420);
    assert.equal(module.correct, 1);
    assert.equal(module.review[2].selected, -1);
    const result = completeExam(
      "attempt",
      "2026-01-01T12:00:00Z",
      "2026-01-01T12:07:00Z",
      [module],
      format,
    );
    const history = normalizeExamData({
      mockExams: [result, result],
    }).mockExams!;
    assert.equal(history[0].receiptId, "SAT-attempt");
    assert.equal(history[0].format, format);
    assert.equal(history[0].total, 5);
    assert.ok(history[0].modules[0].review.every((q) => q.skill === skill));
    assert.equal(history.length, 1);
    assert.equal(mergeExamHistory(history, [result]).length, 1);

    const invalid = structuredClone(result);
    invalid.modules[0].review[0].section = section === "math" ? "rw" : "math";
    assert.deepEqual(normalizeExamData({ mockExams: [invalid] }).mockExams, []);
    invalid.modules[0].review[0] = invalid.modules[0].review[1];
    assert.deepEqual(normalizeExamData({ mockExams: [invalid] }).mockExams, []);
  });
}
