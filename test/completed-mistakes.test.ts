import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../lib/core.ts";
import { completedMistakes, filterCompletedMistakes, paginateCompletedMistakes, summarizeCompletedMistakes } from "../lib/domain/completed-mistakes.ts";
import type { ReviewItem } from "../lib/domain/types.ts";

const answer=(id:string,isCorrect:boolean):ReviewItem=>({
  id,section:"rw",category:"Craft & Structure",prompt:"What does the sentence suggest?",
  passage:"An original short passage",options:["A","B","C","D"],
  correct:1,selected:isCorrect?1:0,
  explanation:"Use the sentence context.",isCorrect,
});
test("mistake notebook combines completed SAT exams and saved practice chronologically",()=>{
  const data=emptyData();
  const numericReview:ReviewItem={
    id:"grid-01",section:"math",category:"Algebra",passage:"",
    prompt:"Solve for x: 3x + 7 = 34.",options:[],selected:-1,correct:-1,
    explanation:"Subtract 7, then divide by 3.",isCorrect:false,
    answerType:"numeric",numericResponse:"",numericAnswer:"9",
  };
  data.practices=[
    {
      id:"saved-practice",date:"2026-11-10T12:00:00.000Z",
      section:"rw",category:"Craft & Structure",correct:0,total:1,seconds:30,
      categoryStats:{},answers:{},questionIds:["practice-miss"],
      review:[answer("practice-miss",false)],
    },
    {
      id:"numeric-practice",date:"2026-11-10T18:00:00.000Z",
      section:"math",category:"all",correct:0,total:1,seconds:45,
      categoryStats:{Algebra:{correct:0,total:1}},answers:{},questionIds:["grid-01"],
      review:[numericReview],
    },
  ];
  data.mockExams=[{
    id:"finished-sat",startedAt:"2026-11-11T10:00:00.000Z",
    completedAt:"2026-11-11T12:00:00.000Z",
    correct:1,total:2,seconds:300,
    modules:[{
      index:0,title:"Reading module",section:"rw",correct:1,total:2,
      seconds:300,timedOut:false,
      review:[answer("exam-miss",false),answer("exam-correct",true)],
    }],
  }];
  data.activeExam={
    id:"unfinished",accessToken:"private-token",
    answers:{"active-ungraded-answer":1},questionIndex:0,
  };
  const entries=completedMistakes(data);
  assert.deepEqual(entries.map(entry=>entry.review.id),
    ["exam-miss","grid-01","practice-miss"]);
  assert.deepEqual(entries.map(entry=>entry.session.source),
    ["sat-exam","practice","practice"]);
  assert.equal(entries[1].review.answerType,"numeric",
    "Standalone numeric-entry practice mistakes should appear in the notebook.");
  assert.equal(entries[0].session.date,"2026-11-11T12:00:00.000Z");
  assert.ok(!JSON.stringify(entries).includes("private-token"));
  assert.ok(!JSON.stringify(entries).includes("active-ungraded-answer"));
});
test("malformed or non-completed histories never produce a notebook item",()=>{
  const data=emptyData();
  assert.deepEqual(completedMistakes(data),[]);
  data.practices=[{
    id:"no-review",date:"2026-11-10",section:"rw",category:"Mixed",
    correct:0,total:0,seconds:0,categoryStats:{},answers:{},questionIds:[],
  }];
  data.mockExams=[{
    id:"invalid-date",startedAt:"bad",completedAt:"not-a-date",
    correct:0,total:1,seconds:0,modules:[{
      index:0,title:"Module",section:"rw",correct:0,total:1,
      seconds:0,timedOut:false,review:[answer("hidden",false)],
    }],
  }];
  assert.deepEqual(completedMistakes(data),[]);
});

test("notebook filters completed results by SAT section, source, topic, and question text", () => {
  const data = emptyData();
  const algebra = { ...answer("exam-math", false), section: "math" as const, category: "Algebra", prompt: "Solve the linear equation." };
  data.mockExams = [{
    id: "exam", startedAt: "2026-11-10T10:00:00Z", completedAt: "2026-11-10T12:00:00Z",
    correct: 0, total: 1, seconds: 200,
    modules: [{ index: 0, title: "Math", section: "math", correct: 0, total: 1, seconds: 200, timedOut: false, review: [algebra] }],
  }];
  data.practices = [{
    id: "practice", date: "2026-11-11T12:00:00Z",
    section: "rw", category: "Craft & Structure", correct: 0, total: 1, seconds: 35,
    categoryStats: {}, answers: {}, questionIds: ["practice-rw"], review: [answer("practice-rw", false)],
  }];
  const entries = completedMistakes(data);
  assert.deepEqual(summarizeCompletedMistakes(entries), {
    totalQuestions: 2, sessions: 2, examMistakes: 1, practiceMistakes: 1,
  });
  assert.deepEqual(
    filterCompletedMistakes(entries, {
      source: "sat-exam", section: "math", category: "Algebra", query: " LINEAR ",
    }).map(({review}) => review.id),
    ["exam-math"],
  );
  assert.deepEqual(filterCompletedMistakes(entries, {
    source: "practice", section: "math", category: "all", query: "",
  }), []);
  assert.equal(filterCompletedMistakes(entries, {
    source: "all", section: "all", category: "all", query: "sentence",
  }).length, 1);
});

test("mistake notebook page navigation stays bounded and never repeats an item", () => {
  const entries = Array.from({ length: 23 }, (_, index) => "mistake-" + index);
  assert.deepEqual(paginateCompletedMistakes(entries, 1), {
    entries: entries.slice(0, 10), page: 1, pageCount: 3,
  });
  assert.deepEqual(paginateCompletedMistakes(entries, 2).entries, entries.slice(10, 20));
  assert.deepEqual(paginateCompletedMistakes(entries, 99), {
    entries: entries.slice(20), page: 3, pageCount: 3,
  });
  assert.equal(paginateCompletedMistakes(entries, Number.NaN).page, 1);
  assert.deepEqual(paginateCompletedMistakes([], 2), { entries: [], page: 1, pageCount: 1 });
});

