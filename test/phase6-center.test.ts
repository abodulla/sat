import test from "node:test";
import assert from "node:assert/strict";
import {
  demand,
  period,
  academicReport,
  academicCsv,
} from "../lib/domain/center-academic.ts";
import {
  summary,
  respond,
  type Survey,
} from "../lib/domain/course-feedback.ts";
import type { AcademicRoom } from "../lib/domain/teaching-evidence.ts";
import type { ReviewItem } from "../lib/domain/types.ts";
import { questionVersion } from "../lib/server/academic-version.ts";

const date = "2025-07-08";
const range = period("2025-07-01", "2025-07-10");
const member = (id: string) => ({
  id,
  name: "Private " + id,
  joinedAt: date,
  centerConsent: { centerId: "org", version: 1 as const, acknowledgedAt: date },
});
const item = {
  id: "base",
  section: "math",
  skill: "linear-one",
  category: "Algebra",
  correct: 1,
  selected: 0,
  isCorrect: false,
  options: ["x", "y"],
  prompt: "Private question",
} as ReviewItem;
function room() {
  const members = ["a", "b", "c"].map(member);
  return {
    name: "Math",
    id: "math",
    teacherName: "Instructor",
    centerManagement: { centerId: "org", status: "active" },
    members,
    assignments: [
      {
        id: "a1",
        title: "one",
        createdAt: date,
        kind: "assignment",
        dueAt: null,
      },
    ],
    submissions: members.map((m) => ({
      id: m.id,
      studentId: m.id,
      assignmentId: "a1",
      submittedAt: date,
      total: 1,
      correct: 0,
      review: [item],
      teacherFeedback: "Private feedback",
    })),
    teachingEvidence: {
      lessons: members.map((m) => ({
        submission: m.id,
        learner: m.id,
        version: questionVersion(item),
        skill: "linear-one",
        level: "advanced",
        completed: 100,
        checks: Array.from({ length: 5 }, (_, i) => ({
          id: "check" + i,
          issued: 200 + i * 86400000,
          answer: {
            at: 201 + i * 86400000,
            item: { ...item, id: "check" + i, selected: 1, isCorrect: true },
          },
        })),
      })),
    },
  } as unknown as AcademicRoom;
}
test("C14 uses comparable periods, current grades, private thresholds and authoritative advanced checks", () => {
  assert.deepEqual(range.previous, { from: "2025-06-21", to: "2025-06-30" });
  assert.throws(() => period("2025-02-30", date));
  const r = room();
  const report = academicReport(r, range, null);
  assert.equal(report.current.performance?.possible, 3);
  assert.equal(report.previous.performance, null);
  assert.equal(report.current.followUp?.advanced?.verified, 3);
  assert.equal(report.current.followUp?.checks?.total, 15);
  assert.equal(report.current.followUp?.standard, null);
  assert.equal(report.current.responses, 3);
  assert.doesNotMatch(
    JSON.stringify(report) + academicCsv(report),
    /Private|studentId|submissionId/,
  );
  delete r.members[0].centerConsent;
  const small = academicReport(r, range, null).current;
  assert.equal(small.performance, null);
  assert.deepEqual(small.breakdown, []);
  assert.equal(small.followUp, null);
});
test("L15 no duplicate, overlapping, cancelled or undisclosed waitlist demand, no changes", () => {
  const r = room();
  r.pendingMembers = [
    member("a"),
    member("e"),
    member("e"),
    { ...member("f"), centerConsent: undefined },
  ];
  const before = structuredClone(r);
  assert.deepEqual(demand(r, range.current), {
    confirmed: 3,
    waiting: 1,
    requestedInPeriod: 1,
    lower: 3,
    upper: 4,
    capacity: null,
    unmet: null,
  });
  assert.deepEqual(r, before);
  r.capacity = 3;
  assert.equal(demand(r, range.current)?.unmet, 1);
  r.pendingMembers = [];
  assert.equal(demand(r, range.current)?.upper, 3);
  r.centerManagement!.scopes = ["reporting"];
  assert.equal(demand(r, range.current), null);
});
test("L11 rejects duplicates and unsafe free text; never publishes live or small-group data", () => {
  const s: Survey = {
    id: "course",
    from: date,
    to: date,
    closed: false,
    eligibility: { alpha: false, beta: false, gamma: false },
    totals: { clarity: 0, pacing: 0, suggestions: [0, 0, 0] },
  };
  const answer = { clarity: "3", pacing: "5", suggestion: "More examples" };
  assert.throws(() =>
    respond(s, "alpha", { ...answer, suggestion: "Identifying detail" }),
  );
  respond(s, "alpha", answer);
  assert.throws(() => respond(s, "alpha", answer));
  respond(s, "beta", answer);
  assert.equal(summary({ ...s, closed: true }).results, null);
  respond(s, "gamma", answer);
  assert.equal(summary(s).results, null);
  s.closed = true;
  assert.throws(() => respond(s, "gamma", answer));
  assert.deepEqual(summary(s).results, {
    count: 3,
    clarity: "3.0",
    pacing: "5.0",
    suggestions: ["More examples"],
  });
  assert.doesNotMatch(
    JSON.stringify(summary(s)),
    /alpha|beta|gamma|eligibility|timestamp/,
  );
});
