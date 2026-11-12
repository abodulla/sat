import test from "node:test";
import assert from "node:assert/strict";
import { initialExamStudy,updateExamStudy,suggestedExamSections } from "../lib/domain/exam-study.ts";
test("EST I and ACT study goals and completion records do not cross exam boundaries",()=>{
  const original=initialExamStudy("est-i");
  const next=updateExamStudy(original,"est-i","complete",{section:"literacy"},"2026-11-12T10:00:00.000Z");
  assert.equal(original.completed.literacy,undefined);
  assert.equal(next.completed.literacy,"2026-11-12T10:00:00.000Z");
  assert.throws(()=>updateExamStudy(next,"act","goal",{weeklyMinutes:90},"2026-11-12T11:00:00Z"),/another exam/);
  assert.throws(()=>updateExamStudy(next,"est-i","complete",{section:"science"},"2026-11-12T11:00:00Z"),/current exam/);
  const reset=updateExamStudy(next,"est-i","reset",{section:"literacy"},"2026-11-12T12:00:00Z");
  assert.equal(reset.completed.literacy,undefined);
});
test("weekly study goals validate bounds and integer steps",()=>{
  const original=initialExamStudy("act");
  const next=updateExamStudy(original,"act","goal",{weeklyMinutes:180},"2026-11-12T00:00:00Z");
  assert.equal(next.weeklyMinutes,180);
  for(const invalid of [-30,0,45,605,"120",NaN,Infinity])
    assert.throws(()=>updateExamStudy(original,"act","goal",{weeklyMinutes:invalid},"2026-11-12T00:00:00Z"));
});
test("section suggestions depend on observed practice rather than SAT scores",()=>{
  const results=suggestedExamSections("est-i",{exam:"est-i",sessions:2,sections:[
    {section:"literacy",sessions:2,correct:4,total:8,accuracy:50},
    {section:"math",sessions:0,correct:0,total:0,accuracy:null},
  ]});
  assert.equal(results[0].section,"math");
  assert.deepEqual(suggestedExamSections("act",null).map(x=>x.section),
    ["english","math","reading","science"]);
});
