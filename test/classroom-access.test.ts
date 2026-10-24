import test from "node:test";
import assert from "node:assert/strict";
import type { Classroom } from "../lib/academy.ts";
import {
  classroomRole,
  classroomMembershipStatus,
  requireClassroomOwner,
  classroomFileName,
  validateClassroomFile,
  MAX_CLASSROOM_FILE_BYTES,
} from "../lib/server/classroom-access.ts";

function classroom(): Classroom {
  return {
    id: "room-1",
    name: "Private classroom",
    description: "",
    teacherId: "owner",
    teacherName: "Instructor",
    code: "A1B2C3D4E5",
    createdAt: "2026-10-24T00:00:00Z",
    members: [
      { id: "approved", name: "Student", joinedAt: "2026-10-24T00:00:00Z" },
    ],
    pendingMembers: [
      { id: "pending", name: "Applicant", joinedAt: "2026-10-24T00:00:00Z" },
    ],
    assignments: [],
    submissions: [],
  };
}

test("only the owning instructor can edit a classroom or its files", () => {
  const room = classroom();
  assert.equal(
    classroomRole(room, { id: "owner", role: "instructor" }),
    "teacher",
  );
  assert.doesNotThrow(() =>
    requireClassroomOwner(room, { id: "owner", role: "instructor" }),
  );
  for (const actor of [
    { id: "other-instructor", role: "instructor" as const },
    { id: "approved", role: "student" as const },
    { id: "pending", role: "student" as const },
    { id: "owner", role: "student" as const },
  ])
    assert.throws(
      () => requireClassroomOwner(room, actor),
      /Only this classroom's instructor/,
    );
});

test("pending requests never grant access to classroom materials", () => {
  const room = classroom();
  assert.equal(classroomRole(room, { id: "pending", role: "student" }), null);
  assert.equal(
    classroomMembershipStatus(room, { id: "pending", role: "student" }),
    "pending",
  );
  assert.equal(
    classroomMembershipStatus(room, { id: "approved", role: "student" }),
    "approved",
  );
  assert.equal(
    classroomMembershipStatus(room, { id: "outsider", role: "student" }),
    null,
  );
});

test("legacy approved members remain approved without a pending-members field", () => {
  const room = classroom();
  delete room.pendingMembers;
  assert.equal(
    classroomRole(room, { id: "approved", role: "student" }),
    "student",
  );
  assert.equal(
    classroomMembershipStatus(room, { id: "approved", role: "student" }),
    "approved",
  );
});

test("an instructor cannot inherit student access from another instructor's classroom", () => {
  const room = classroom();
  assert.equal(
    classroomRole(room, { id: "approved", role: "instructor" }),
    null,
  );
  assert.equal(
    classroomMembershipStatus(room, { id: "pending", role: "instructor" }),
    null,
  );
});

test("file policy sanitizes attachment names and rejects active or oversized uploads", () => {
  assert.equal(classroomFileName("../../lesson.pdf"), "lesson.pdf");
  assert.equal(classroomFileName('lesson"\r\n.html'), "lesson___.html");
  assert.doesNotThrow(() =>
    validateClassroomFile(
      "lesson.pdf",
      "application/pdf",
      MAX_CLASSROOM_FILE_BYTES,
    ),
  );
  assert.throws(
    () => validateClassroomFile("lesson.pdf", "application/pdf", 0),
    /nonempty/,
  );
  assert.throws(
    () =>
      validateClassroomFile(
        "lesson.pdf",
        "application/pdf",
        MAX_CLASSROOM_FILE_BYTES + 1,
      ),
    /1 MiB/,
  );
  assert.throws(
    () => validateClassroomFile("lesson.html", "text/html", 12),
    /Allowed files/,
  );
  assert.throws(
    () => validateClassroomFile("lesson.pdf", "text/html", 12),
    /Allowed files/,
  );
  assert.throws(
    () => validateClassroomFile("lesson.exe", "application/pdf", 12),
    /Allowed files/,
  );
});

test("multipart classroom uploads are bounded and parsed without trusting Content-Length", async () => {
  const { readClassroomUpload } =
    await import("../lib/server/classroom-upload.ts");
  const form = new FormData();
  form.set(
    "file",
    new File(["Original lesson notes"], "lesson.txt", { type: "text/plain" }),
  );
  const file = await readClassroomUpload(
    new Request("http://local.test/upload", { method: "POST", body: form }),
  );
  assert.equal(file.name, "lesson.txt");
  assert.equal(await file.text(), "Original lesson notes");
  const oversized = new Request("http://local.test/upload", {
    method: "POST",
    headers: {
      "content-type": "multipart/form-data; boundary=example",
      "content-length": "10",
    },
    body: new Uint8Array(MAX_CLASSROOM_FILE_BYTES + 64 * 1024 + 1),
  });
  await assert.rejects(
    () => readClassroomUpload(oversized),
    /Upload is too large/,
  );
  const missing = new Request("http://local.test/upload", {
    method: "POST",
    body: new FormData(),
  });
  await assert.rejects(() => readClassroomUpload(missing), /Choose a file/);
  const wrong = new Request("http://local.test/upload", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  await assert.rejects(() => readClassroomUpload(wrong), /upload form/);
});
