import assert from "node:assert/strict";
import test from "node:test";
import type { Classroom } from "../lib/academy.ts";
import { instructorReviewSummary } from "../lib/domain/instructor-review-summary.ts";
import { centerRoomSummary } from "../lib/domain/consent-summaries.ts";
import { matchOverviewPrompt, overviewOrder } from "../lib/domain/overview.ts";

test("overview presets retain both defaults, custom order, and card visibility", () => {
  assert.deepEqual(overviewOrder(true, "default").sections.slice(0, 4), [
    "focus",
    "score",
    "studyPlan",
    "quickActions",
  ]);
  assert.deepEqual(overviewOrder(false, "default").sections.slice(0, 4), [
    "heading",
    "focus",
    "studyPlan",
    "score",
  ]);
  assert.deepEqual(overviewOrder(false, "progress").sections.slice(0, 4), [
    "heading",
    "score",
    "progress",
    "performance",
  ]);
  const saved = ["classroom-results", "quick-actions", "hide-score", "unknown"];
  const { sections } = overviewOrder(true, "study", saved);
  assert.deepEqual(sections.slice(0, 3), [
    "classroomResults",
    "quickActions",
    "studyPlan",
  ]);
  assert.ok(!sections.includes("score"));
  assert.equal(new Set(sections).size, sections.length);
});

test("local guidance matches only prompts in the current scope", () => {
  assert.equal(
    matchOverviewPrompt("What is my score?", [{ label: "Explain this score" }]),
    0,
  );
  assert.equal(
    matchOverviewPrompt("What is my score?", [{ label: "What can I see?" }]),
    -1,
  );
});

test("instructor summary uses latest valid submissions and returns no learner data", () => {
  const room = {
    id: "a",
    name: "Geometry",
    members: [{ id: "one", name: "Private" }],
    assignments: ["a", "b"].map((id) => ({ id, title: id, dueAt: null })),
    submissions: [
      ["a", 0],
      ["a", 1],
      ["b", 2],
    ].map(([assignmentId, correct], i) => ({
      id: String(i),
      studentId: "one",
      assignmentId,
      correct,
      total: 2,
      submittedAt: "2026-01-0" + (i + 1),
      teacherFeedback: i ? "" : "Private",
    })),
  } as unknown as Classroom;
  assert.deepEqual(instructorReviewSummary(room), {
    id: "a",
    name: "Geometry",
    submissions: 2,
    awaitingFeedback: 2,
    accuracy: 75,
    trend: 50,
    history: [50, 100],
  });
  room.submissions = [];
  assert.deepEqual(instructorReviewSummary(room).history, []);
  assert.equal(instructorReviewSummary(room).accuracy, null);
  assert.equal(instructorReviewSummary(room).trend, null);
});

test("center reports reserve active offers and suppress enrollment-only counts without scope", () => {
  const until = Date.now() + 60_000;
  const room = {
    id: "class",
    name: "Algebra",
    members: [],
    assignments: [],
    submissions: [],
    capacity: 1,
    pendingMembers: ["one", "two"].map((id) => ({
      id,
      centerConsent: {
        centerId: "c",
        version: 1,
        acknowledgedAt: "2026-01-01",
      },
    })),
    book: { offers: [{ student: "one", expires: until }] },
    centerManagement: {
      centerId: "c",
      status: "active",
      scopes: ["reporting", "enrollment"],
      expiresAt: until,
    },
  } as unknown as Classroom;
  const summary = centerRoomSummary(room, "Instructor");
  assert.equal(summary.waitlist, 1);
  assert.equal(summary.vacancies, 0);
  assert.equal(summary.nextOfferExpiry, until);
  room.centerManagement!.scopes = ["reporting"];
  for (const key of ["capacity", "vacancies", "waitlist", "nextOfferExpiry"])
    assert.ok(!(key in centerRoomSummary(room, "Instructor")));
});
