import test from "node:test";
import assert from "node:assert/strict";
import {validateRubric,RUBRIC_CRITERIA} from "../lib/domain/teacher-rubric.ts";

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
