import test from "node:test";
import assert from "node:assert/strict";
import {submissionsAwaitingFeedback} from "../lib/domain/instructor-review.ts";
test("teacher follow-up count includes only submitted work with no feedback or rubric",()=>{
  const submitted=[
    {},
    {teacherFeedback:""},
    {teacherFeedback:"  "},
    {teacherFeedback:"Great work"},
    {teacherRubric:{score:3}},
    {teacherFeedback:" ",teacherRubric:{score:2}},
  ];
  assert.equal(submissionsAwaitingFeedback(submitted),3);
  assert.equal(submissionsAwaitingFeedback([]),0);
  assert.equal(submissionsAwaitingFeedback([{teacherFeedback:"Reviewed"}]),0);
});
