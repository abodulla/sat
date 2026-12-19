import type { Classroom } from "../academy.ts";

export type AssignmentStatus = "open" | "submitted" | "closed";
export type AssignmentKind = "assignment" | "quiz" | "exam";
export type AssignmentSort = "priority" | "newest";
export type StudentAssignment = {
  id: string;
  roomId: string;
  roomName: string;
  teacherName: string;
  title: string;
  description: string;
  kind: AssignmentKind;
  section: "rw" | "math" | "all";
  count: number;
  durationMinutes: number;
  dueAt: string | null;
  createdAt: string;
  submission: {
    submittedAt: string;
    correct: number;
    total: number;
    hasFeedback: boolean;
    hasRubric: boolean;
  } | null;
};
export type StudentAssignmentDirectory = {
  assignments: StudentAssignment[];
  classrooms: { id: string; name: string }[];
  pendingEnrollmentCount: number;
  unavailableCount: number;
  asOf: string;
};
export type AssignmentFilters = {
  roomId: string | null;
  status: AssignmentStatus | "due-soon" | "all";
  kind: AssignmentKind | "all";
  query: string;
  sort: AssignmentSort;
};
type SourceRoom = Pick<Classroom, "id" | "name" | "teacherName" | "assignments" | "submissions">;
const timestamp = (date: string | null) => {
  const value = Date.parse(date ?? "");
  return Number.isFinite(value) ? value : Infinity;
};
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Call only with classrooms independently authorized for the signed-in student.
 * Explicitly project metadata; never spread an assignment or a submission into this response.
 */
export function projectStudentAssignments(rooms: readonly SourceRoom[], studentId: string): StudentAssignment[] {
  return rooms.flatMap(room => {
    const own = new Map<string, SourceRoom["submissions"][number]>();
    for (const submission of room.submissions) {
      if (submission.studentId !== studentId) continue;
      const previous = own.get(submission.assignmentId);
      if (!previous || submission.submittedAt >= previous.submittedAt) own.set(submission.assignmentId, submission);
    }
    return room.assignments.map(assignment => {
      const submission = own.get(assignment.id);
      return {
        id: assignment.id,
        roomId: room.id,
        roomName: room.name,
        teacherName: room.teacherName,
        title: assignment.title,
        description: assignment.description,
        kind: assignment.kind,
        section: assignment.section,
        count: assignment.questionIds.length + assignment.customQuestions.length,
        durationMinutes: assignment.durationMinutes,
        dueAt: assignment.dueAt,
        createdAt: assignment.createdAt,
        submission: submission ? {
          submittedAt: submission.submittedAt,
          correct: submission.correct,
          total: submission.total,
          hasFeedback: Boolean(submission.teacherFeedback?.trim()),
          hasRubric: Boolean(submission.teacherRubric),
        } : null,
      };
    });
  });
}

export function assignmentStatus(item: StudentAssignment, now: number): AssignmentStatus {
  if (item.submission) return "submitted";
  return timestamp(item.dueAt) < now ? "closed" : "open";
}
export function assignmentDueSoon(item: StudentAssignment, now: number): boolean {
  return assignmentStatus(item, now) === "open" && timestamp(item.dueAt) <= now + WEEK_MS;
}
export function assignmentSummary(items: readonly StudentAssignment[], now: number) {
  return items.reduce((summary, item) => {
    const status = assignmentStatus(item, now);
    summary[status]++;
    if (assignmentDueSoon(item, now)) summary.dueSoon++;
    return summary;
  }, { open: 0, submitted: 0, closed: 0, dueSoon: 0 });
}
export function filterStudentAssignments(items: readonly StudentAssignment[], filters: AssignmentFilters, now: number): StudentAssignment[] {
  const query = filters.query.trim().toLocaleLowerCase("en-US");
  const priority: Record<AssignmentStatus, number> = { open: 0, closed: 1, submitted: 2 };
  return items.filter(item =>
    (filters.roomId === null || item.roomId === filters.roomId)
    && (filters.kind === "all" || filters.kind === item.kind)
    && (filters.status === "all" || (filters.status === "due-soon" ? assignmentDueSoon(item, now) : assignmentStatus(item, now) === filters.status))
    && (!query || [item.title, item.description, item.roomName, item.teacherName, item.kind].some(value => value.toLocaleLowerCase("en-US").includes(query)))
  ).sort((a, b) => {
    if (filters.sort === "priority") {
      const statusA = assignmentStatus(a, now), statusB = assignmentStatus(b, now);
      const rank = priority[statusA] - priority[statusB];
      if (rank) return rank;
      if (statusA === "submitted") {
        const submitted = (b.submission?.submittedAt ?? "").localeCompare(a.submission?.submittedAt ?? "");
        if (submitted) return submitted;
      } else {
        const deadlines = statusA === "closed" ? timestamp(b.dueAt) - timestamp(a.dueAt) : timestamp(a.dueAt) - timestamp(b.dueAt);
        if (deadlines) return deadlines;
      }
    }
    return b.createdAt.localeCompare(a.createdAt) || a.roomName.localeCompare(b.roomName) || a.title.localeCompare(b.title) || a.roomId.localeCompare(b.roomId) || a.id.localeCompare(b.id);
  });
}
