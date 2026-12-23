import assert from "node:assert/strict";
import { test } from "node:test";
import { advanceSetup, parseSetup, sessionSetup, type SignupProfile } from "../lib/domain/account-setup.ts";

test("role-specific profile fields are optional and cannot override account permissions", () => {
  for (const role of ["parent", "student", "instructor", "center"] as const) {
    assert.deepEqual(parseSetup({}, role), {
      role,
      stage: "welcome",
      revision: 0,
    });
    for (const bad of [
      null,
      [],
      { stage: "complete" },
      { role: "admin" },
      { googleSubject: "another" },
      { revision: 8 },
    ])
      assert.equal(parseSetup(bad, role), null);
  }
  assert.equal(parseSetup({ specialty: "Math" }, "parent"), null);
  assert.equal(parseSetup({ specialty: "Math" }, "center"), null);
  assert.equal(
    parseSetup({ specialty: "Math" }, "instructor")?.specialty,
    "Math",
  );
  assert.equal(
    parseSetup({ organization: "  Cairo " }, "center")?.organization,
    "Cairo",
  );
  assert.equal(parseSetup({ organization: "\n" }, "center"), null);
});
test("optional goals are valid SAT sections totaling the chosen score", () => {
  const data = {
    method: "lessons",
    explanation: "example",
    sectionGoals: { math: 740, rw: 610 },
  };
  const current = parseSetup(data, "student", 1350)!;
  assert.deepEqual(current.sectionGoals, data.sectionGoals);
  for (const sectionGoals of [
    { rw: 540 },
    { rw: 610, math: 750 },
    { rw: 605, math: 745 },
    { rw: 500, math: 850 },
    { rw: "610", math: 740 },
    { ...data.sectionGoals, role: "student" },
  ])
    assert.equal(parseSetup({ sectionGoals }, "student", 1350), null);
  for (const bad of [
    { method: "unknown" },
    { explanation: "constructor" },
    { method: "__proto__" },
  ])
    assert.equal(parseSetup(bad, "student"), null);
  const next = advanceSetup(current, {
    expectedRevision: 0,
    stage: "personalize",
  })!;
  assert.equal(next.revision, 1);
  assert.equal(
    advanceSetup(next, { expectedRevision: 0, stage: "complete" }),
    null,
  );
  const done = advanceSetup(next, { expectedRevision: 1, stage: "complete" })!;
  assert.equal(
    advanceSetup(done, { expectedRevision: 2, stage: "welcome" }),
    null,
  );
  assert.equal(
    advanceSetup(parseSetup({}, "parent")!, {
      expectedRevision: 0,
      stage: "personalize",
    }),
    null,
  );
});

test("five-step signup stores private profile choices and keeps privileges server-controlled", () => {
  const profile: SignupProfile = { grade: "Grade 11", country: "EG", focus: ["rw", "math"] };
  const student = parseSetup({ profile }, "student")!;
  assert.deepEqual(student.profile, profile);
  for (const language of ["en", "ar"]) {
    const legacy = { ...profile, language };
    assert.deepEqual(parseSetup({ profile: legacy }, "student"), student);
    assert.deepEqual(sessionSetup({ ...student, profile: legacy }), student);
    assert.equal(legacy.language, language);
  }
  assert.equal(student.stage, "ready");
  assert.equal(
    advanceSetup(student, { expectedRevision: 0, stage: "complete" })?.stage,
    "complete",
  );
  for (const invalid of [
    null,
    [],
    { role: "admin" },
    { grade: "13" },
    { language: "unknown" },
    { country: "ZZ" },
    { tutor: true },
    { focus: [] },
    { focus: ["rw", "rw"] },
    { focus: ["other"] },
    { focus: "math" },
    { photo: "data:" },
  ])
    assert.equal(parseSetup({ profile: invalid }, "student"), null);
  for (const role of ["parent", "center", "instructor"] as const) {
    assert.equal(parseSetup({ profile }, role), null);
    const step = parseSetup({ profile: {} }, role)!;
    assert.equal(
      advanceSetup(step, { stage: "welcome", expectedRevision: 0 })?.stage,
      "welcome",
    );
    assert.equal(
      advanceSetup(step, { stage: "personalize", expectedRevision: 0 }),
      null,
    );
  }
  const tutor = { profile: { tutor: true } };
  assert.equal(parseSetup(tutor, "instructor")?.profile?.tutor, true);
  assert.equal(parseSetup(tutor, "parent"), null);
  assert.equal(parseSetup({ profile: { tutor: "true" } }, "instructor"), null);
  assert.equal(parseSetup({ ...tutor, approved: true }, "instructor"), null);
});

test("setup advances only between adjacent pages or to a final completion", () => {
  const ready = parseSetup({ profile: {} }, "student")!;
  const move = (setup: typeof ready, stage: string) =>
    advanceSetup(setup, { stage, expectedRevision: setup.revision });
  assert.equal(move(ready, "personalize"), null);
  const welcome = move(ready, "welcome")!;
  assert.equal(move(welcome, "welcome"), null);
  const personalize = move(welcome, "personalize")!;
  assert.equal(move(personalize, "personalize"), null);
  const back = move(personalize, "welcome")!;
  assert.equal(back.revision, 3);
  const done = move(back, "complete")!;
  assert.equal(done.revision, 4);
  for (const stage of ["complete", "welcome", "personalize", "ready"])
    assert.equal(move(done, stage), null);
});
