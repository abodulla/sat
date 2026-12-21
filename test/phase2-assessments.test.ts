import test from "node:test";
import assert from "node:assert/strict";
import { publicClassQuestion } from "../lib/academy.ts";
import {
  snapshotBankQuestion,
  validateTeacherQuestion,
  type TeacherQuestion,
} from "../lib/domain/teacher-bank.ts";
import { gradeClassroomAnswer } from "../lib/domain/classroom-grading.ts";
import {
  validateClassroomDraftAnswer,
  confirmedClassroomAnswerSave,
} from "../lib/domain/classroom-answer-drafts.ts";
import { classroomTimedAnswers } from "../lib/domain/classroom-attempt-timing.ts";
import {
  readLessonUpload,
  verifyUploadBytes,
} from "../lib/server/classroom-upload.ts";

const draft = {
  exam: "sat",
  section: "math",
  category: "Algebra",
  skill: "linear-one",
  prompt: "Solve 2x = 5 for x.",
  answerType: "numeric",
  numericAnswer: "5/2",
  explanation: "Divide both sides by two.",
  difficulty: "Easy",
  rights: "authorized",
  source: "Teacher reference",
  collection: "Linear equations",
  diagram: {
    points: [
      [0, 0],
      [50, 100],
    ],
    alt: "A line passing through the origin and (50, 100).",
  },
  status: "published",
};
const numeric: TeacherQuestion = {
  ...validateTeacherQuestion(draft),
  id: "test",
  version: 1,
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
};

test("I05 validates numeric formats, subject, skill, attribution and coordinate diagrams", () => {
  assert.equal(numeric.skill, "linear-one");
  assert.deepEqual(numeric.options, []);
  for (const patch of [
    { numericAnswer: "1/0" },
    { numericAnswer: "0x10" },
    { numericAnswer: "1000001" },
    { numericAnswer: 1 },
    { section: "rw" },
    { skill: "words-context" },
    { source: "" },
    { answerType: "arbitrary" },
    {
      diagram: {
        ...draft.diagram,
        points: [
          [0, 0],
          [101, 5],
        ],
      },
    },
    {
      diagram: {
        ...draft.diagram,
        points: [
          [0, 0],
          [0, 0],
        ],
      },
    },
    { diagram: { ...draft.diagram, alt: "" } },
    {
      diagram: {
        ...draft.diagram,
        points: [
          ["<svg>", 1],
          [3, 2],
        ],
      },
    },
  ])
    assert.throws(() => validateTeacherQuestion({ ...draft, ...patch }));
});

test("I05 projection excludes keys, provenance and instructor-only details. Grading uses snapshots.", () => {
  const source = structuredClone(numeric);
  const snapshot = snapshotBankQuestion(source);
  const preview = publicClassQuestion(snapshot);
  assert.deepEqual(preview.diagram, numeric.diagram);
  for (const key of [
    "numericAnswer",
    "correct",
    "explanation",
    "source",
    "collection",
    "rights",
  ])
    assert.equal(key in preview, false);
  source.numericAnswer = "4";
  source.diagram!.points[0][0] = 12;
  assert.deepEqual(snapshot.diagram, numeric.diagram);
  const original = gradeClassroomAnswer(snapshot, "2.5", false);
  assert.equal(original.isCorrect, true);
  assert.equal(original.numericAnswer, "5/2");
  assert.equal(original.numericResponse, "2.5");
  assert.equal(gradeClassroomAnswer(snapshot, "4", false).isCorrect, false);
  assert.equal(gradeClassroomAnswer(snapshot, -1, false).isCorrect, false);
  assert.throws(() => gradeClassroomAnswer(snapshot, "1/0", false));
  assert.throws(() => gradeClassroomAnswer(snapshot, 2, false));
  const choice = {
    ...snapshot,
    answerType: undefined,
    numericAnswer: undefined,
    correct: 2,
    options: ["1", "2", "2.5", "3"],
  };
  assert.equal(gradeClassroomAnswer(choice, 2, false).isCorrect, true);
  assert.throws(() => gradeClassroomAnswer(choice, "2", false));
});

test("I05 autosaves partial numbers and accepts only on-time drafts in a timed mixed quiz", () => {
  const snapshot = snapshotBankQuestion(numeric);
  const bank = [
    publicClassQuestion(snapshot),
    { id: "choice", options: ["a", "b", "c", "d"] },
  ];
  const saved = validateClassroomDraftAnswer(bank, snapshot.id, "5/");
  assert.equal(
    confirmedClassroomAnswerSave({ saved }, snapshot.id, "5/"),
    true,
  );
  assert.equal(
    confirmedClassroomAnswerSave({ saved }, snapshot.id, "5/2"),
    false,
  );
  assert.throws(() =>
    validateClassroomDraftAnswer(bank, snapshot.id, "1".repeat(41)),
  );
  assert.throws(() => validateClassroomDraftAnswer(bank, "choice", "5/2"));
  const timed = classroomTimedAnswers(bank, {
    [snapshot.id]: saved.answer,
    choice: 1,
  });
  assert.equal(timed[0].answer, "5/");
  assert.equal(timed[1].answer, 1);
  assert.equal(
    gradeClassroomAnswer(snapshot, timed[0].answer, true).isCorrect,
    false,
  );
  assert.equal(
    classroomTimedAnswers(bank, { [snapshot.id]: "2.5" })[0].answer,
    "2.5",
  );
});

test("I06 keeps lesson metadata and visibility bounded and rejects mismatched upload contents", async () => {
  const form = new FormData();
  form.append(
    "file",
    new Blob(["worksheet"], { type: "text/plain" }),
    "lesson.txt",
  );
  form.set("kind", "Worksheet");
  form.set("lesson", "  Linear equations  ");
  form.set("visibility", "private");
  const read = () =>
    readLessonUpload(
      new Request("http://local.test/upload", { method: "POST", body: form }),
    );
  assert.deepEqual((await read()).material, {
    lesson: "Linear equations",
    kind: "Worksheet",
    private: true,
  });
  form.set("visibility", "everywhere");
  await assert.rejects(read, /sharing scope/);
  form.set("visibility", "classroom");
  form.set("lesson", "a".repeat(101));
  await assert.rejects(read, /lesson/);
  assert.doesNotThrow(() =>
    verifyUploadBytes("text/plain", Buffer.from("SAT notes")),
  );
  for (const type of [
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/webp",
  ])
    assert.throws(() =>
      verifyUploadBytes(type, Buffer.from("not an image or PDF")),
    );
});
