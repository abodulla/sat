import test from "node:test";
import assert from "node:assert/strict";
import {
  requestedRole,
  parseExamTrack,
  canCreateClassroom,
  canJoinClassroom,
  legacyRole,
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

test("registration and onboarding accept exactly the supported exam tracks",()=>{
  assert.equal(parseExamTrack("sat"),"sat");
  for(const exam of ["SAT","est-i","act","est",null,"ap",undefined,{},["act"]])
    assert.equal(parseExamTrack(exam),null);
});

test("parent and center are distinct accounts, not instructor classroom owners",()=>{
  assert.equal(requestedRole("parent"),"parent");
  assert.equal(requestedRole("center"),"center");
  for(const role of ["parent","center"] as const){
    assert.equal(canCreateClassroom(role),false);
    assert.equal(canJoinClassroom(role),false);
  }
});
