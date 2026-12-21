import assert from "node:assert/strict";
import test from "node:test";
import type { Classroom, ClassAssignment, ClassroomSubmission } from "../lib/academy.ts";
import {
  assignmentDueSoon, assignmentStatus, assignmentSummary, filterStudentAssignments, projectStudentAssignments,
  type AssignmentFilters,
} from "../lib/domain/student-assignments.ts";

const now = Date.parse("2026-12-09T12:00:00Z");
const assignment = (id: string, dueAt: string | null, kind: ClassAssignment["kind"] = "assignment"): ClassAssignment => ({
  id, title: "SAT " + id, description: "Practice " + id, kind, section: "math", difficulty: "all",
  questionIds: ["private-question"], customQuestions: [], durationMinutes: 30, dueAt,
  createdAt: "2026-12-01T10:00:00Z", materialsDeclaration: "original",
});
const submission = (assignmentId: string, studentId: string): ClassroomSubmission => ({
  id: studentId + ":" + assignmentId, assignmentId, studentId, studentName: studentId,
  startedAt: "2026-12-05T10:00:00Z", submittedAt: "2026-12-05T10:20:00Z",
  seconds: 1200, correct: 1, total: 1, review: [], optInLeaderboard: false, alias: "",
  teacherFeedback: "Private teacher comment",
});
const room = (id: string, assignments: ClassAssignment[], submissions: ClassroomSubmission[]): Classroom => ({
  id, name: "Class " + id, description: "", teacherId: "teacher", teacherName: "Instructor",
  code: "PRIVATE", createdAt: "2026-12-01T00:00:00Z", members: [], assignments, submissions,
});
const rooms = [
  room("algebra", [assignment("soon", "2026-12-10T12:00:00Z", "quiz"), assignment("closed", "2026-12-08T12:00:00Z"), assignment("submitted", "2026-12-01T12:00:00Z")],
    [submission("soon", "another-student"), submission("submitted", "me")]),
  room("advanced", [assignment("undated", null, "exam"), assignment("later", "2026-12-18T12:00:00Z")], []),
];
const filters: AssignmentFilters = { roomId: null, status: "all", kind: "all", query: "", sort: "priority" };

test("cross-class projection includes only the student's submission summary and no private answers or join codes", () => {
  const items = projectStudentAssignments(rooms, "me");
  assert.equal(items.length, 5);
  assert.equal(items.find(item => item.id === "soon")?.submission, null);
  assert.deepEqual(items.find(item => item.id === "submitted")?.submission, {
    submittedAt: "2026-12-05T10:20:00Z", correct: 1, total: 1, hasFeedback: true, hasRubric: false,
  });
  const serialized = JSON.stringify(items);
  for (const forbidden of ["another-student", "Private teacher comment", "private-question", "PRIVATE", "studentId", "questionIds", "customQuestions", "review", "teacherId"]) {
    assert.equal(serialized.includes(forbidden), false, forbidden + " must not leak");
  }
});

test("status and seven-day deadlines exclude submitted work and undated activities", () => {
  const items = projectStudentAssignments(rooms, "me");
  assert.deepEqual(assignmentSummary(items, now), { open: 3, submitted: 1, closed: 1, dueSoon: 1 });
  assert.equal(assignmentStatus(items.find(item => item.id === "submitted")!, now), "submitted");
  assert.equal(assignmentStatus(items.find(item => item.id === "closed")!, now), "closed");
  assert.equal(assignmentDueSoon(items.find(item => item.id === "undated")!, now), false);
  assert.equal(assignmentDueSoon(items.find(item => item.id === "soon")!, now), true);
  const boundary = { ...items[0], dueAt: new Date(now + 7 * 86400000).toISOString() };
  assert.equal(assignmentDueSoon(boundary, now), true);
  assert.equal(assignmentDueSoon({ ...boundary, dueAt: new Date(now + 7 * 86400000 + 1).toISOString() }, now), false);
});

test("filters combine across classrooms and priority sorting leaves the source untouched", () => {
  const items = projectStudentAssignments(rooms, "me");
  const initial = items.map(item => item.id);
  assert.deepEqual(filterStudentAssignments(items, filters, now).map(item => item.id), ["soon", "later", "undated", "closed", "submitted"]);
  assert.deepEqual(filterStudentAssignments(items, { ...filters, status: "due-soon" }, now).map(item => item.id), ["soon"]);
  assert.deepEqual(filterStudentAssignments(items, { ...filters, roomId: "advanced", kind: "exam", query: " ADVANCED " }, now).map(item => item.id), ["undated"]);
  assert.deepEqual(filterStudentAssignments(items, { ...filters, roomId: "algebra", status: "submitted" }, now).map(item => item.id), ["submitted"]);
  assert.deepEqual(items.map(item => item.id), initial);
});
