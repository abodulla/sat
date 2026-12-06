import test from "node:test";
import assert from "node:assert/strict";
import {
  agentClassroomCommitments,
  agentOpenTasks,
  serializeAgentToolValue,
} from "../lib/domain/study-agent.ts";
import { emptyData } from "../lib/domain/workspace.ts";
import type { StudyCommitment } from "../lib/domain/study-commitments.ts";

const asOf = "2026-12-07T12:00:00.000Z";
const commitment = (
  overrides: Partial<StudyCommitment> = {},
): StudyCommitment => ({
  id: "assignment",
  roomId: "approved-room",
  roomName: "Reading classroom",
  title: "Evidence practice",
  source: "assignment",
  kind: "quiz",
  startsAt: "2026-12-08T14:00:00.000Z",
  endsAt: null,
  durationMinutes: 20,
  status: "open",
  ...overrides,
});

test("AI classroom evidence includes upcoming and ongoing commitments with explicit submission status and excludes expired or distant work", () => {
  const items = [
    commitment(),
    commitment({ id: "submitted", status: "submitted" }),
    commitment({
      id: "expired",
      status: "closed",
      startsAt: "2026-12-06T14:00:00.000Z",
    }),
    commitment({ id: "far-future", startsAt: "2027-02-01T14:00:00.000Z" }),
    commitment({ id: "undated-open", startsAt: null }),
    commitment({
      id: "undated-submitted",
      startsAt: null,
      status: "submitted",
    }),
    commitment({
      id: "ongoing",
      source: "event",
      kind: "lesson",
      status: "scheduled",
      startsAt: "2026-12-07T11:00:00.000Z",
      endsAt: "2026-12-07T13:00:00.000Z",
    }),
    commitment({
      id: "ended-session",
      source: "event",
      kind: "lesson",
      status: "scheduled",
      startsAt: "2026-12-06T11:00:00.000Z",
      endsAt: "2026-12-06T13:00:00.000Z",
    }),
  ];
  const evidence = agentClassroomCommitments(items, asOf);
  assert.equal(evidence.available, true);
  assert.deepEqual(
    evidence.commitments.map((item) => item.id),
    ["ongoing", "assignment", "submitted", "undated-open"],
  );
  assert.equal(
    evidence.commitments.find((item) => item.id === "submitted")?.status,
    "submitted",
  );
  assert.equal(evidence.totalUpcoming, 4);
  assert.equal(evidence.truncated, false);
  assert.equal(evidence.asOf, asOf);
});

test("AI classroom projection uses a bounded field whitelist and explicitly reports truncation", () => {
  const source = {
    ...commitment(),
    questionIds: ["private-question"],
    questions: [{ correct: 2 }],
    messages: ["private-message"],
    studentId: "other-student",
    files: ["private-file"],
  };
  const items = Array.from({ length: 20 }, (_, index) => ({
    ...source,
    id: String(index),
    title: "X".repeat(250),
    roomName: "Y".repeat(100),
  }));
  const evidence = agentClassroomCommitments(items, asOf);
  assert.equal(evidence.totalUpcoming, 20);
  assert.equal(evidence.commitments.length, 12);
  assert.equal(evidence.truncated, true);
  assert.equal(evidence.commitments[0].title.length, 120);
  assert.equal(evidence.commitments[0].roomName.length, 80);
  const serialized = serializeAgentToolValue(evidence);
  for (const secret of [
    "private-question",
    "private-message",
    "other-student",
    "private-file",
    "questionIds",
  ])
    assert.ok(!serialized.includes(secret));
  assert.ok(serialized.length < 9000);
  assert.deepEqual(
    JSON.parse(serialized),
    evidence,
    "The bounded metadata stays complete JSON for the model.",
  );
});

test("AI plan inspection uses saved weekly availability and source refs without passing active exam data", () => {
  const data = emptyData();
  data.studyPreferences = {
    weekdayMinutes: [0, 45, 60, 0, 30, 30, 90],
    targetDate: "2027-03-06",
  };
  data.tasks = [
    {
      id: "task",
      title: "Prepare the classroom assignment",
      category: "General",
      done: false,
      createdAt: asOf,
      generatedPlan: {
        key: "assignment:source",
        kind: "assignment",
        sourceRevision: "plan-v1-1234567890abcdef",
        roomId: "approved-room",
        assignmentId: "assignment",
      },
    },
  ];
  data.activeExam = {
    id: "active",
    accessToken: "private-active-token",
    answers: { hidden: 2 },
    questionIndex: 0,
  };
  const evidence = agentOpenTasks(data);
  assert.deepEqual(
    evidence.weeklyAvailabilityMinutes,
    data.studyPreferences.weekdayMinutes,
  );
  assert.equal(evidence.targetDate, "2027-03-06");
  assert.equal(evidence.availabilitySaved, true);
  assert.equal(evidence.tasks[0].source, "classroom-assignment");
  assert.equal(evidence.tasks[0].roomId, "approved-room");
  assert.ok(!JSON.stringify(evidence).includes("private-active-token"));
  assert.ok(!JSON.stringify(evidence).includes("hidden"));
});
