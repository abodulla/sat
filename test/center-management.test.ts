import test from "node:test";
import assert from "node:assert/strict";
import { book, importPreview } from "../lib/domain/teaching.ts";
import type { Classroom, ClassroomMember } from "../lib/academy.ts";
import {
  canManageCenterClassroom,
  projectDuties,
  canReport,
  centerJoinConsent,
  hasCenterEnrollmentConsent,
  managedClassroomProjection,
} from "../lib/domain/center-management.ts";
import {
  classroomRole,
  requireClassroomOwner,
} from "../lib/server/classroom-access.ts";
import { requestClassroomEnrollment } from "../lib/client/classroom-join.ts";

const at = "2026-12-05T10:00:00Z";
const center = { id: "center-a", role: "center" as const };
function member(id: string, acknowledged = true): ClassroomMember {
  return {
    id,
    name: id,
    joinedAt: at,
    ...(acknowledged
      ? {
          centerConsent: {
            centerId: center.id,
            version: 1 as const,
            acknowledgedAt: at,
          },
        }
      : {}),
  };
}
function classroom(): Classroom {
  return {
    id: "classroom",
    name: "SAT cohort",
    description: "Class schedule",
    code: "A1B2C3D4E5",
    teacherId: "teacher",
    teacherName: "Instructor",
    createdAt: at,
    centerManagement: {
      centerId: center.id,
      centerName: "Learning center",
      proposalId: "proposal",
      status: "active",
      instructorApprovedAt: at,
      revision: "grant-a",
    },
    members: [member("learner"), member("PRIVATE_UNACKNOWLEDGED_NAME", false)],
    pendingMembers: [
      member("applicant"),
      member("PRIVATE_UNACKNOWLEDGED_REQUEST", false),
    ],
    assignments: [],
    submissions: [
      {
        id: "private-result",
        assignmentId: "private-assignment",
        studentId: "learner",
        studentName: "learner",
        submittedAt: at,
        startedAt: at,
        seconds: 100,
        correct: 4,
        total: 5,
        review: [],
        teacherFeedback: "PRIVATE_INSTRUCTOR_FEEDBACK",
        optInLeaderboard: false,
        alias: "PRIVATE_ALIAS",
      },
    ],
    events: [
      {
        id: "event",
        title: "Algebra workshop",
        description: "Bring a calculator",
        kind: "lesson",
        startsAt: at,
        endsAt: null,
        createdAt: at,
        createdBy: "Instructor",
      },
    ],
    attendance: [
      {
        studentId: "learner",
        date: "2026-12-05",
        status: "late",
        note: "PRIVATE_ATTENDANCE_NOTE",
        updatedAt: at,
      },
      {
        studentId: "PRIVATE_UNACKNOWLEDGED_NAME",
        date: "2026-12-05",
        status: "absent",
        note: "PRIVATE_NOTE",
        updatedAt: at,
      },
    ],
  };
}

test("legacy classroom and aggregate connection alone grant no management rights", () => {
  const room = classroom();
  delete room.centerManagement;
  assert.equal(canManageCenterClassroom(room, center), false);
  assert.equal(centerJoinConsent(room, undefined, at), undefined);
  assert.throws(
    () => managedClassroomProjection(room, center, "revision"),
    /not authorized/,
  );
  assert.equal(
    classroomRole(room, { id: "teacher", role: "instructor" }),
    "teacher",
  );
  assert.equal(
    classroomRole(room, { id: "learner", role: "student" }),
    "student",
  );
});

test("per-class management requires the exact center and never grants ordinary teacher access", () => {
  const room = classroom();
  assert.equal(canManageCenterClassroom(room, center), true);
  for (const actor of [
    { id: "other-center", role: "center" as const },
    { id: center.id, role: "instructor" as const },
    { id: center.id, role: "student" as const },
    { id: center.id, role: "admin" as const },
    { id: center.id },
  ])
    assert.equal(canManageCenterClassroom(room, actor), false);
  assert.equal(classroomRole(room, center), null);
  assert.throws(
    () => requireClassroomOwner(room, center),
    /Only this classroom's instructor/,
  );
});

test("revoking management blocks the projection while preserving teaching and enrollment records", () => {
  const room = classroom();
  const records = JSON.stringify({
    members: room.members,
    pending: room.pendingMembers,
    assignments: room.assignments,
    submissions: room.submissions,
    attendance: room.attendance,
    events: room.events,
  });
  room.centerManagement = {
    ...room.centerManagement!,
    status: "revoked",
    revision: "grant-b",
  };
  assert.equal(canManageCenterClassroom(room, center), false);
  assert.throws(
    () => managedClassroomProjection(room, center, "revision"),
    /not authorized/,
  );
  assert.equal(
    JSON.stringify({
      members: room.members,
      pending: room.pendingMembers,
      assignments: room.assignments,
      submissions: room.submissions,
      attendance: room.attendance,
      events: room.events,
    }),
    records,
  );
  assert.equal(
    classroomRole(room, { id: "learner", role: "student" }),
    "student",
  );
});

test("institutional enrollment requires explicit acknowledgement for the exact center and version", () => {
  const room = classroom();
  for (const input of [
    undefined,
    null,
    {},
    { centerId: "other", version: 1 },
    { centerId: center.id, version: 2 },
  ])
    assert.throws(
      () => centerJoinConsent(room, input, at),
      /Review and accept/,
    );
  const consent = centerJoinConsent(
    room,
    { centerId: center.id, version: 1 },
    at,
  );
  assert.deepEqual(consent, {
    centerId: center.id,
    version: 1,
    acknowledgedAt: at,
  });
  assert.equal(
    hasCenterEnrollmentConsent(room, {
      ...member("student", false),
      centerConsent: consent,
    }),
    true,
  );
  assert.equal(
    hasCenterEnrollmentConsent(room, member("student", false)),
    false,
  );
  assert.equal(
    hasCenterEnrollmentConsent(room, {
      ...member("student"),
      centerConsent: { ...consent!, acknowledgedAt: "invalid" },
    }),
    false,
  );
  assert.equal(
    hasCenterEnrollmentConsent(room, {
      ...member("student"),
      centerConsent: { ...consent!, centerId: "other" },
    }),
    false,
  );
});

test("managed projection includes only acknowledged roster and operational fields", () => {
  const projection = managedClassroomProjection(
    classroom(),
    center,
    "visible-revision",
  );
  assert.deepEqual(
    projection.members.map((item) => item.id),
    ["learner"],
  );
  assert.deepEqual(
    projection.pendingMembers.map((item) => item.id),
    ["applicant"],
  );
  assert.equal(projection.attendance.length, 1);
  assert.equal(projection.attendance[0].status, "late");
  assert.equal(projection.events[0].title, "Algebra workshop");
  assert.equal(projection.revision, "visible-revision");
  assert.doesNotMatch(
    JSON.stringify(projection),
    /PRIVATE_|submissions|teacherFeedback|review|correct|total|assignments|note|createdBy/,
  );
});

test("canceling managed enrollment disclosure makes no enrollment mutation", async (t) => {
  const calls: unknown[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (_input: unknown, options: RequestInit) => {
      calls.push(JSON.parse(options.body as string));
      return Response.json({
        preview: {
          id: "room",
          name: "SAT cohort",
          instructorName: "Teacher",
          center: {
            id: center.id,
            name: "Learning center",
            disclosureVersion: 1,
          },
        },
      });
    },
  );
  const result = await requestClassroomEnrollment("A1B2C3D4E5", (message) => {
    assert.match(message, /Learning center/);
    assert.match(message, /attendance/);
    return false;
  });
  assert.equal(result, null);
  assert.deepEqual(calls, [{ action: "join-preview", code: "A1B2C3D4E5" }]);
});

test("accepted managed enrollment sends matching acknowledgement through verified requests", async (t) => {
  const calls: Record<string, unknown>[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (_input: unknown, options: RequestInit) => {
      assert.equal(new Headers(options.headers).get("x-sat-request"), "1");
      assert.equal(options.credentials, "same-origin");
      const input = JSON.parse(options.body as string);
      calls.push(input);
      return Response.json(
        input.action === "join-preview"
          ? {
              preview: {
                id: "room",
                name: "SAT cohort",
                instructorName: "Teacher",
                center: {
                  id: center.id,
                  name: "Learning center",
                  disclosureVersion: 1,
                },
              },
            }
          : { id: "room", status: "pending" },
      );
    },
  );
  assert.deepEqual(await requestClassroomEnrollment("A1B2C3D4E5", () => true), {
    id: "room",
    status: "pending",
  });
  assert.deepEqual(calls[1], {
    action: "join",
    code: "A1B2C3D4E5",
    centerConsent: { centerId: center.id, version: 1 },
  });
});

test("standalone enrollment keeps its original request shape and needs no center confirmation", async (t) => {
  const calls: Record<string, unknown>[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (_input: unknown, options: RequestInit) => {
      const input = JSON.parse(options.body as string);
      calls.push(input);
      return Response.json(
        input.action === "join-preview"
          ? {
              preview: {
                id: "room",
                name: "Standalone",
                instructorName: "Teacher",
                center: null,
              },
            }
          : { id: "room", status: "pending" },
      );
    },
  );
  assert.deepEqual(
    await requestClassroomEnrollment("A1B2C3D4E5", () =>
      assert.fail("Standalone class should not ask for center permission"),
    ),
    { id: "room", status: "pending" },
  );
  assert.deepEqual(calls[1], { action: "join", code: "A1B2C3D4E5" });
});

test("failed enrollment preview never proceeds to a join mutation", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls += 1;
    return Response.json({ error: "Classroom unavailable" }, { status: 403 });
  });
  await assert.rejects(
    () => requestClassroomEnrollment("A1B2C3D4E5", () => true),
    /Classroom unavailable/,
  );
  assert.equal(calls, 1);
});

test("a center connection alone never shares an instructor's other classrooms", () => {
  const managed = classroom();
  const personal = { ...managed, id: "personal", centerManagement: undefined };
  assert.equal(canReport(personal, center.id), false);
  assert.equal(canReport(managed, "different-center"), false);
  managed.centerManagement!.scopes = ["attendance"];
  assert.equal(canReport(managed, center.id), false);
  managed.centerManagement!.scopes = ["reporting"];
  assert.deepEqual(
    [personal, managed].filter(room => canReport(room, center.id)).map(room => room.id),
    [managed.id],
  );
  managed.centerManagement!.status = "revoked";
  assert.equal(canReport(managed, center.id), false);
});

test("classroom responsibilities independently narrow the center projection", () => {
  for (const scope of [
    "attendance",
    "enrollment",
    "schedule",
    "reporting",
  ] as const) {
    const room = classroom();
    room.centerManagement!.scopes = [scope];
    const view = managedClassroomProjection(room, center, "revision");
    assert.equal(!!view.code, scope === "enrollment");
    assert.equal(!!view.pendingMembers.length, scope === "enrollment");
    assert.equal(
      !!view.members.length,
      scope === "attendance" || scope === "enrollment",
    );
    assert.equal(!!view.events.length, scope === "schedule");
    assert.equal(!!view.attendance.length, scope === "attendance");
    assert.doesNotMatch(
      JSON.stringify(view),
      /PRIVATE_|submissions|teacherFeedback/,
    );
  }
});

test("active offers reserve the last seat without disclosing requests to schedule staff", () => {
  const room = classroom();
  room.capacity = room.members.length + 1;
  const expires = Date.now() + 60_000;
  book(room).offers.push({ student: "applicant", expires });
  const view = () => managedClassroomProjection(room, center, "revision");
  assert.equal(view().full, true);
  assert.equal(view().pendingMembers[0].offeredUntil, expires);
  const schedule = projectDuties(view(), ["schedule"]);
  assert.deepEqual(schedule.pendingMembers, []);
  assert.equal(schedule.full, false);
  book(room).offers[0].expires = Date.now() - 1;
  assert.equal(view().full, false);
  assert.equal(view().pendingMembers[0].offeredUntil, undefined);
});

test("a mismatched import row does not suppress the first confirmed request", () => {
  const room = classroom();
  const rows = importPreview(
    "applicant,wrong\napplicant,applicant\napplicant,applicant\nlearner,learner",
    room.members, room.pendingMembers!,
  );
  assert.deepEqual(rows.map((row) => row.status),
    ["Invalid or unconfirmed", "Ready", "Duplicate", "Already enrolled"]);
});
