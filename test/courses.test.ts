import test from "node:test";
import assert from "node:assert/strict";
import {
  cleanTemplate,
  configureInstitutional,
  courseLock,
  openingDates,
} from "../lib/domain/courses.ts";
import { CONCEPT_LESSONS, conceptLessonSkill } from "../lib/domain/concepts.ts";
import { SAT_SKILLS } from "../lib/domain/sat-skills.ts";

const draft = {
  title: "  Algebra for SAT  ",
  description: "Build and check equations.",
  activities: [
    {
      id: "old1",
      kind: "lesson",
      skill: "linear-one",
      count: 0,
      prerequisites: [],
      student: "Private",
      open: "2024-01-02",
    },
    {
      id: "old2",
      kind: "practice",
      skill: "linear-one",
      count: 2,
      prerequisites: ["old1"],
      grades: [99],
    },
    {
      id: "old3",
      kind: "quiz",
      skill: "linear-one",
      count: 2,
      prerequisites: ["old1", "old2"],
      review: ["Private"],
    },
  ],
};

test("portfolio and institutional copies keep only reusable activities and local prerequisite references", () => {
  const clean = cleanTemplate({
    ...draft,
    assigned: [{ learner: "Private" }],
    teacher: "Private",
    grades: [4],
    opens: ["2024-01-02"],
    id: "Private",
  });
  assert.deepEqual(clean, {
    title: "Algebra for SAT",
    description: draft.description,
    activities: [
      {
        id: "a1",
        kind: "lesson",
        skill: "linear-one",
        count: 0,
        prerequisites: [],
      },
      {
        id: "a2",
        kind: "practice",
        skill: "linear-one",
        count: 2,
        prerequisites: ["a1"],
      },
      {
        id: "a3",
        kind: "quiz",
        skill: "linear-one",
        count: 2,
        prerequisites: ["a1", "a2"],
      },
    ],
  });
  assert.deepEqual(cleanTemplate(clean), clean);
});
test("sequences reject duplicate, forward, cyclic and unsupported references", () => {
  const [lesson, practice, quiz] = draft.activities;
  for (const activities of [
    [],
    [practice, lesson],
    [lesson, lesson],
    [lesson, quiz],
    [lesson, { ...practice, prerequisites: ["old1", "old1"] }],
    [{ ...lesson, prerequisites: ["old1"] }],
    [{ ...lesson, skill: "unknown" }],
    [{ ...lesson, kind: "constructor" }],
    [lesson, { ...practice, count: 0 }],
    [lesson, { ...practice, count: 1.5 }],
    Array(17).fill(lesson),
  ]) {
    assert.throws(() => cleanTemplate({ ...draft, activities }));
  }
});
test("fresh dates and prerequisite locks are enforced independently", () => {
  const t = cleanTemplate(draft);
  const today = "2027-01-01";
  const dates = openingDates(t, ["", "2027-01-02", ""], today);
  assert.deepEqual(dates, [today, "2027-01-02", today]);
  const first = { a1: { completedAt: today } };
  assert.equal(
    courseLock(t.activities[1], dates[1], first, today),
    "Scheduled",
  );
  assert.match(courseLock(t.activities[2], dates[2], first, today)!, /step 2/);
  assert.equal(
    courseLock(t.activities[1], dates[1], first, "2027-01-02"),
    undefined,
  );
  assert.equal(
    courseLock(
      t.activities[2],
      dates[2],
      { ...first, a2: { completedAt: today, correct: 0 } },
      today,
    ),
    undefined,
  );
  for (const invalid of [
    [],
    ["", "2027-02-29", ""],
    ["", "2026-12-31", ""],
    ["", null, ""],
    ["", "2027-01-01T00:00Z", ""],
  ])
    assert.throws(() => openingDates(t, invalid, today));
});
test("every lesson skill offered in the course editor maps to a real lesson", () => {
  for (const skill of SAT_SKILLS)
    assert.ok(
      CONCEPT_LESSONS.some((l) => conceptLessonSkill(l) === skill.id),
      skill.id,
    );
});

test("institutional copies accept fresh prerequisites and reject unreviewed activity changes", () => {
  const base = cleanTemplate(draft);
  const updated = structuredClone(base);
  updated.activities[2].prerequisites = ["a1"];
  assert.deepEqual(configureInstitutional(base, updated), updated);
  assert.throws(() =>
    configureInstitutional(base, { ...updated, description: "Unapproved" }),
  );
  updated.activities[2].skill = "linear-two";
  assert.throws(() => configureInstitutional(base, updated));
});
