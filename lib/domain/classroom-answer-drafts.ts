/** Student SAT classroom drafts are server-only and scoped per student/assignment. */
export type ClassroomAnswer = number | string;
export type ClassroomAnswerDraft = Record<string, ClassroomAnswer>;

export function validateClassroomDraftAnswer(
  questions: readonly { id: string; options: readonly string[]; answerType?: "numeric" }[],
  questionId: unknown,
  answer: unknown,
): { questionId: string; answer: ClassroomAnswer } {
  if (typeof questionId !== "string" ||
      !/^[A-Za-z0-9_-]{1,120}$/.test(questionId) ||
      ["__proto__","constructor","prototype"].includes(questionId))
    throw Error("Invalid classroom question.");
  const assigned = questions.find(question => question.id === questionId);
  if (!assigned) throw Error("Question is not assigned to this activity.");
  if (assigned.answerType === "numeric") {
    // Allow unfinished fractions during autosave. Grading parses the final answer.
    if (answer !== -1 && (typeof answer !== "string" || answer.length > 40 || /[^0-9+./ -]/.test(answer)))
      throw Error("Enter a number or fraction.");
    return { questionId, answer };
  }
  if (!Number.isInteger(answer) || (answer as number) < -1 ||
      (answer as number) >= assigned.options.length)
    throw Error("Choose an available answer or skip (-1).");
  return { questionId, answer: answer as number };
}

export function patchClassroomAnswerDraft(
  current: ClassroomAnswerDraft | null,
  questionId: string,
  answer: ClassroomAnswer,
): ClassroomAnswerDraft {
  return { ...(current ?? {}), [questionId]: answer };
}

export function assertCompleteClassroomQuestionSet(actual: number, requested: number): void {
  if (actual !== requested)
    throw Error("Not enough matching SAT questions. Reduce the question count, change difficulty, or add teacher questions.");
}

/** HTTP 200 does not prove a classroom answer was stored. Only the exact
 * assigned question + choice acknowledgement can mark this edit saved.
 */
export function confirmedClassroomAnswerSave(
  response: unknown, questionId: string, answer: ClassroomAnswer,
): boolean {
  if (!response || typeof response !== "object" || Array.isArray(response))
    return false;
  const saved = (response as {saved?: unknown}).saved;
  if (!saved || typeof saved !== "object" || Array.isArray(saved))
    return false;
  const item = saved as Record<string, unknown>;
  return item.questionId === questionId && item.answer === answer;
}

