import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { coachFollowupReport, type CoachFollowupRecord } from "../lib/domain/agent-followup.ts";
import { emptyData } from "../lib/domain/workspace.ts";
import type { Question, ReviewItem, PracticeRecord, Data } from "../lib/domain/types.ts";

const bank=JSON.parse(readFileSync(
  new URL("../lib/questions.json",import.meta.url),"utf8",
)) as Question[];
const algebra=bank.filter(q=>q.category==="Algebra");
const baseline:CoachFollowupRecord={
  category:"Algebra",
  completedAt:"2026-11-09T18:00:00.000Z",
  lessonCorrect:3,
  lessonTotal:3,
  coachedQuestionIds:[algebra[0].id,algebra[1].id,algebra[2].id],
};
function answer(q:Question,correct=true):ReviewItem{
  return {...q,selected:correct?q.correct:(q.correct+1)%q.options.length,
    isCorrect:!correct}; // deliberately inverted: recheck against bank
}
function practice(id:string,date:string,review:ReviewItem[]):PracticeRecord{
  return {
    id,date,section:"math",category:"Algebra",correct:0,total:review.length,
    seconds:150,categoryStats:{},answers:{},questionIds:review.map(q=>q.id),
    review,
  };
}

test("AI coaching score never becomes independent mastery evidence",()=>{
  const workspace=emptyData();
  const snapshot=JSON.stringify(workspace);
  const report=coachFollowupReport(baseline,workspace,bank);
  assert.deepEqual(report.coaching,{correct:3,total:3,countsForMastery:false});
  assert.deepEqual(report.independentPractice,{
    sessions:0,freshQuestions:0,freshCorrect:0,freshMistakes:0,
  });
  assert.equal(report.recovery,null);
  assert.match(report.nextStep,/separate fresh Practice Lab/i);
  assert.equal(JSON.stringify(workspace),snapshot);
});

test("only post-lesson unique original practice answers count, regraded against original key",()=>{
  assert.ok(algebra.length>=10);
  const workspace:Data=emptyData();
  workspace.practices=[
    practice("before","2026-11-09T17:00:00Z",[answer(algebra[3])]),
    practice("after-one","2026-11-09T19:00:00Z",[
      answer(algebra[3]), // already practiced before lesson: reject
      answer(algebra[0]), // coached question: reject
      answer(algebra[4]), // a genuinely fresh correct answer
      answer(algebra[5],false), // a genuinely fresh incorrect answer
      answer(algebra[4]), // duplicate: reject
    ]),
    practice("after-two","2026-11-09T20:00:00Z",[
      answer(algebra[6]), // new correct
      answer(algebra[5]), // earlier miss: same ID, reject
    ]),
    practice("other-skill","2026-11-09T21:00:00Z",[
      answer(bank.find(q=>q.category==="Craft & Structure")!),
    ]),
  ];
  const untouched=JSON.stringify(workspace);
  const report=coachFollowupReport(baseline,workspace,bank);
  assert.deepEqual(report.independentPractice,{
    sessions:2,freshQuestions:3,freshCorrect:2,freshMistakes:1,
  });
  assert.match(report.nextStep,/Review the missed independent questions/);
  assert.equal(report.coaching.correct,3);
  assert.equal(JSON.stringify(workspace),untouched);
});

test("empty or invalid practice reviews are not invented as positive evidence",()=>{
  const workspace=emptyData();
  workspace.practices=[practice("ungraded","2026-11-09T19:00:00Z",[])];
  workspace.activeExam={id:"12345678-1234-1234-1234-123456789abc",answers:{},accessToken:"private-hidden",questionIndex:0};
  const report=coachFollowupReport(baseline,workspace,bank);
  assert.equal(report.independentPractice.freshQuestions,0);
  assert.ok(!JSON.stringify(report).includes("private-hidden"));
});

test("at least five distinct new correctly checked questions are recorded as evidence, not an official SAT score",()=>{
  const workspace=emptyData();
  workspace.practices=[
    practice("five","2026-11-09T19:00:00Z",algebra.slice(3,8).map(q=>({...answer(q),isCorrect:true}))),
  ];
  const report=coachFollowupReport(baseline,workspace,bank);
  assert.equal(report.independentPractice.freshQuestions,5);
  assert.equal(report.independentPractice.freshCorrect,5);
  assert.equal(report.independentPractice.freshMistakes,0);
  assert.match(report.nextStep,/five distinct correct independent answers/);
  assert.equal(report.recovery,null);
  assert.match(report.evidenceNote,/not official SAT certification/);
});

test("follow-up rejects fake future key content and malformed lesson date",()=>{
  const workspace=emptyData();
  workspace.practices=[
    practice("bad","2026-11-09T21:00:00Z",[
      {...answer(algebra[3]),id:"made-up-question",isCorrect:true},
      {...answer(algebra[4]),selected:999,isCorrect:true},
    ]),
  ];
  const report=coachFollowupReport(baseline,workspace,bank);
  assert.equal(report.independentPractice.freshQuestions,0);
  assert.throws(()=>coachFollowupReport({
    ...baseline,completedAt:"not-a-date",
  },workspace,bank),/Invalid lesson completion time/);
});

test("coaching follow-up keeps ratios evidence separate from other math and unreleased checks", () => {
  const read = (file: string): Question[] =>
    JSON.parse(readFileSync("lib/content/" + file + ".json", "utf8"));
  const study = [...read("sat-questions"), ...read("mastery-skills")];
  const ratio = study.find(q => q.id === "studio-math-030")!;
  const unrelated = study.filter(q => /^studio-math-03[2-6]$/.test(q.id));
  const checks = study.filter(q => q.id.startsWith("mastery-ratios-rates-"));
  const previous = { ...baseline, category: ratio.category, coachedQuestionIds: [ratio.id] };
  const workspace = emptyData();
  workspace.practices = [
    practice("miss", "2026-11-09T18:01:00Z", [{...answer(ratio,false),isCorrect:false}]),
    practice("unrelated", "2026-11-09T19:00:00Z", unrelated.map(q=>({...answer(q),isCorrect:true}))),
  ];
  const first = coachFollowupReport(previous, workspace, study);
  assert.equal(first.skill, "ratios-rates");
  assert.equal(first.recovery?.status, "needs-retry");
  assert.equal(first.independentPractice.freshQuestions, 0);
  assert.equal(first.practiceProposal?.freshAvailable, checks.length - 2);
  workspace.practices.push(practice("try", "2026-11-09T20:00:00Z", [
    {...answer(checks[0]),isCorrect:true,assisted:true},
    {...answer(checks[1]),isCorrect:true},
  ]));
  const later = coachFollowupReport(previous, workspace, study);
  assert.equal(later.independentPractice.freshCorrect, 1);
  assert.equal(later.recovery?.distinctCorrect, 1);
  assert.equal(later.practiceProposal, null);
});
