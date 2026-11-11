import test from "node:test";
import assert from "node:assert/strict";
import { extraExamProgressSnapshot } from "../lib/domain/extra-exam-insights.ts";
import type { ExtraAttempt } from "../lib/domain/extra-exam-practice.ts";
const sample:ExtraAttempt[]=[
  {id:"1",exam:"est-i",section:"literacy",date:"2026-11-11",correct:3,total:4,seconds:80},
  {id:"2",exam:"est-i",section:"math",date:"2026-11-11",correct:2,total:4,seconds:60},
  {id:"3",exam:"act",section:"english",date:"2026-11-11",correct:1,total:4,seconds:90},
];
test("agent exam snapshot separates EST I and ACT practice, with no invented score",()=>{
  const report=extraExamProgressSnapshot(sample);
  assert.equal(report.recordCount,3);
  assert.equal(report.exams[0].sessions,2);
  assert.equal(report.exams[1].sessions,1);
  assert.equal(report.exams[0].sections[0].accuracy,75);
  assert.equal(report.exams[1].sections[0].accuracy,25);
  assert.equal(report.exams[1].sections[1].accuracy,null);
  assert.ok(!("score" in report));
  assert.match(report.note,/not full-length|not official|not.*score/i);
});
test("agent exam snapshot handles absent and malformed practice safely",()=>{
  const empty=extraExamProgressSnapshot([]);
  assert.ok(empty.exams.every(exam=>exam.sessions===0 &&
    exam.sections.every(section=>section.accuracy===null)));
  const incorrect={...sample[0],correct:10};
  const report=extraExamProgressSnapshot([incorrect,sample[2]]);
  assert.equal(report.exams[0].sessions,0);
  assert.equal(report.exams[1].sessions,1);
});

test("section analytics weight actual question totals rather than averaging session percentages",()=>{
  const two=[
    {id:"a",exam:"act" as const,section:"reading" as const,date:"2026-11-11",
      correct:1,total:4,seconds:40},
    {id:"b",exam:"act" as const,section:"reading" as const,date:"2026-11-11",
      correct:3,total:3,seconds:40},
    {id:"c",exam:"est-i" as const,section:"math" as const,date:"2026-11-11",
      correct:4,total:4,seconds:40},
  ];
  const report=extraExamProgressSnapshot(two);
  const act=report.exams.find(item=>item.exam==="act")!;
  const reading=act.sections.find(item=>item.section==="reading")!;
  assert.equal(reading.sessions,2);
  assert.equal(reading.correct,4);
  assert.equal(reading.total,7);
  assert.equal(reading.accuracy,57);
  assert.equal(act.sessions,2);
  const est=report.exams.find(item=>item.exam==="est-i")!;
  assert.equal(est.sessions,1);
  assert.equal(est.sections.find(item=>item.section==="math")!.accuracy,100);
});
