/**
 * One authoritative, current student/activity view of submitted work.
 * Older imported snapshots can contain duplicate, invalid or orphaned grades;
 * they must not inflate gradebooks, instructor totals or topic analytics.
 * Compare parsed instants (not ISO strings), which may use different offsets.
 */
export type RecordedClassroomSubmission = {
  id?: string;
  studentId: string;
  assignmentId: string;
  submittedAt: string;
  correct: number;
  total: number;
};

export type CurrentClassroomSubmissions<T extends RecordedClassroomSubmission> = {
  members: readonly { id: string }[];
  assignments: readonly { id: string }[];
  submissions: readonly T[];
};

export function classroomSubmissionKey(studentId: string, assignmentId: string): string {
  return JSON.stringify([studentId, assignmentId]);
}

export function latestClassroomSubmissions<T extends RecordedClassroomSubmission>(
  room: CurrentClassroomSubmissions<T>,
): Map<string, T> {
  const approved = new Set(room.members.map(member => member.id));
  const published = new Set(room.assignments.map(activity => activity.id));
  const latest = new Map<string, { submission: T; at: number }>();
  for (const submission of room.submissions) {
    if (!approved.has(submission.studentId) || !published.has(submission.assignmentId) ||
        !Number.isInteger(submission.correct) || !Number.isInteger(submission.total) ||
        submission.total < 1 || submission.correct < 0 ||
        submission.correct > submission.total) continue;
    const at = Date.parse(submission.submittedAt);
    if (!Number.isFinite(at)) continue;
    const key = classroomSubmissionKey(submission.studentId, submission.assignmentId);
    const prior = latest.get(key);
    // A stable ID tiebreaker avoids changing the selected record when
    // duplicate snapshots arrive in a different storage order.
    if (!prior || at > prior.at ||
        (at === prior.at && (submission.id ?? "") > (prior.submission.id ?? "")))
      latest.set(key, { submission, at });
  }
  return new Map([...latest.entries()].map(([key, record]) => [key, record.submission]));
}
