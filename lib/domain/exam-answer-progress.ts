import type { ExamPublicQuestion, MockExamView } from "./exam-types.ts";

/** HTTP success alone is not proof of persistence: expired modules return
 * a read-only 200 response, and another tab can advance to the next module.
 * Only exact server acknowledgement permits a "saved" indicator. */
export function examAnswerSaveConfirmed(
  server: Pick<MockExamView, "id" | "moduleIndex" | "module">,
  examId: string,
  moduleIndex: number,
  questionId: string,
  answer: number | string,
): boolean {
  return server.id === examId &&
    server.moduleIndex === moduleIndex &&
    server.module !== null &&
    Object.hasOwn(server.module.answers, questionId) &&
    server.module.answers[questionId] === answer;
}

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


export type ExamRecoveryCandidate = {
  questionId: string;
  answer: number | string;
  /** The server already has a different answer; recovery needs explicit approval. */
  replacesSavedAnswer: boolean;
};

/** Compare browser recovery data with the authoritative server snapshot.
 * Never write anything automatically. Only assigned and syntactically valid
 * question responses may be offered for explicit user-approved recovery.
 */
export function findExamRecoveryCandidates(
  questions: readonly ExamPublicQuestion[],
  serverAnswers: Readonly<Record<string, number | string>>,
  browserAnswers: Readonly<Record<string, number | string>>,
): ExamRecoveryCandidate[] {
  return questions.flatMap(question => {
    // A missing property means the browser has no local change to recover;
    // it must never be interpreted as an intentional cleared response.
    if (!Object.hasOwn(browserAnswers, question.id)) return [];
    const browserAnswer = browserAnswers[question.id];
    const answered = isAnsweredExamQuestion(question, browserAnswer);
    const explicitlyCleared = question.answerType === "numeric"
      ? typeof browserAnswer === "string" && browserAnswer.trim() === "" &&
        browserAnswer.length <= 40
      : browserAnswer === -1;
    if (!answered && !explicitlyCleared) return [];
    if (question.answerType === "numeric" && (
      typeof browserAnswer !== "string" ||
      browserAnswer.length > 40 ||
      !/^[0-9+\-./\s]*$/.test(browserAnswer)
    )) return [];
    const serverAnswer = serverAnswers[question.id];
    // A skip only matters when it would clear a real, saved answer.
    if (explicitlyCleared && !isAnsweredExamQuestion(question, serverAnswer))
      return [];
    if (browserAnswer === serverAnswer) return [];
    return [{
      questionId: question.id,
      answer: browserAnswer as number | string,
      replacesSavedAnswer: isAnsweredExamQuestion(question, serverAnswer),
    }];
  });
}


/**
 * Timed modules must continue attempting server submission after an outage.
 * Bounded exponential backoff avoids repeatedly hammering the exam service.
 * The server, not this retry schedule, decides which answers reached it
 * before the deadline.
 */
export function timedExamSubmitRetryDelay(attempt: number): number {
  const count = Number.isFinite(attempt) ? Math.max(1, Math.floor(attempt)) : 1;
  return Math.min(30000, 3000 * 2 ** Math.min(4, count - 1));
}

/** Return the next flagged/unanswered question, wrapping to the beginning. */
export function nextExamReviewIndex(
  indexes:readonly number[],currentIndex:number,
):number|null{
  const valid=[...new Set(indexes.filter(index=>
    Number.isSafeInteger(index)&&index>=0))].sort((a,b)=>a-b);
  return valid.find(index=>index>currentIndex) ?? valid[0] ?? null;
}
