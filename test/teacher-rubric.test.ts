import test from "node:test";
import assert from "node:assert/strict";
import {validateRubric,RUBRIC_CRITERIA,sameRubricContent} from "../lib/domain/teacher-rubric.ts";

const scores={reasoning:4,accuracy:3,clarity:2,completion:1};
test("four-axis rubric computes a bounded score independent from objective marks",()=>{
  const rubric=validateRubric({scores,comment:"  Clear explanation  "},"2026-10-28T12:00:00Z");
  assert.deepEqual(rubric.scores,scores);
  assert.equal(rubric.total,10);
  assert.equal(rubric.maximum,16);
  assert.equal(rubric.comment,"Clear explanation");
  assert.equal(rubric.gradedAt,"2026-10-28T12:00:00Z");
  assert.deepEqual(RUBRIC_CRITERIA,["reasoning","accuracy","clarity","completion"]);
  assert.equal(validateRubric({scores:{reasoning:0,accuracy:0,clarity:0,completion:0}}).total,0);
  assert.equal(validateRubric({scores:{reasoning:4,accuracy:4,clarity:4,completion:4}}).total,16);
});
test("rubric rejects missing, fractional, negative, excessive or non-numeric grades",()=>{
  assert.throws(()=>validateRubric({scores:{...scores,completion:undefined}}),/whole number/);
  assert.throws(()=>validateRubric({scores:{...scores,accuracy:4.1}}),/whole number/);
  assert.throws(()=>validateRubric({scores:{...scores,accuracy:-1}}),/whole number/);
  assert.throws(()=>validateRubric({scores:{...scores,accuracy:5}}),/whole number/);
  assert.throws(()=>validateRubric({scores:{...scores,accuracy:"3"}}),/whole number/);
  assert.throws(()=>validateRubric({scores,comment:"x".repeat(601)}),/600 characters/);
  assert.throws(()=>validateRubric(null),/Provide rubric/);
});

test("rubric revisions preserve idempotence without replacing human grading",()=>{
  const prior={...validateRubric({scores,comment:"Show the algebra step."},
    "2026-11-13T10:00:00.000Z"),revision:"first"};
  const identical=validateRubric({scores,comment:"  Show the algebra step. "},
    "2026-11-13T11:00:00.000Z");
  assert.equal(sameRubricContent(prior,identical),true);
  assert.equal(sameRubricContent(prior,{...identical,comment:"Improved"}),false);
  assert.equal(sameRubricContent(prior,{...identical,scores:{...scores,clarity:3}}),false);
  assert.equal(sameRubricContent(undefined,identical),false);
});

import {confirmedTeacherRubricSave} from "../lib/domain/teacher-rubric.ts";
test("rubric save confirmation checks the correct submission and every score",()=>{
 const id="123e4567-e89b-42d3-a456-426614174000";
 const revision="123e4567-e89b-42d3-a456-426614174001";
 const comment="Review original algebra evidence.";
 const rubric={
  scores,total:10,maximum:16,comment,
  gradedAt:"2026-11-14T10:00:00.000Z",revision,
 };
 const ok={assessment:{id,teacherRubric:rubric}};
 assert.deepEqual(confirmedTeacherRubricSave(ok,id,scores,comment),{id,revision});
 for(const response of [
  null,{}, {assessment:null},
  {assessment:{...ok.assessment,id:"someone-else"}},
  {assessment:{id,teacherRubric:{...rubric,scores:{...scores,reasoning:3}}}},
  {assessment:{id,teacherRubric:{...rubric,total:9}}},
  {assessment:{id,teacherRubric:{...rubric,comment:"Different"}}},
  {assessment:{id,teacherRubric:{...rubric,revision:"bad"}}},
  {assessment:{id,teacherRubric:{...rubric,gradedAt:"not-a-date"}}},
 ])assert.equal(confirmedTeacherRubricSave(response,id,scores,comment),null);
 const {revision:oldRevision,...legacy}=rubric;
 assert.deepEqual(confirmedTeacherRubricSave({
  assessment:{id,teacherRubric:legacy},
 },id,scores,comment),{id,revision:null});
});

