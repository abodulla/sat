import test from "node:test";
import assert from "node:assert/strict";
import {
  validateClassroomDraftAnswer,
  patchClassroomAnswerDraft,
  assertCompleteClassroomQuestionSet, confirmedClassroomAnswerSave,
} from "../lib/domain/classroom-answer-drafts.ts";

const items=[
  {id:"sat-rw-1",options:["A","B","C","D"]},
  {id:"teacher-123e4567-e89b-42d3-a456-426614174000-v1",
    options:["A","B","C","D"]},
];
test("SAT classroom drafts only accept assigned question IDs and valid choices",()=>{
  assert.deepEqual(validateClassroomDraftAnswer(items,items[1].id,3),
    {questionId:items[1].id,answer:3});
  assert.deepEqual(validateClassroomDraftAnswer(items,"sat-rw-1",-1),
    {questionId:"sat-rw-1",answer:-1});
  for(const [id,value] of [
    ["not-assigned",1],["__proto__",1],["sat-rw-1",4],
    ["sat-rw-1",-2],["sat-rw-1",2.5],["sat-rw-1","1"],
  ] as const) assert.throws(()=>validateClassroomDraftAnswer(items,id,value));
});
test("separate classroom answer patches retain prior choices",()=>{
  const a=patchClassroomAnswerDraft(null,"sat-rw-1",1);
  const b=patchClassroomAnswerDraft(a,items[1].id,2);
  const c=patchClassroomAnswerDraft(b,"sat-rw-1",3);
  assert.equal(a["sat-rw-1"],1);
  assert.equal(b[items[1].id],2);
  assert.equal(c["sat-rw-1"],3);
  assert.equal(c[items[1].id],2);
});
test("teachers cannot publish a smaller quiz than the count they requested",()=>{
  assert.doesNotThrow(()=>assertCompleteClassroomQuestionSet(10,10));
  assert.throws(()=>assertCompleteClassroomQuestionSet(4,10),/Not enough matching SAT/);
});

import {
  classroomAttemptDeadlineMs,
  classroomAttemptTimedOut,
  classroomSubmissionWindowClosed,
  classroomTimedAnswers,
  classroomSubmitRetryDelay,
} from "../lib/domain/classroom-attempt-timing.ts";

test("SAT classroom timer allows one-minute network grace but never extra answering",()=>{
  const started="2026-11-12T10:00:00.000Z";
  const deadline=Date.parse(started)+25*60_000;
  assert.equal(classroomAttemptDeadlineMs(started,25),deadline);
  assert.equal(classroomAttemptTimedOut(started,25,deadline-1),false);
  assert.equal(classroomAttemptTimedOut(started,25,deadline),true);
  assert.equal(classroomSubmissionWindowClosed(started,25,deadline+59_999),false);
  assert.equal(classroomSubmissionWindowClosed(started,25,deadline+60_001),true);
});

test("expired classroom submissions grade only validated server-autosaved choices",()=>{
  const questions=[
    {id:"sat-rw-1",options:["A","B","C","D"]},
    {id:"teacher-1",options:["A","B","C","D"]},
    {id:"sat-rw-3",options:["A","B","C","D"]},
  ];
  assert.deepEqual(classroomTimedAnswers(questions,{"sat-rw-1":2,"teacher-1":-1,
    "unknown":0,"sat-rw-3":999}),[
    {id:"sat-rw-1",answer:2},
    {id:"teacher-1",answer:-1},
    {id:"sat-rw-3",answer:-1},
  ]);
  assert.deepEqual(classroomTimedAnswers(questions,null),questions.map(q=>({
    id:q.id,answer:-1,
  })));
});

test("classroom timeout retry backoff is bounded",()=>{
  assert.deepEqual([1,2,3,4,5,6].map(classroomSubmitRetryDelay),
    [3000,6000,12000,24000,30000,30000]);
});

test("classroom autosave accepts only the exact confirmed question and answer",()=>{
  assert.equal(confirmedClassroomAnswerSave({
    saved:{questionId:"sat-rw-1",answer:2},
  },"sat-rw-1",2),true);
  assert.equal(confirmedClassroomAnswerSave({
    saved:{questionId:"sat-rw-1",answer:-1},
  },"sat-rw-1",-1),true);
  for(const response of [
    null,{},{ok:true},{saved:null},{saved:{questionId:"sat-rw-2",answer:2}},
    {saved:{questionId:"sat-rw-1",answer:3}},
    {saved:{questionId:"sat-rw-1",answer:"2"}},
    {saved:[{questionId:"sat-rw-1",answer:2}]},
  ]) assert.equal(confirmedClassroomAnswerSave(response,"sat-rw-1",2),false);
});

