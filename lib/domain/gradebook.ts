/** Private classroom gradebook. Work from instructor-authorized room snapshots only. */
export interface GradebookRoom {
  members: readonly {id: string; name: string}[];
  assignments: readonly {id: string; title: string; dueAt: string | null}[];
  submissions: readonly {
    id: string; studentId: string; assignmentId: string;
    submittedAt: string; correct: number; total: number;
    teacherFeedback?: string;
    teacherRubric?: unknown;
  }[];
}
export type GradebookStatus = "submitted" | "overdue" | "pending";
export type GradebookFeedbackFilter = "missing" | "provided";
export type GradebookRow = {
  studentId: string; studentName: string;
  submissionId: string | null;
  assignmentId: string; assignmentTitle: string;
  dueAt: string | null;
  status: GradebookStatus;
  correct: number | null; total: number | null;
  accuracy: number | null; submittedAt: string | null; feedback: boolean;
};
export type GradebookFilter = {
  studentId?: string; assignmentId?: string; status?: GradebookStatus;
  feedbackStatus?: GradebookFeedbackFilter;
};

function validDate(date: string): number | null {
  const time = Date.parse(date);
  return Number.isFinite(time) ? time : null;
}

export function buildGradebook(
  room: GradebookRoom,
  filter: GradebookFilter = {},
  asOf = new Date(),
): GradebookRow[] {
  const now = Number.isFinite(asOf.getTime()) ? asOf.getTime() : Date.now();
  const members = room.members.filter(student => !filter.studentId || student.id === filter.studentId);
  const assignments = room.assignments.filter(item => !filter.assignmentId || item.id === filter.assignmentId);
  const submissions = new Map<string, GradebookRoom["submissions"][number]>();
  for (const entry of room.submissions) {
    if (!Number.isInteger(entry.correct) || !Number.isInteger(entry.total) || entry.total < 1 ||
        entry.correct < 0 || entry.correct > entry.total || validDate(entry.submittedAt) === null) continue;
    const key = JSON.stringify([entry.studentId,entry.assignmentId]);
    const existing = submissions.get(key);
    if (!existing || entry.submittedAt > existing.submittedAt) submissions.set(key,entry);
  }
  const output: GradebookRow[] = [];
  for (const student of members) for (const assignment of assignments) {
    const recorded = submissions.get(JSON.stringify([student.id,assignment.id]));
    const deadline = assignment.dueAt === null ? null : validDate(assignment.dueAt);
    const status: GradebookStatus = recorded ? "submitted" :
      deadline !== null && deadline < now ? "overdue" : "pending";
    if (filter.status && filter.status !== status) continue;
    const hasFeedback=Boolean(recorded?.teacherFeedback?.trim() || recorded?.teacherRubric);
    // Only submitted work is eligible for instructor feedback review.
    if(filter.feedbackStatus && (!recorded ||
      (filter.feedbackStatus==="provided")!==hasFeedback))continue;
    output.push({
      studentId:student.id, studentName:student.name,
      submissionId:recorded?.id??null,
      assignmentId:assignment.id, assignmentTitle:assignment.title,
      dueAt:assignment.dueAt, status,
      correct:recorded?.correct ?? null,
      total:recorded?.total ?? null,
      accuracy:recorded ? Math.round(100*recorded.correct/recorded.total) : null,
      submittedAt:recorded?.submittedAt ?? null,
      feedback:hasFeedback,
    });
  }
  return output.sort((a,b)=>a.studentName.localeCompare(b.studentName) ||
    a.assignmentTitle.localeCompare(b.assignmentTitle) || a.studentId.localeCompare(b.studentId) ||
    a.assignmentId.localeCompare(b.assignmentId));
}

/** Prevent spreadsheet formula execution when teachers open an exported CSV. */
export function csvField(value: string | number | null): string {
  const raw = value === null ? "" : String(value);
  const safe = /^[\s\uFEFF]*[=+@\-]/u.test(raw) || /^[\t\r\n]/u.test(raw) ? "'" + raw : raw;
  return '"' + safe.replace(/"/g,'""') + '"';
}

export function gradebookCsv(rows: readonly GradebookRow[]): string {
  const records = [
    ["Student","Activity","Status","Correct","Total","Accuracy %","Due date (UTC)","Submitted at (UTC)","Instructor feedback"],
    ...rows.map(row => [
      row.studentName, row.assignmentTitle, row.status,
      row.correct === null ? "" : String(row.correct),
      row.total === null ? "" : String(row.total),
      row.accuracy === null ? "" : String(row.accuracy),
      row.dueAt ?? "",row.submittedAt ?? "",
      row.status !== "submitted" ? "Not applicable" : row.feedback ? "Provided" : "Needs feedback",
    ]),
  ];
  return "\uFEFF" + records.map(row=>row.map(csvField).join(",")).join("\r\n")+"\r\n";
}

export function gradebookCounts(rows: readonly GradebookRow[]) {
  return {
    total: rows.length,
    submitted:rows.filter(row=>row.status==="submitted").length,
    overdue:rows.filter(row=>row.status==="overdue").length,
    pending:rows.filter(row=>row.status==="pending").length,
  };
}
