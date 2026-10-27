import test from "node:test";
import assert from "node:assert/strict";
import { EXAM_BLUEPRINTS, examQuestionCoverage } from "../lib/domain/exam-blueprints.ts";
test("SAT blueprint has the official total of 98 in 134 minutes",()=>{
 const sat=EXAM_BLUEPRINTS.find(e=>e.id==="sat")!;
 const c=examQuestionCoverage(sat,[]);
 assert.equal(c.totalQuestions,98);
 assert.equal(c.totalMinutes,134);
 assert.equal(c.required.rw,54);
 assert.equal(c.required.math,44);
});
test("EST I mandatory sections have 135 questions in 165 minutes",()=>{
 const est=EXAM_BLUEPRINTS.find(e=>e.id==="est-i")!;
 const c=examQuestionCoverage(est,[]);
 assert.equal(c.totalQuestions,135);
 assert.equal(c.totalMinutes,165);
});
test("readiness checks section shortages rather than overall total",()=>{
 const sat=EXAM_BLUEPRINTS[0];
 const bank=[
   ...Array.from({length:40},(_,i)=>({id:"r"+i,section:"rw" as const})),
   ...Array.from({length:58},(_,i)=>({id:"m"+i,section:"math" as const}))
 ];
 const c=examQuestionCoverage(sat,bank);
 assert.equal(c.questionCountReady,false);
 assert.equal(c.shortage.rw,14);
 assert.equal(c.shortage.math,0);
});

test("ACT core enhanced blueprint has 131 questions in 125 minutes",()=>{
 const act=EXAM_BLUEPRINTS.find(e=>e.id==="act")!;
 const c=examQuestionCoverage(act,[]);
 assert.equal(c.totalQuestions,131);
 assert.equal(c.totalMinutes,125);
 assert.equal(c.required.rw,86);
 assert.equal(c.required.math,45);
});
