/** Classroom SAT-style quiz deadlines are enforced on the server clock. */
export const CLASSROOM_SUBMIT_GRACE_MS = 60_000;

export function classroomAttemptDeadlineMs(startedAt: string, durationMinutes: number): number {
  return Date.parse(startedAt) + durationMinutes * 60_000;
}

export function classroomAttemptTimedOut(
  startedAt: string, durationMinutes: number, now = Date.now(),
): boolean {
  return now >= classroomAttemptDeadlineMs(startedAt,durationMinutes);
}

export function classroomSubmissionWindowClosed(
  startedAt: string, durationMinutes: number, now = Date.now(),
): boolean {
  return now > classroomAttemptDeadlineMs(startedAt,durationMinutes) +
    CLASSROOM_SUBMIT_GRACE_MS;
}

export function classroomTimedAnswers(
  questions: readonly { id: string; options: readonly string[]; answerType?: "numeric" }[],
  serverSaved: Record<string, number | string> | null,
): { id: string; answer: number | string }[] {
  // Never grade a late browser payload: answers submitted during the grace
  // period must come from the private on-time autosave record.
  return questions.map(question => {
    const choice = serverSaved?.[question.id];
    if (question.answerType === "numeric")
      return { id: question.id, answer: typeof choice === "string" && choice.length <= 40 ? choice : -1 };
    return {
      id:question.id,
      answer:typeof choice === "number" && Number.isInteger(choice) && choice >= -1 &&
        choice < question.options.length ? choice : -1,
    };
  });
}

export function classroomSubmitRetryDelay(attempt:number): number {
  const n=Number.isFinite(attempt)?Math.max(1,Math.floor(attempt)):1;
  return Math.min(30_000,3_000*2**Math.min(n-1,4));
}

/** A later class deadline supersedes shorter individual extensions.
 * Resolve this before projecting a deadline to a learner or guardian.
 * The timed attempt itself is never restarted or lengthened. */
export function learnerDeadline(
  assignment: { dueAt: string | null; extensions?: Record<string, string> },
  learnerId: string,
): string | null {
  const extension = assignment.extensions?.[learnerId];
  return assignment.dueAt && extension && Date.parse(extension) > Date.parse(assignment.dueAt)
    ? extension
    : assignment.dueAt;
}
