import test from "node:test";
import assert from "node:assert/strict";
import {
  requestedRole,
  parseExamTrack,
  canCreateClassroom,
  canJoinClassroom,
  legacyRole,
  normalizeInstructorInvitation,
} from "../lib/roles.ts";

test("student is the default role and cannot create classrooms", () => {
  assert.equal(requestedRole(undefined), "student");
  assert.equal(canCreateClassroom("student"), false);
  assert.equal(canJoinClassroom("student"), true);
  assert.equal(canCreateClassroom(undefined), false);
});
test("instructor creates classrooms but does not join student activities", () => {
  assert.equal(requestedRole("instructor"), "instructor");
  assert.equal(canCreateClassroom("instructor"), true);
  assert.equal(canJoinClassroom("instructor"), false);
});
test("unknown submitted roles cannot bypass the allowlist", () => {
  for (const role of [
    "teacher",
    "admin",
    "student, instructor",
    null,
    0,
    {},
    ["instructor"],
  ]) {
    assert.equal(requestedRole(role), null);
  }
});
test("previous classroom owners keep instructor permissions after account migration", () => {
  assert.equal(legacyRole(true), "instructor");
  assert.equal(legacyRole(false), "student");
});

test("pasted instructor invitations ignore whitespace, dashes, Unicode spaces and case", () => {
  assert.equal(
    normalizeInstructorInvitation(" rjhp-x95c 7ayb bdejw6u4p3ce "),
    "RJHPX95C7AYBBDEJW6U4P3CE",
  );
  assert.equal(
    normalizeInstructorInvitation(
      "ＲＪＨＰＸ９５Ｃ７ＡＹＢＢＤＥＪＷ６Ｕ４Ｐ３ＣＥ",
    ),
    "RJHPX95C7AYBBDEJW6U4P3CE",
  );
  assert.equal(normalizeInstructorInvitation(null), null);
  assert.equal(normalizeInstructorInvitation("x".repeat(257)), null);
});

test("registration and onboarding accept exactly the supported exam tracks",()=>{
  for(const exam of ["sat","est-i","act"])assert.equal(parseExamTrack(exam),exam);
  for(const exam of ["SAT","est",null,"ap",undefined,{},["act"]])
    assert.equal(parseExamTrack(exam),null);
});
