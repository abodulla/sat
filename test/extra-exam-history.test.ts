import test from "node:test";
import assert from "node:assert/strict";
import {
  summarizeExtraAttempt,validExtraAttemptId,type SavedExtraAttempt,
} from "../lib/domain/extra-exam-history.ts";
import {gradeExtraPractice} from "../lib/domain/extra-exam-practice.ts";

const attemptId="123e4567-e89b-42d3-a456-426614174000";
const record:SavedExtraAttempt={
  id:attemptId,exam:"act",section:"reading",
  date:"2026-11-11T15:30:00.000Z",correct:0,total:4,seconds:140,
  review:gradeExtraPractice("act","reading",{}).review,
};
test("history list reports whether a completed review exists without exposing answer keys",()=>{
  const summary=summarizeExtraAttempt(record);
  assert.equal(summary.reviewAvailable,true);
  assert.equal(summary.id,attemptId);
  assert.equal(summary.total,4);
  assert.ok(!("review" in summary));
  assert.ok(!JSON.stringify(summary).includes("correctAnswer"));
  assert.ok(!JSON.stringify(summary).includes("explanation"));
  assert.ok(record.review?.every(q=>q.explanation&&q.correct>=0));
});
test("older EST/ACT attempts remain compatible as score-only history",()=>{
  const {review:_review,...legacy}=record;
  const result=summarizeExtraAttempt(legacy);
  assert.equal(result.reviewAvailable,false);
  assert.equal(result.correct,0);
});
test("completed attempt lookup IDs accept only version-4 UUIDs",()=>{
  assert.equal(validExtraAttemptId(attemptId),true);
  assert.equal(validExtraAttemptId(attemptId.toUpperCase()),true);
  assert.equal(validExtraAttemptId("123e4567-e89b-12d3-a456-426614174000"),false);
  assert.equal(validExtraAttemptId("../other-student"),false);
  assert.equal(validExtraAttemptId(""),false);
  assert.equal(validExtraAttemptId(null),false);
});
