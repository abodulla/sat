import {eligible,workState,type WorkRules} from "./teaching.ts";
import { learnerDeadline } from "./classroom-attempt-timing.ts";
/** Private classroom gradebook. Work from instructor-authorized room snapshots only. */
import { classroomSubmissionKey, latestClassroomSubmissions } from "./classroom-submission-index.ts";
export interface GradebookRoom {
  members: readonly {id: string; name: string}[];
  assignments: readonly {id: string; title: string; rules?:WorkRules; dueAt: string | null; extensions?: Record<string, string>}[];
  submissions: readonly {
    id: string; studentId: string; assignmentId: string;
    submittedAt: string; correct: number; total: number;
    teacherFeedback?: string;
    teacherRubric?: unknown;
  }[];
}
export type GradebookStatus = ReturnType<typeof workState>;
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
  const submissions = latestClassroomSubmissions(room);
  const output: GradebookRow[] = [];
  for (const student of members) for (const assignment of assignments) {
    if(!eligible(assignment,student.id))continue;
    const result = submissions.get(classroomSubmissionKey(student.id,assignment.id));
    const dueAt = learnerDeadline(assignment, student.id);
    const status=workState(assignment,student.id,result,now);
    const recorded=status==="submitted"||status==="late"?result:undefined;
    if (filter.status && filter.status !== status) continue;
    const hasFeedback=Boolean(recorded?.teacherFeedback?.trim() || recorded?.teacherRubric);
    // Only submitted work is eligible for instructor feedback review.
    if(filter.feedbackStatus && (!recorded ||
      (filter.feedbackStatus==="provided")!==hasFeedback))continue;
    output.push({
      studentId:student.id, studentName:student.name,
      submissionId:recorded?.id??null,
      assignmentId:assignment.id, assignmentTitle:assignment.title,
      dueAt, status,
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
      row.status !== "submitted" && row.status!=="late" ? "Not applicable" : row.feedback ? "Provided" : "Needs feedback",
    ]),
  ];
  return "\uFEFF" + records.map(row=>row.map(csvField).join(",")).join("\r\n")+"\r\n";
}

/** Count learner states exactly as the instructor's filtered report does.
 * Keep all unfinished work for exit tickets separate from past-due work. */
export function teachingOverview(room: GradebookRoom, asOf = new Date()) {
  const tasks = new Map(room.assignments.map(({id}) => [id, {
    members: [] as string[], submitted: 0, missing: 0, overdue: 0, late: 0,
  }]));
  for (const row of buildGradebook(room, {}, asOf)) {
    if (row.status === "excused") continue;
    const task = tasks.get(row.assignmentId)!;
    task.members.push(row.studentId);
    if (row.submissionId !== null) task.submitted++;
    else task.missing++;
    if (row.status === "overdue") task.overdue++;
    if (row.status === "late") task.late++;
  }
  return tasks;
}

export function gradebookCounts(rows: readonly GradebookRow[]) {
  return {
    ...Object.fromEntries(["late","missing","excused","incomplete","ungraded","saved"].flatMap(s=>{const count=rows.filter(r=>r.status===s).length;return count?[[s,count]]:[]})),
    total: rows.length,
    submitted:rows.filter(row=>row.status==="submitted").length,
    overdue:rows.filter(row=>row.status==="overdue").length,
    pending:rows.filter(row=>row.status==="pending").length,
  };
}
