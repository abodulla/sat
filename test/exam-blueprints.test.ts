import test from "node:test";
import assert from "node:assert/strict";
import {EXAM_BLUEPRINTS,examQuestionCoverage} from "../lib/domain/exam-blueprints.ts";
test("SAT is the only supported full-exam blueprint",()=>{
  assert.equal(EXAM_BLUEPRINTS.length,1);
  const sat=EXAM_BLUEPRINTS[0];
  assert.equal(sat.id,"sat");
  assert.equal(sat.modules.reduce((n,m)=>n+m.questions,0),98);
  assert.equal(sat.modules.reduce((n,m)=>n+m.minutes,0),134);
  const coverage=examQuestionCoverage(sat,[]);
  assert.equal(coverage.questionCountReady,false);
  assert.deepEqual(coverage.required,{rw:54,math:44});
});
