import test from "node:test";
import assert from "node:assert/strict";
import { initialExamStudy,updateExamStudy,suggestedExamSections,examLearningSectionInsights } from "../lib/domain/exam-study.ts";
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

test("EST I section metrics combine drill and timed histories while excluding ACT",()=>{
  const progress={exam:"est-i" as const,sessions:1,sections:[
    {section:"literacy" as const,sessions:1,correct:3,total:4,accuracy:75},
    {section:"math" as const,sessions:0,correct:0,total:0,accuracy:null},
  ]};
  const timed=[
    {id:"one",exam:"est-i" as const,createdAt:"t",completedAt:"t",
      correct:3,total:8,sections:[
        {section:"literacy" as const,correct:1,total:4},
        {section:"math" as const,correct:2,total:4},
      ]},
    {id:"other",exam:"act" as const,createdAt:"t",completedAt:"t",
      correct:4,total:4,sections:[{section:"english" as const,correct:4,total:4}]},
  ];
  const insights=examLearningSectionInsights("est-i",progress,timed);
  assert.deepEqual(insights.map(x=>({section:x.section,sessions:x.sessions,accuracy:x.accuracy})),[
    {section:"literacy",sessions:2,accuracy:50},
    {section:"math",sessions:1,accuracy:50},
  ]);
  assert.deepEqual(insights.map(x=>({drill:x.drillCorrect,timed:x.timedCorrect})),[
    {drill:3,timed:1},{drill:0,timed:2},
  ]);
  assert.equal(examLearningSectionInsights("act",progress,timed)[0].accuracy,100);
  assert.equal(examLearningSectionInsights("act",progress,timed)[1].accuracy,null);
});
test("recommendations prefer unmeasured sections, then lower observed combined accuracy",()=>{
  const timed=[
    {id:"one",exam:"est-i" as const,createdAt:"t",completedAt:"t",
      correct:2,total:8,sections:[
        {section:"literacy" as const,correct:1,total:4},
        {section:"math" as const,correct:1,total:4},
      ]},
  ];
  const progress={exam:"est-i" as const,sessions:1,sections:[
    {section:"literacy" as const,sessions:1,correct:4,total:4,accuracy:100},
    {section:"math" as const,sessions:0,correct:0,total:0,accuracy:null},
  ]};
  const ranked=suggestedExamSections("est-i",progress,timed);
  assert.equal(ranked[0].section,"math","Weakest measured section should come first");
  assert.equal(ranked[0].timedSessions,1);
  assert.equal(suggestedExamSections("est-i",progress,[])[0].section,"math",
    "An unmeasured section should be recommended first");
  assert.deepEqual(suggestedExamSections("act",null).map(x=>x.section),
    ["english","math","reading","science"]);
});
test("invalid timed results and misrouted drill summaries are ignored",()=>{
  const invalid=[{id:"bad",exam:"est-i" as const,createdAt:"t",completedAt:"t",
    correct:20,total:4,sections:[{section:"literacy" as const,correct:20,total:4}]}];
  assert.equal(examLearningSectionInsights("est-i",null,invalid)[0].accuracy,null);
  const other={exam:"act" as const,sessions:1,sections:[
    {section:"english" as const,sessions:1,correct:4,total:4,accuracy:100}
  ]};
  assert.equal(examLearningSectionInsights("est-i",other,[])[0].accuracy,null);
});
