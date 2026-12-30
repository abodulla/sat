// Imported only by isolated, staged demo preparation. All writes go through
// authenticated classroom and workspace APIs, with the current revision.
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import questions from "../../lib/content/sat-questions.json" with { type: "json" };
import { gradePractice } from "../../lib/scoring.ts";
import {
  addStarterVocabulary,
  reviewVocabularyCard,
} from "../../lib/domain/vocabulary.ts";

const iso = (stamp) => new Date(stamp).toISOString();

// Construct a fictional personal study archive, like a learner's JSON import.
// Use the actual practice grader and original practice material. No exam bank,
// live receipts, classroom grades or provider calls are used for the archive.
function studyArchive({ day, at }, data) {
  const tests = [
    [-42, 620, 660],
    [-35, 640, 670],
    [-27, 630, 670],
    [-19, 660, 680],
    [-11, 670, 700],
    [-3, 680, 710],
  ].map(([offset, rw, math]) => ({
    id: randomUUID(),
    date: day(offset),
    rw,
    math,
    mistakes: {
      "Craft & Structure": rw < 660 ? 4 : 2,
      "Information & Ideas": rw < 650 ? 5 : 3,
      "Standard English Conventions": 2,
      "Expression of Ideas": 1,
    },
    source: "Recorded practice",
    notes: "Synthetic practice score for the local demonstration.",
  }));
  const practices = [
    [-13, "Advanced Math", 3],
    [-10, "Expression of Ideas", 2],
    [-8, "Geometry & Trigonometry", 2],
    [-6, "Standard English Conventions", 1],
    [-4, "Problem Solving & Data Analysis", 1],
    [-3, "Craft & Structure", 2],
    [-2, "Algebra", 0],
    [-1, "Information & Ideas", 3],
  ].map(([offset, category, misses], index) => {
    const set = questions
      .filter(
        (q) => q.category === category && q.rights === "original" && !q.retired,
      )
      .slice(0, 8);
    assert.equal(set.length, 8);
    const attempts = set.map(({ id, correct, options }, i) => ({
      id,
      answer: i < misses ? (correct + 1) % options.length : correct,
    }));
    return {
      ...gradePractice(set, attempts),
      id: randomUUID(),
      section: set[0].section,
      category,
      date: iso(at(offset, 17, 30)),
      seconds: 576 + (index % 3) * 87,
      answers: Object.fromEntries(
        attempts.map(({ id, answer }) => [id, answer]),
      ),
      questionIds: set.map((q) => q.id),
    };
  });
  const task = (title, category, offset, estimatedMinutes) => ({
    id: randomUUID(),
    title,
    category,
    done: offset < 0,
    createdAt: iso(at(Math.min(-1, offset - 1), 16)),
    estimatedMinutes,
    scheduledFor: day(offset),
    ...(offset < 0 && { completedAt: iso(at(offset, 18)) }),
  });
  const vocabulary = addStarterVocabulary([], day(-2))
    .slice(0, 12)
    .map((card, i) =>
      i < 6
        ? reviewVocabularyCard(card, i < 3 ? "easy" : "good", day(-1))
        : card,
    );
  return {
    ...data,
    tests: [...data.tests, ...tests],
    practices: [...data.practices, ...practices.toReversed()],
    studyGoalMinutes: 35,
    studyPreferences: {
      weekdayMinutes: [35, 35, 35, 35, 35, 20, 30],
      targetDate: day(56),
    },
    vocabulary,
    bookmarks: practices
      .at(-1)
      .review.slice(0, 3)
      .map((question) => ({
        id: question.id,
        question,
        savedAt: iso(at(-1, 17, 45)),
        list: "Evidence review",
      })),
    tasks: [
      ...data.tasks,
      task("Choose evidence for a claim", "Information & Ideas", 0, 20),
      task("Review saved reading questions", "Information & Ideas", 0, 15),
      task("Match a graph to its equation", "Algebra", 1, 20),
      task("Compare two viewpoints", "Craft & Structure", 2, 15),
      task("Check sentence boundaries", "Standard English Conventions", 3, 20),
      task("Practice linear equations", "Algebra", -2, 15),
      task("Review words in context", "Craft & Structure", -1, 10),
    ],
  };
}

const workshop = [
  [
    "A class pays 120 pounds for transport and 30 pounds per ticket. What is the total cost for 8 tickets?",
    ["240", "270", "360", "400"],
    2,
    "Add the fixed fee to the ticket cost to get 120 + 30(8) = 360.",
  ],
  [
    "A line passes through (1, 5) and (4, 14). What is its slope?",
    ["2", "3", "5", "9"],
    1,
    "The rise is 9 and the run is 3, so the slope is 3.",
  ],
  [
    "The function f(x) = 18 + 4x models a savings balance after x weeks. What is the starting balance?",
    ["4", "14", "18", "22"],
    2,
    "The starting balance is f(0), which equals 18.",
  ],
  [
    "For what value of x is 6x + 8 equal to 2x + 28?",
    ["5", "6", "8", "10"],
    0,
    "Subtract 2x and 8 from both sides to get 4x = 20.",
  ],
  [
    "A tank starts with 90 liters and loses 6 liters each minute. After how many minutes will 24 liters remain?",
    ["4", "9", "10", "11"],
    3,
    "The tank loses 66 liters. Divide 66 by 6 to find 11 minutes.",
  ],
].map(([prompt, options, correct, explanation]) => ({
  prompt,
  options,
  correct,
  explanation,
  section: "math",
  category: "Algebra",
}));

export async function seedLearning(ctx) {
  const { api, users, room, learners, at } = ctx;
  const { data, revision } = await api("student", "/api/workspace");
  assert.ok(
    data &&
      data.practices.length === 0 &&
      data.tests.length === 1 &&
      !data.tasks.length &&
      !data.bookmarks?.length &&
      !data.vocabulary?.length,
    "Expected a newly onboarded demo learner. Existing progress was preserved.",
  );
  const archive = studyArchive(ctx, data);
  await api(
    "student",
    "/api/workspace",
    { data: archive, expectedRevision: revision },
    "PUT",
  );
  const saved = (await api("student", "/api/workspace")).data;
  assert.equal(saved.practices.length, archive.practices.length);
  assert.equal(saved.bookmarks.length, 3);
  const path = "/api/classrooms/" + room.id;
  const publish = async (input) => {
    const payload = {
      ...input,
      difficulty: "all",
      durationMinutes: 12,
      count: 5,
      materialsDeclaration: "original",
      operation: randomUUID(),
      delivery: {
        whole: true,
        preview: learners.map((role) => users[role].id).sort(),
        attempts: 1,
        minutes: 0,
      },
    };
    const { confirmation } = await api("instructor", path + "/assignments", {
      ...payload,
      preview: true,
    });
    return api("instructor", path + "/assignments", {
      ...payload,
      confirmation,
    });
  };
  const { id: assignmentId } = await publish({
    title: "Linear models workshop",
    description: "Identify the intercept and rate of change before you solve.",
    section: "math",
    kind: "quiz",
    customQuestions: workshop,
  });
  const submissions = [
    [
      "student",
      [2, 1, 2, 0, 2],
      "Your equation setup is strong. For the tank problem, find the change in volume before dividing by the rate.",
    ],
    [
      "learner2",
      [2, 0, 2, 2, 0],
      "Review rise over run, then label each unit in the tank model.",
    ],
    [
      "learner3",
      [2, 1, 2, 0, 3],
      "Excellent reasoning. Explain the fixed cost and rate to your group next lesson.",
    ],
  ];
  for (const [role, choices, feedback] of submissions) {
    const { questions } = await api(role, path + "/attempt", {
      action: "start",
      assignmentId,
    });
    const { submission } = await api(role, path + "/attempt", {
      action: "submit",
      assignmentId,
      optInLeaderboard: false,
      answers: questions.map(({ id }, i) => ({ id, answer: choices[i] })),
    });
    assert.equal(
      submission.correct,
      choices.filter((c, i) => c === workshop[i].correct).length,
    );
    // Release reviewed learner feedback separately from the short, answer-free
    // family summary. A guardian still needs explicit assignment permission.
    const desk = async (input) =>
      (await api("instructor", "/api/lessons", input)).rooms.find(
        (r) => r.id === room.id,
      );
    const draft = await desk({
      room: room.id,
      revision: (await desk()).revision,
      action: "draft",
      submission: submission.id,
      text: feedback,
    });
    assert.equal(
      draft.reviews.find((r) => r.id === submission.id)?.draft,
      feedback,
    );
    await desk({
      room: room.id,
      revision: draft.revision,
      action: "release",
      submission: submission.id,
      confirm: true,
      ...(role === "student" && {
        summary:
          "Strong work on slopes and intercepts. Next, review rates of change in word problems.",
      }),
    });
  }
  await publish({
    title: "Reading evidence check",
    description:
      "Complete the five reading questions before our next discussion.",
    section: "rw",
    kind: "assignment",
    dueAt: iso(at(1, 19)),
  });
  for (const role of ["student", "instructor"]) {
    const detail = (await api(role, path)).room;
    const graded = detail.submissions.filter(
      (s) => s.assignmentId === assignmentId,
    );
    assert.equal(graded.length, role === "student" ? 1 : 3);
    assert.equal(
      graded.find((s) => s.studentId === users.student.id)?.teacherFeedback,
      submissions[0][2],
    );
  }
}
