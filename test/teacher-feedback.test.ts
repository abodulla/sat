import test from "node:test";
import assert from "node:assert/strict";
import { validateTeacherFeedback } from "../lib/domain/teacher-feedback.ts";
test("validates meaningful bounded instructor comments",()=>{
 assert.equal(validateTeacherFeedback("  Review the equation  "),"Review the equation");
 assert.throws(()=>validateTeacherFeedback("no"));
 assert.throws(()=>validateTeacherFeedback("x".repeat(1001)));
 assert.throws(()=>validateTeacherFeedback({message:"unsafe"}));
});
