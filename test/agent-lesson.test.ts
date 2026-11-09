import test from "node:test";
import assert from "node:assert/strict";
import {
  answerCoachQuestion,beginCoachSession,chooseCoachQuestion,
  validateCoachCategory,COACH_QUESTION_COUNT,
} from "../lib/domain/agent-lesson.ts";
import type {Question} from "../lib/domain/types.ts";

const bank:Question[] = [
  {id:"easy-a",category:"Algebra",section:"math",difficulty:"easy",
    prompt:"Solve x + 1 = 5.",passage:"",options:["2","3","4","5"],
    correct:2,explanation:"Subtract 1 from both sides."},
  {id:"easy-b",category:"Algebra",section:"math",difficulty:"easy",
    prompt:"Solve 2x = 10.",passage:"",options:["3","4","5","6"],
    correct:2,explanation:"Divide by 2."},
  {id:"medium-a",category:"Algebra",section:"math",difficulty:"medium",
    prompt:"Solve 3x + 4 = 16.",passage:"",options:["2","3","4","5"],
    correct:2,explanation:"Subtract 4 then divide by 3."},
  {id:"medium-b",category:"Algebra",section:"math",difficulty:"medium",
    prompt:"Solve 2x - 7 = 3.",passage:"",options:["4","5","6","7"],
    correct:1,explanation:"Add 7, divide by 2."},
  {id:"hard-a",category:"Algebra",section:"math",difficulty:"hard",
    prompt:"Solve x² - 6x + 9 = 0.",passage:"",options:["2","3","4","5"],
    correct:1,explanation:"(x-3)^2=0."},
  {id:"hard-b",category:"Algebra",section:"math",difficulty:"hard",
    prompt:"Solve x² - 9 = 0 for positive x.",passage:"",options:["1","2","3","4"],
    correct:2,explanation:"Difference of squares."},
  {id:"rw-a",category:"Craft & Structure",section:"rw",difficulty:"medium",
    prompt:"What is the main purpose?",passage:"Short original passage",
    options:["A","B","C"],correct:0,explanation:"Focus on the main claim."},
];

const id="96319051-a1c2-4e52-915c-2b9c4a933783";
const now=Date.parse("2026-11-09T18:00:00.000Z");

test("initial coaching shows an original question but never hidden answers",()=>{
  const {session,question}=beginCoachSession(id,"Algebra",bank,[],now);
  assert.equal(session.currentId,"medium-a");
  assert.equal(session.attempts.length,0);
  assert.equal(question.id,"medium-a");
  assert.ok(!("correct" in question));
  assert.ok(!("explanation" in question));
  assert.equal(COACH_QUESTION_COUNT,3);
  assert.throws(()=>beginCoachSession(id,"Administrator",bank,[],now));
  assert.equal(validateCoachCategory("Craft & Structure"),"Craft & Structure");
});

test("wrong answers select foundation questions; correct answers select challenge questions",()=>{
  const {session}=beginCoachSession(id,"Algebra",bank,[],now);
  const miss=answerCoachQuestion(session,0,bank,now+1000);
  assert.equal(miss.feedback.isCorrect,false);
  assert.equal(miss.feedback.correctIndex,2);
  assert.equal(miss.nextQuestion?.id,"easy-a");
  assert.equal(miss.correctCount,0);
  const next=answerCoachQuestion(miss.session,2,bank,now+2000);
  assert.equal(next.feedback.isCorrect,true);
  assert.equal(next.nextQuestion?.id,"hard-a");
  const final=answerCoachQuestion(next.session,1,bank,now+3000);
  assert.equal(final.completed,true);
  assert.equal(final.session.currentId,null);
  assert.equal(final.nextQuestion,null);
  assert.equal(final.correctCount,2);
  assert.equal(new Set(final.session.usedIds).size,3);
  assert.deepEqual(final.session.usedIds,["medium-a","easy-a","hard-a"]);
  assert.throws(()=>answerCoachQuestion(final.session,1,bank,now+4000),/already completed/);
});

test("lesson rejects repeats, skipped answers, invalid indexes and expired sessions",()=>{
  const {session}=beginCoachSession(id,"Algebra",bank,["hard-b"],now);
  assert.throws(()=>answerCoachQuestion(session,NaN,bank,now+2000),/Choose one/);
  assert.throws(()=>answerCoachQuestion(session,-1,bank,now+2000),/Choose one/);
  assert.throws(()=>answerCoachQuestion(session,7,bank,now+2000),/Choose one/);
  assert.throws(()=>answerCoachQuestion(session,"2",bank,now+2000),/Choose one/);
  assert.throws(()=>answerCoachQuestion(session,2,bank,session.expiresAt),/expired/);
  const one=answerCoachQuestion(session,2,bank,now+2000);
  assert.ok(!one.session.usedIds.includes("hard-b"));
  assert.ok(!one.nextQuestion || !one.session.usedIds.includes(one.nextQuestion.id));
});

test("lesson requires enough fresh originals and does not return answer keys before grading",()=>{
  const exclusions=["easy-a","easy-b","medium-a","medium-b"];
  assert.throws(()=>beginCoachSession(id,"Algebra",bank,exclusions,now),/Not enough fresh/);
  const unseen=chooseCoachQuestion(bank,"Algebra",new Set(["medium-a"]),"challenge");
  assert.equal(unseen?.id,"hard-a");
  assert.ok(!("correct" in (unseen??{})));
  assert.ok(!("explanation" in (unseen??{})));
});
