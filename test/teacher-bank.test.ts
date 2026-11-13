import test from "node:test";
import assert from "node:assert/strict";
import { validateTeacherQuestion, snapshotBankQuestion, type TeacherQuestion } from "../lib/domain/teacher-bank.ts";
const input = {
  exam: "sat", section: "math", category: "Algebra", difficulty: "Medium",
  passage: "", prompt: "What is the value of x when 2x + 5 = 13?",
  options: ["2", "3", "4", "5"], correct: 2,
  explanation: "Subtract 5 from both sides and divide by 2.",
  tags: ["equations", "linear"], status: "published", rights: "original",
};
test("teacher bank validates a new original SAT question", () => {
  const q = validateTeacherQuestion(input);
  assert.equal(q.correct, 2);
  assert.equal(q.exam, "sat");
  assert.deepEqual(q.tags, ["equations", "linear"]);
});
test("teacher bank rejects invalid answer keys and missing permissions", () => {
  assert.throws(() => validateTeacherQuestion({...input, correct: 4}), /four answers/);
  assert.throws(() => validateTeacherQuestion({...input, rights: ""}), /original or licensed/);
  assert.throws(() => validateTeacherQuestion({...input, options: ["1"]}), /four answers/);
  assert.throws(() => validateTeacherQuestion({...input, options: ["4","4","6","7"]}), /must be different/);
  assert.throws(() => validateTeacherQuestion({...input, options: ["4"," 4 ","6","7"]}), /must be different/);
  assert.throws(() => validateTeacherQuestion({...input, exam: "est-i"}), /only SAT/);
  assert.throws(() => validateTeacherQuestion({...input, exam: "act"}), /only SAT/);
});
test("teacher bank assignment snapshots are immutable copies and exclude unpublished content", () => {
  const original: TeacherQuestion = { ...validateTeacherQuestion(input), id:"q-id", version:3,
    createdAt:"2026-10-20T00:00:00Z", updatedAt:"2026-10-20T00:00:00Z" };
  const copy = snapshotBankQuestion(original);
  assert.equal(copy.id,"teacher-q-id-v3");
  copy.options[0] = "edited";
  assert.equal(original.options[0],"2");
  assert.throws(() => snapshotBankQuestion({...original, status:"draft"}),/published SAT/);
  assert.throws(() => snapshotBankQuestion({...original, exam:"est-i"}),/published SAT/);
});
