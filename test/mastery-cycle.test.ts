import test from "node:test";
import assert from "node:assert/strict";
import { masteryRecoveryCycles } from "../lib/domain/mastery-cycle.ts";
import type { PracticeRecord, ReviewItem } from "../lib/domain/types.ts";
import type { MockExamResult } from "../lib/domain/exam-types.ts";
const review=(id:string,correct:boolean):ReviewItem=>({
  id,section:"rw",skill:"words-context",category:"Craft & Structure",prompt:"A question",
  passage:"",options:["one","two"],correct:0,selected:correct?0:1,
  explanation:"Explanation",isCorrect:correct,
});
const record=(date:string,q:ReviewItem):PracticeRecord=>({
  id:q.id+"-"+date,date,section:"rw",category:q.category,correct:Number(q.isCorrect),
  total:1,seconds:20,categoryStats:{},answers:{},questionIds:[q.id],review:[q],
});
test("mastery recovery requires five distinct new correct questions",()=>{
 const practices=[record("2026-10-01",review("miss",false)),
 ...[1,2,3,4,5].map(i=>record("2026-10-"+String(i+1).padStart(2,"0"),review("new"+i,true)))];
 const r=masteryRecoveryCycles({practices});
 assert.equal(r[0].status,"verified");assert.equal(r[0].newCorrect,5);
});
test("repeated identical questions cannot create a verified recovery",()=>{
 const r=masteryRecoveryCycles({practices:[record("2026-10-01",review("miss",false)),
 ...[1,2,3,4,5].map(i=>record("2026-10-"+String(i+1).padStart(2,"0"),review("repeat",true)))]});
 assert.equal(r[0].newCorrect,1);assert.equal(r[0].status,"building");
});
test("a fresh error resets a previously verified skill",()=>{
 const old=[record("2026-10-01",review("miss",false)),
 ...[1,2,3,4,5].map(i=>record("2026-10-"+String(i+1).padStart(2,"0"),review("new"+i,true)))];
 const r=masteryRecoveryCycles({practices:[...old,record("2026-10-09",review("later-miss",false))]});
 assert.equal(r[0].newCorrect,0);assert.equal(r[0].status,"needs-retry");
});

const completedExam=(date:string,id:string,correct:boolean):MockExamResult=>({
  id:"exam-"+date,startedAt:"2026-09-01T10:00:00.000Z",
  completedAt:date,correct:Number(correct),total:1,seconds:65,
  modules:[{index:0,title:"Reading module",section:"rw",correct:Number(correct),
    total:1,seconds:65,timedOut:false,review:[review(id,correct)]}],
});
test("completed SAT exam mistakes open fresh practice recovery, not automatic mastery",()=>{
  const exam=completedExam("2026-10-03T12:00:00.000Z","exam-miss",false);
  const cycle=masteryRecoveryCycles({practices:[],mockExams:[exam]});
  assert.equal(cycle.length,1);
  assert.equal(cycle[0].status,"needs-retry");
  assert.equal(cycle[0].lastMistakeSource,"exam");
  assert.equal(cycle[0].newCorrect,0);
  const sessions=[1,2,3,4,5].map(i=>
    record("2026-10-"+String(i+4).padStart(2,"0")+"T12:00:00.000Z",
      review("new-independent-"+i,true)));
  const verified=masteryRecoveryCycles({practices:sessions,mockExams:[exam]});
  assert.equal(verified[0].status,"verified");
  assert.equal(verified[0].newCorrect,5);
});
test("exam correct answers and old practice cannot verify recovery",()=>{
  const old=record("2026-10-01T12:00:00.000Z",review("old",true));
  const error=completedExam("2026-10-05T12:00:00.000Z","miss",false);
  const laterExam=completedExam("2026-10-06T12:00:00.000Z","exam-correct",true);
  const repeated=record("2026-10-07T12:00:00.000Z",review("old",true));
  const outcome=masteryRecoveryCycles({
    practices:[old,repeated],mockExams:[error,laterExam],
  });
  assert.equal(outcome[0].newCorrect,0);
  assert.equal(outcome[0].status,"needs-retry");
});
test("same-session correct answers do not count as post-error recovery",()=>{
  const miss=review("in-session-miss",false);
  const correct=[1,2,3,4,5].map(i=>review("same-session-"+i,true));
  const original=record("2026-10-10T12:00:00.000Z",miss);
  original.review=[miss,...correct];
  const outcome=masteryRecoveryCycles({practices:[original]});
  assert.equal(outcome[0].newCorrect,0);
  assert.equal(outcome[0].status,"needs-retry");
});
test("a later SAT exam mistake restarts a verified practice recovery",()=>{
  const prior=completedExam("2026-10-03T10:00:00.000Z","initial-miss",false);
  const exercises=[1,2,3,4,5].map(i=>
    record("2026-10-"+String(i+3).padStart(2,"0")+"T10:00:00.000Z",
      review("new-"+i,true)));
  const later=completedExam("2026-10-12T10:00:00.000Z","later-miss",false);
  const outcome=masteryRecoveryCycles({
    practices:exercises,mockExams:[later,prior],
  });
  assert.equal(outcome[0].status,"needs-retry");
  assert.equal(outcome[0].lastMistakeAt,later.completedAt);
  assert.equal(outcome[0].newCorrect,0);
});

test("correct guesses open review and a single fresh sitting cannot verify mastery",()=>{
  const guess = {...review("guessed",true),guessed:true};
  const first=record("2026-11-01T01:00:00Z",guess);
  const set=record("2026-11-02T01:00:00Z",review("q0",true));
  set.review=Array.from({length:5},(_,i)=>review("q"+i,true));
  const practices=[first,set];
  const cycle=()=>masteryRecoveryCycles({practices})[0];
  assert.equal(cycle().mistakenQuestionId,"guessed");
  assert.equal(cycle().newCorrect,5);
  assert.equal(cycle().status,"building");
  practices.push(record("2026-11-03T00:59:59Z",review("early",true)));
  practices.push(record("2026-11-03T01:00:00Z",review("q1",true)));
  assert.equal(cycle().status,"building");
  practices.push(record("2026-11-03T01:00:00Z",review("independent",true)));
  assert.equal(cycle().status,"building", "24 hours is too early");
  practices.push(record("2026-11-04T00:59:59Z",review("almost",true)));
  assert.equal(cycle().status,"building");
  practices.push(record("2026-11-04T01:00:00Z",review("independent48",true)));
  assert.equal(cycle().status,"verified");
  practices.push(record("2026-11-05T02:00:00Z",guess));
  assert.equal(cycle().status,"needs-retry");
});

import { gradePractice } from "../lib/scoring.ts";
import { readFileSync } from "node:fs";
import { analyzeSkillMastery } from "../lib/domain/mastery.ts";
import { emptyData } from "../lib/domain/workspace.ts";
import { agentMasteryRecovery } from "../lib/domain/agent-mastery.ts";
import { parseImport } from "../lib/domain/backups.ts";
import type {Question} from "../lib/domain/types.ts";
test("studio-math-030 cannot be mastered by 032 through 036, including old reviews without skill metadata",()=>{
 const bank: Question[]=JSON.parse(readFileSync("lib/content/sat-questions.json","utf8"));
 const data=emptyData();
 const graded=[30,32,33,34,35,36].map((number,index)=>{
   const question=bank.find(q=>q.id==="studio-math-0"+number)!;
   const item=gradePractice(bank,[{id:question.id,answer:index?question.correct:(question.correct+1)%4}]).review[0];
   assert.equal(item.skill,question.skill);
   return item;
 });
 data.practices=graded.map((q,i)=>({...record("2026-01-0"+(i+1),q),section:"math"}));
 const restored=parseImport(JSON.parse(JSON.stringify(data)));
 assert.equal(restored.practices[0].review?.[0].skill,"ratios-rates");
 assert.equal(analyzeSkillMastery(graded).length,4);
 for(const legacy of [false,true]){
   if(legacy) for(const practice of restored.practices) delete practice.review![0].skill;
   const [cycle]=masteryRecoveryCycles(restored);
   assert.equal(cycle.skill,"ratios-rates");
   assert.equal(cycle.status,"needs-retry");
   assert.equal(cycle.newCorrect,0);
   assert.equal(agentMasteryRecovery(restored,{}).trackedSkills[0].distinctCorrectSinceLastMistake,0);
 }
});
test("assistance, diagnostic answers, repeated IDs, guesses and unknown skills cannot certify mastery",()=>{
 const miss=record("2026-01-01",review("error",false));
 const records=[miss,record("2026-01-02",{...review("help",true),assisted:true}),
    {...record("2026-01-03",review("baseline",true)),kind:"diagnostic" as const},
    record("2026-01-04",review("help",true)),record("2026-01-05",review("independent",true))];
 assert.equal(masteryRecoveryCycles({practices:records})[0].newCorrect,1);
 for(const p of records) delete p.review![0].skill;
 assert.equal(masteryRecoveryCycles({practices:records})[0].newCorrect,0);
});
