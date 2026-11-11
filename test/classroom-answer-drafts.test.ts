import test from "node:test";
import assert from "node:assert/strict";
import {
  validateClassroomDraftAnswer,
  patchClassroomAnswerDraft,
  assertCompleteClassroomQuestionSet,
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
