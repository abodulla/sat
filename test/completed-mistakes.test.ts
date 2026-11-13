import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../lib/core.ts";
import { completedMistakes } from "../lib/domain/completed-mistakes.ts";
import type { ReviewItem } from "../lib/domain/types.ts";

const answer=(id:string,isCorrect:boolean):ReviewItem=>({
  id,section:"rw",category:"Craft & Structure",prompt:"What does the sentence suggest?",
  passage:"An original short passage",options:["A","B","C","D"],
  correct:1,selected:isCorrect?1:0,
  explanation:"Use the sentence context.",isCorrect,
});
test("mistake notebook combines completed SAT exams and saved practice chronologically",()=>{
  const data=emptyData();
  data.practices=[{
    id:"saved-practice",date:"2026-11-10T12:00:00.000Z",
    section:"rw",category:"Craft & Structure",correct:0,total:1,seconds:30,
    categoryStats:{},answers:{},questionIds:["practice-miss"],
    review:[answer("practice-miss",false)],
  }];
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
    ["exam-miss","practice-miss"]);
  assert.deepEqual(entries.map(entry=>entry.session.source),
    ["sat-exam","practice"]);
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
