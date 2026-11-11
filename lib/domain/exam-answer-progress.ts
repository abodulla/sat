import type { ExamPublicQuestion } from "./exam-types.ts";

export type ExamAnswerDraft = {
  examId: string;
  moduleIndex: number;
  answers: Record<string, number | string>;
};

/** An explicit 'skip' (-1) or whitespace-only Math entry is not an answer. */
export function isAnsweredExamQuestion(
  question: Pick<ExamPublicQuestion, "answerType" | "options">,
  answer: unknown,
): boolean {
  if (question.answerType === "numeric")
    return typeof answer === "string" && answer.trim().length > 0;
  return typeof answer === "number" && Number.isInteger(answer) &&
    answer >= 0 && answer < question.options.length;
}

export function unansweredExamQuestionIndexes(
  questions: readonly ExamPublicQuestion[],
  answers: Readonly<Record<string, number | string>> | undefined,
): number[] {
  return questions.flatMap((question, index) =>
    isAnsweredExamQuestion(question, answers?.[question.id]) ? [] : [index]);
}

/** A synchronous draft prevents rapid successive responses from overwriting
 * one another while React state updates and network saves are queued.
 * Changing the attempt or module intentionally resets the draft.
 */
export function updateExamAnswerDraft(
  previous: ExamAnswerDraft | null,
  examId: string,
  moduleIndex: number,
  fallback: Readonly<Record<string, number | string>>,
  questionId: string,
  answer: number | string,
): ExamAnswerDraft {
  const source = previous?.examId === examId &&
    previous.moduleIndex === moduleIndex
      ? previous.answers
      : fallback;
  return {
    examId,
    moduleIndex,
    answers: { ...source, [questionId]: answer },
  };
}
