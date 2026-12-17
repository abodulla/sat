import test from "node:test";
import assert from "node:assert/strict";
import { summarizeContentGovernance } from "../lib/domain/content-governance.ts";
import type { Question } from "../lib/domain/types.ts";

const valid: Question = {
  id: "rw-1",
  section: "rw",
  category: "Craft & Structure",
  difficulty: "Medium",
  passage: "A short passage.",
  prompt: "What does the word mean?",
  options: ["One", "Two", "Three", "Four"],
  correct: 1,
  explanation: "The context supports this choice.",
};

test("content governance reports only aggregate structural and rights metadata", () => {
  const summary = summarizeContentGovernance([
    { ...valid, rights: "original" } as Question,
    { ...valid, id: "math-1", section: "math" as const, category: "Algebra" as const },
  ]);
  assert.equal(summary.totalQuestions, 2);
  assert.deepEqual(summary.sections, { readingWriting: 1, math: 1 });
  assert.deepEqual(summary.integrity, {
    duplicateIds: 0,
    duplicateContent: 1,
    missingPrompts: 0,
    invalidOptionSets: 0,
    invalidAnswerKeys: 0,
    missingExplanations: 0,
  });
  assert.deepEqual(summary.rights, { documented: 1, reviewRequired: 1 });
  assert.equal(summary.status, "review-required");
  assert.equal(JSON.stringify(summary).includes(valid.prompt), false);
  assert.equal(JSON.stringify(summary).includes(valid.explanation), false);
  assert.equal(JSON.stringify(summary).includes("One"), false);
});

test("content governance flags duplicate IDs and malformed question records", () => {
  const broken = {
    ...valid,
    prompt: " ",
    options: ["Only one"],
    correct: 3,
    explanation: "",
  } as unknown as Question;
  const summary = summarizeContentGovernance([valid, { ...broken }]);
  assert.equal(summary.integrity.duplicateIds, 1);
  assert.equal(summary.integrity.missingPrompts, 1);
  assert.equal(summary.integrity.invalidOptionSets, 1);
  assert.equal(summary.integrity.invalidAnswerKeys, 1);
  assert.equal(summary.integrity.missingExplanations, 1);
  assert.equal(summary.status, "review-required");
});
