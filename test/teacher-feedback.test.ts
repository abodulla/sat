import test from "node:test";
import assert from "node:assert/strict";
import { validateTeacherFeedback } from "../lib/domain/teacher-feedback.ts";
test("validates meaningful bounded instructor comments",()=>{
 assert.equal(validateTeacherFeedback("  Review the equation  "),"Review the equation");
 assert.throws(()=>validateTeacherFeedback("no"));
 assert.throws(()=>validateTeacherFeedback("x".repeat(1001)));
 assert.throws(()=>validateTeacherFeedback({message:"unsafe"}));
});

import { confirmedTeacherFeedbackSave } from "../lib/domain/teacher-feedback.ts";
test("teacher feedback requires exact server acknowledgement, not just HTTP 200",()=>{
 const submissionId="123e4567-e89b-42d3-a456-426614174000";
 const revision="123e4567-e89b-42d3-a456-426614174001";
 const text="Review your original SAT evidence.";
 const confirmed={feedback:{id:submissionId,teacherFeedback:text,feedbackRevision:revision}};
 assert.deepEqual(confirmedTeacherFeedbackSave(confirmed,submissionId,text),{
  id:submissionId,teacherFeedback:text,feedbackRevision:revision,
 });
 for(const reply of [
  null,{}, {ok:true}, {feedback:null}, {feedback:[]},
  {feedback:{...confirmed.feedback,id:"another-submission"}},
  {feedback:{...confirmed.feedback,teacherFeedback:"Different comment"}},
  {feedback:{...confirmed.feedback,feedbackRevision:"invalid"}},
  {feedback:{id:submissionId,teacherFeedback:text}},
 ])assert.equal(confirmedTeacherFeedbackSave(reply,submissionId,text),null);
 assert.equal(confirmedTeacherFeedbackSave({
  feedback:{id:submissionId,teacherFeedback:text,feedbackRevision:null},
 },submissionId,text)?.feedbackRevision,null,
 "Legacy unchanged comments can have a null server revision.");
});

