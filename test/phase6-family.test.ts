import assert from "node:assert/strict";
import test from "node:test";
import { emptyData, type ReviewItem } from "../lib/core.ts";
import { familyResults, reportText } from "../lib/domain/family-results.ts";
import { privatePermissions } from "../lib/domain/consent-links.ts";
import { delayMs, type AcademicRoom } from "../lib/domain/teaching-evidence.ts";
import {
  originalVersion,
  questionVersion,
} from "../lib/server/academic-version.ts";

const all = {
  ...privatePermissions,
  activity: true,
  assignments: true,
  scores: true,
};
const now = Date.parse("2026-01-19");
const source: ReviewItem = {
  id: "class",
  selected: 0,
  category: "Algebra",
  section: "math",
  skill: "linear-one",
  options: ["no", "yes"],
  prompt: "PRIVATE",
  passage: "",
  explanation: "PRIVATE",
  correct: 1,
  isCorrect: false,
};
const correct = (i: number) => ({
  ...source,
  id: "unique-" + i,
  selected: 1,
  isCorrect: true,
});
const review = Array.from({ length: 8 }, (_, i) => correct(i));
const data = {
  ...emptyData(),
  tests: [
    {
      id: "1",
      rw: 620,
      math: 680,
      source: "PRIVATE",
      notes: "PRIVATE",
      date: "2026-01-05",
      mistakes: {},
    },
  ],
  practices: [
    {
      id: "session",
      date: "2026-01-09",
      review,
      section: "math" as const,
      category: "Algebra",
      total: 8,
      correct: 8,
      seconds: 40,
      answers: {},
      categoryStats: {},
      questionIds: review.map((q) => q.id),
    },
  ],
};
function room(): AcademicRoom {
  const assigned = now - delayMs - 10000;
  return {
    name: "Workshop",
    description: "A class",
    teacherId: "t",
    teacherName: "Teacher",
    code: "ABC123",
    createdAt: new Date(0).toISOString(),
    id: "A",
    members: [
      { id: "student", name: "Student", joinedAt: new Date(1).toISOString() },
    ],
    assignments: [
      {
        id: "H",
        title: "Homework",
        description: "",
        section: "math",
        difficulty: "easy",
        questionIds: ["class"],
        customQuestions: [],
        durationMinutes: 10,
        dueAt: null,
        createdAt: new Date(0).toISOString(),
        materialsDeclaration: "original",
        kind: "assignment",
        withholdSolutions: false,
      },
    ],
    submissions: [
      {
        id: "attempt",
        assignmentId: "H",
        studentId: "student",
        studentName: "Student",
        startedAt: new Date(assigned - 1000).toISOString(),
        seconds: 1,
        optInLeaderboard: false,
        alias: "",
        submittedAt: new Date(assigned - 1).toISOString(),
        total: 1,
        correct: 0,
        review: [source],
      },
    ],
    teachingEvidence: {
      samples: [],
      lessons: [
        {
          id: "l",
          learner: "student",
          submission: "attempt",
          version: questionVersion(source),
          skill: "linear-one",
          assigned,
          completed: assigned + 1,
          level: "standard",
          instruction: "PRIVATE",
          checks: [0, 1, 2, 3, 4].map((i) => {
            const issued = assigned + 10 + i + (i === 4 ? delayMs : 0);
            return {
              id: correct(i).id,
              issued,
              answer: { at: issued + 1, item: correct(i) },
            };
          }),
        },
      ],
    },
  } satisfies AcademicRoom;
}
const view = (
  r: AcademicRoom,
  permissions = all,
  advanced = true,
  month = "2026-01",
) =>
  familyResults(
    data,
    [r],
    "student",
    permissions,
    { standard: true, advanced },
    originalVersion,
    month,
    now,
  );
test("P04 F11 · section estimates match the independent evidence, approved text excludes notes, raw responses and unsupported sources", () => {
  const result = view(room());
  assert.deepEqual(result.estimates?.[1], {
    section: "math",
    correct: 8,
    total: 8,
    interval: { low: 68, high: 100 },
  });
  assert.equal(result.estimates?.[0].interval, null);
  assert.equal(result.history?.[0].subjects.math.total, 8);
  assert.equal(view(room(), all, true, "2025-12").scores?.length, 0);
  const text = reportText(result, "2026-01", "Learner", "Parent");
  assert.match(text, /1300/);
  assert.match(text, /68–100%/);
  assert.doesNotMatch(
    text + JSON.stringify(result),
    /PRIVATE|unique-|attempt|explanation|selected/,
  );
});
test("P05 · delayed mastery and advanced checks do not replace grades or cross sharing scopes", () => {
  const r = room();
  const result = view(r);
  assert.equal(result.assignments?.[0].correct, 0);
  assert.equal(result.milestones?.[0].verified, true);
  assert.equal(result.milestones?.[0].improved, true);
  r.teachingEvidence!.lessons[0].level = "advanced";
  assert.equal(view(r, all, false).milestones?.length, 0);
  assert.equal(view(r).milestones?.[0].verified, true);
  r.teachingEvidence!.lessons[0].checks.pop();
  assert.ok(view(r).milestones?.[0].checkAfter);
  assert.equal(view(r).milestones?.[0].verified, false);
  for (const scope of ["scores", "activity", "assignments"])
    assert.equal(view(r, { ...all, [scope]: false }).milestones, undefined);
  assert.equal(
    view(r, { ...all, scores: false }).assignments?.[0].correct,
    undefined,
  );
  assert.equal(view(r, { ...all, assignments: false }).assignments, undefined);
  assert.equal(view(r, { ...all, scores: false }).estimates, undefined);
  r.assignments[0].withholdSolutions = true;
  assert.equal(view(r).milestones?.length, 0);
  assert.equal(view(r).assignments?.[0].correct, null);
});
