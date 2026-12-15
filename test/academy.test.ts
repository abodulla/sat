import { sampleWorkspace } from "./workspace-fixture.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../lib/core.ts";
import {
  determineBadges,
  studyStreak,
  topicAccuracy,
  roughScoreTrend,
  wrongAnswers,
  personalizedPlan,
  suggestedSession,
  classLeaderboard,
  sanitizeAssignment,
} from "../lib/academy.ts";
import { graphEvaluate } from "../lib/graph.ts";
import type { Classroom, ClassAssignment } from "../lib/academy.ts";

test("graph expressions are computed without evaluating JavaScript", () => {
  assert.equal(graphEvaluate("2*x+1", 3), 7);
  assert.equal(graphEvaluate("x^2-3*x+2", 2), 0);
  assert.ok(Math.abs(graphEvaluate("sin(pi/2)", 0) - 1) < 1e-10);
  assert.throws(() => graphEvaluate("process.exit(1)", 0));
  assert.throws(() => graphEvaluate("eval(x)", 1));
  assert.throws(() => graphEvaluate("x;1", 1));
});
test("new progress starts with empty notebook and unearned badges", () => {
  const data = emptyData();
  assert.equal(wrongAnswers(data).length, 0);
  assert.equal(determineBadges(data).filter((x) => x.earned).length, 0);
  assert.equal(roughScoreTrend(data), null);
  assert.equal(personalizedPlan(data).length, 4);
  assert.equal(suggestedSession(data).basis, "starter");
});
test("demo data gets a non-official planning score range and category table", () => {
  const data = sampleWorkspace(new Date("2026-10-20T12:00:00Z"));
  assert.equal(topicAccuracy(data).length, 8);
  assert.equal(suggestedSession(data).basis, "starter");
  const trend = roughScoreTrend(data);
  assert.ok(trend && trend.mid >= 400 && trend.mid <= 1600);
});
test("student API sanitization removes custom answer keys", () => {
  const q = {
    id: "t1",
    section: "math" as const,
    category: "Algebra",
    difficulty: "medium",
    passage: "",
    prompt: "What is 2+3?",
    options: ["1", "2", "5", "9"],
    correct: 2,
    explanation: "2+3=5",
  };
  const assignment: ClassAssignment = {
    id: "a",
    title: "Quiz",
    description: "",
    kind: "quiz",
    section: "math",
    difficulty: "all",
    questionIds: [],
    customQuestions: [q],
    durationMinutes: 20,
    dueAt: null,
    createdAt: "2026-10-20",
    materialsDeclaration: "original",
  };
  const safe = sanitizeAssignment(assignment);
  assert.equal(safe.questions.length, 1);
  assert.equal("correct" in safe.questions[0], false);
  assert.equal("explanation" in safe.questions[0], false);
});
test("leaderboard includes opted-in submissions only", () => {
  const room: Classroom = {
    id: "r",
    name: "Math",
    description: "",
    teacherId: "t",
    teacherName: "Teacher",
    code: "ABCDEF1234",
    createdAt: "2026-10-20",
    members: [],
    assignments: [],
    submissions: [
      {
        id: "1",
        assignmentId: "a",
        studentId: "s1",
        studentName: "Private Name",
        submittedAt: "2026-10-20",
        startedAt: "2026-10-20",
        seconds: 10,
        correct: 3,
        total: 5,
        review: [],
        optInLeaderboard: false,
        alias: "Hidden",
      },
      {
        id: "2",
        assignmentId: "a",
        studentId: "s2",
        studentName: "Private Name 2",
        submittedAt: "2026-10-20",
        startedAt: "2026-10-20",
        seconds: 10,
        correct: 4,
        total: 5,
        review: [],
        optInLeaderboard: true,
        alias: "MathStar",
      },
    ],
  };
  const board = classLeaderboard(room);
  assert.equal(board.length, 1);
  assert.equal(board[0].alias, "MathStar");
});

test("daily suggestions explain which topic has the lowest recorded practice accuracy", () => {
  const data = emptyData();
  data.practices.push({
    id: "practice-1", date: "2026-09-23", section: "all", category: "all",
    correct: 1, total: 2, seconds: 45, answers: { a: 1, b: 0 }, questionIds: ["a", "b"],
    categoryStats: {
      Algebra: { correct: 0, total: 1 },
      "Craft & Structure": { correct: 1, total: 1 },
    },
  });
  const suggestion = suggestedSession(data);
  assert.equal(suggestion.basis, "accuracy");
  assert.equal(suggestion.items[0].category, "Algebra");
});

test("smart study planner prioritizes unresolved SAT exam mistakes",()=>{
  const data=emptyData();
  data.mockExams=[{
    id:"completed-exam",startedAt:"2026-10-01T10:00:00Z",
    completedAt:"2026-10-01T12:00:00Z",
    correct:0,total:1,seconds:7200,
    modules:[{
      index:0,title:"Math module",section:"math",
      correct:0,total:1,seconds:7200,timedOut:false,
      review:[{id:"q1",section:"math",category:"Algebra",
        passage:"",prompt:"Find x",options:["1","2","3","4"],
        correct:1,selected:0,explanation:"Solve the equation",
        isCorrect:false}],
    }],
  }];
  const plan=personalizedPlan(data);
  assert.equal(suggestedSession(data).basis, "mistakes");
  assert.equal(plan[0].category,"Algebra");
  assert.equal(plan[1].category,"Algebra");
  assert.equal(plan.reduce((sum,item)=>sum+item.minutes,0),60);
});
