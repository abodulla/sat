/** Student SAT classroom drafts are server-only and scoped per student/assignment. */
export type ClassroomAnswerDraft = Record<string, number>;

export function validateClassroomDraftAnswer(
  questions: readonly { id: string; options: readonly string[] }[],
  questionId: unknown,
  answer: unknown,
): { questionId: string; answer: number } {
  if (typeof questionId !== "string" ||
      !/^[A-Za-z0-9_-]{1,120}$/.test(questionId) ||
      ["__proto__","constructor","prototype"].includes(questionId))
    throw Error("Invalid classroom question.");
  const assigned = questions.find(question => question.id === questionId);
  if (!assigned) throw Error("Question is not assigned to this activity.");
  if (!Number.isInteger(answer) || (answer as number) < -1 ||
      (answer as number) >= assigned.options.length)
    throw Error("Choose an available answer or skip (-1).");
  return { questionId, answer: answer as number };
}

export function patchClassroomAnswerDraft(
  current: ClassroomAnswerDraft | null,
  questionId: string,
  answer: number,
): ClassroomAnswerDraft {
  return { ...(current ?? {}), [questionId]: answer };
}

export function assertCompleteClassroomQuestionSet(actual: number, requested: number): void {
  if (actual !== requested)
    throw Error("Not enough matching SAT questions. Reduce the question count, change difficulty, or add teacher questions.");
}
