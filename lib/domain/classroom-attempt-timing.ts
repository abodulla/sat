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
  questions: readonly { id: string; options: readonly string[] }[],
  serverSaved: Record<string, number> | null,
): { id: string; answer: number }[] {
  // Never grade a late browser payload: answers submitted during the grace
  // period must come from the private on-time autosave record.
  return questions.map(question => {
    const choice = serverSaved?.[question.id];
    return {
      id:question.id,
      answer:Number.isInteger(choice) && choice! >= -1 &&
        choice! < question.options.length ? choice! : -1,
    };
  });
}

export function classroomSubmitRetryDelay(attempt:number): number {
  const n=Number.isFinite(attempt)?Math.max(1,Math.floor(attempt)):1;
  return Math.min(30_000,3_000*2**Math.min(n-1,4));
}
