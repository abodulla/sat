import test from "node:test";
import assert from "node:assert/strict";
import {
  isAnsweredExamQuestion,unansweredExamQuestionIndexes,updateExamAnswerDraft,
  findExamRecoveryCandidates,examAnswerSaveConfirmed,
  timedExamSubmitRetryDelay,nextExamReviewIndex,
} from "../lib/domain/exam-answer-progress.ts";
import type { ExamPublicQuestion } from "../lib/domain/exam-types.ts";

const choice=(id:string):ExamPublicQuestion=>({
  id,section:"rw",category:"Craft & Structure",difficulty:"Medium",
  passage:"",prompt:"Pick one answer",options:["A","B","C","D"],
});
const numeric:ExamPublicQuestion={
  ...choice("math-1"),section:"math",category:"Algebra",
  prompt:"Enter a numeric answer",options:[],answerType:"numeric",
};
test("SAT answered count excludes skipped options and empty Math entries",()=>{
  assert.equal(isAnsweredExamQuestion(choice("a"),0),true);
  assert.equal(isAnsweredExamQuestion(choice("a"),3),true);
  for(const missing of [-1,4,1.5,"2",null,undefined])
    assert.equal(isAnsweredExamQuestion(choice("a"),missing),false);
  for(const missing of [""," ","  \t",0,-1,undefined])
    assert.equal(isAnsweredExamQuestion(numeric,missing),false);
  for(const entered of ["0"," 3/4 ","-2.5"])
    assert.equal(isAnsweredExamQuestion(numeric,entered),true);
  assert.deepEqual(unansweredExamQuestionIndexes(
    [choice("a"),choice("b"),numeric],
    {a:0,b:-1,"math-1":"  "},
  ),[1,2]);
  assert.deepEqual(unansweredExamQuestionIndexes(
    [choice("a"),numeric],{a:2,"math-1":" 5/2 "},
  ),[]);
});
test("rapid SAT answers accumulate in one synchronous draft before React rerenders",()=>{
  const fallback:Record<string,number|string>={};
  const first=updateExamAnswerDraft(null,"exam-1",0,fallback,"rw-1",1);
  const second=updateExamAnswerDraft(first,"exam-1",0,fallback,"rw-2",0);
  const third=updateExamAnswerDraft(second,"exam-1",0,fallback,"rw-1",3);
  assert.deepEqual(third.answers,{"rw-1":3,"rw-2":0});
  assert.deepEqual(first.answers,{"rw-1":1});
  assert.deepEqual(fallback,{});
  const nextModule=updateExamAnswerDraft(third,"exam-1",1,
    {"math-0":2},"math-1","4/3");
  assert.deepEqual(nextModule.answers,{"math-0":2,"math-1":"4/3"});
  const nextExam=updateExamAnswerDraft(third,"exam-2",0,{},"rw-3",1);
  assert.deepEqual(nextExam.answers,{"rw-3":1});
});


test("SAT recovery offers browser-only and conflicting answers but never touches unassigned IDs",()=>{
  const questions=[choice("rw-1"),choice("rw-2"),numeric];
  const candidates=findExamRecoveryCandidates(questions,
    {"rw-1":1,"math-1":"0.75"},
    {"rw-1":2,"rw-2":3,"math-1":" 3/4 ","forged":0},
  );
  assert.deepEqual(candidates,[
    {questionId:"rw-1",answer:2,replacesSavedAnswer:true},
    {questionId:"rw-2",answer:3,replacesSavedAnswer:false},
    {questionId:"math-1",answer:" 3/4 ",replacesSavedAnswer:true},
  ]);
  assert.deepEqual(findExamRecoveryCandidates(questions,
    {"rw-1":2,"rw-2":3,"math-1":" 3/4 "},
    {"rw-1":2,"rw-2":3,"math-1":" 3/4 "},
  ),[]);
});
test("SAT recovery rejects malformed or skipped local values and never guesses missing answers",()=>{
  const questions=[choice("a"),choice("b"),numeric];
  assert.deepEqual(findExamRecoveryCandidates(questions,
    {},{a:-1,b:9,"math-1":"not a numeric answer",unknown:1}),[]);
  assert.deepEqual(findExamRecoveryCandidates(questions,
    {"math-1":"2"}, {a:0,b:2,"math-1":"1".repeat(41)}),[
    {questionId:"a",answer:0,replacesSavedAnswer:false},
    {questionId:"b",answer:2,replacesSavedAnswer:false},
  ]);
  assert.deepEqual(findExamRecoveryCandidates([numeric],
    {},{"math-1":"  "}),[]);
});


test("SAT timed module submit retries with bounded exponential backoff",()=>{
  assert.deepEqual([1,2,3,4,5,6,7].map(timedExamSubmitRetryDelay),[
    3000,6000,12000,24000,30000,30000,30000,
  ]);
  assert.equal(timedExamSubmitRetryDelay(0),3000);
  assert.equal(timedExamSubmitRetryDelay(-4),3000);
  assert.equal(timedExamSubmitRetryDelay(100),30000);
});

test("SAT review shortcuts advance and wrap without mutating question indexes",()=>{
  assert.equal(nextExamReviewIndex([],4),null);
  assert.equal(nextExamReviewIndex([2,5,9],2),5);
  assert.equal(nextExamReviewIndex([9,2,5,5],5),9);
  assert.equal(nextExamReviewIndex([9,2,5],9),2);
  assert.equal(nextExamReviewIndex([0],0),0);
  assert.equal(nextExamReviewIndex([-1,3,NaN,1.5,3],2),3);
  const original=[7,2,7];
  assert.equal(nextExamReviewIndex(original,3),7);
  assert.deepEqual(original,[7,2,7]);
});

test("SAT recovery offers explicitly cleared answers without deleting unrelated server choices",()=>{
  const questions=[choice("rw-1"),choice("rw-2"),numeric];
  const server={"rw-1":2,"rw-2":1,"math-1":"3/4"};
  assert.deepEqual(findExamRecoveryCandidates(questions,server,{
    "rw-1":-1,"math-1":"",
  }),[
    {questionId:"rw-1",answer:-1,replacesSavedAnswer:true},
    {questionId:"math-1",answer:"",replacesSavedAnswer:true},
  ]);
  assert.deepEqual(findExamRecoveryCandidates(questions,server,{
    "math-1":"  ",
  }),[
    {questionId:"math-1",answer:"  ",replacesSavedAnswer:true},
  ]);
  assert.deepEqual(findExamRecoveryCandidates(questions,{},{
    "rw-1":-1,"math-1":"",
  }),[]);
  assert.deepEqual(findExamRecoveryCandidates(questions,server,{}),[],
    "Missing browser keys must never clear saved answers.");
  assert.deepEqual(findExamRecoveryCandidates(questions,server,{
    "rw-1":null,"math-1":"<script>",
  } as unknown as Record<string,number|string>),[]);
});

test("SAT save status only trusts exact current-module server acknowledgements",()=>{
  const module={
    title:"Reading & Writing",section:"rw" as const,
    deadline:"2026-11-13T12:00:00Z",durationSeconds:1920,
    questions:[choice("rw-1")],answers:{"rw-1":2},
  };
  const server={id:"exam-1",moduleIndex:0,module};
  assert.equal(examAnswerSaveConfirmed(server,"exam-1",0,"rw-1",2),true);
  assert.equal(examAnswerSaveConfirmed(server,"exam-1",0,"rw-1",1),false,
    "A 200 response with the older answer is not a saved update.");
  assert.equal(examAnswerSaveConfirmed(server,"exam-2",0,"rw-1",2),false);
  assert.equal(examAnswerSaveConfirmed(server,"exam-1",1,"rw-1",2),false);
  assert.equal(examAnswerSaveConfirmed(server,"exam-1",0,"unknown",2),false);
  assert.equal(examAnswerSaveConfirmed({...server,module:{...module,answers:{}}},
    "exam-1",0,"rw-1",2),false);
  assert.equal(examAnswerSaveConfirmed({...server,module:null},
    "exam-1",0,"rw-1",2),false);
  assert.equal(examAnswerSaveConfirmed({...server,moduleIndex:1},
    "exam-1",0,"rw-1",2),false);
  // Explicit clears are valid server saves too, not just filled answers.
  assert.equal(examAnswerSaveConfirmed({
    id:"exam-1",moduleIndex:2,module:{...module,answers:{"rw-1":-1}},
  },"exam-1",2,"rw-1",-1),true);
  assert.equal(examAnswerSaveConfirmed({
    id:"exam-1",moduleIndex:2,module:{...module,answers:{"math-1":""}},
  },"exam-1",2,"math-1",""),true);
});

