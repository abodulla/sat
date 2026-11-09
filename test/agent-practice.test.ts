import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyData } from "../lib/domain/workspace.ts";
import {
  proposeAgentPractice, recentPracticeExclusions, validateAgentPracticeProposal,
} from "../lib/domain/agent-practice.ts";
import type { Data, PracticeRecord, Question, ReviewItem } from "../lib/domain/types.ts";

const bank = JSON.parse(readFileSync(
  new URL("../lib/questions.json", import.meta.url), "utf8",
)) as Question[];

function wrong(q:Question):ReviewItem {
  return {...q,selected:-1,isCorrect:false};
}
function completed(items:ReviewItem[],date="2026-11-09T12:00:00Z"):PracticeRecord {
  return {
    id:"p-"+date, date, section:items[0]?.section??"rw",
    category:items[0]?.category??"Mixed",
    correct:0,total:items.length,seconds:120,
    categoryStats:{},answers:{},questionIds:items.map(q=>q.id),
    review:items,
  };
}

test("agent offers no invented weak skill when there is no completed evidence",()=>{
  const result=proposeAgentPractice(emptyData(),bank,{});
  assert.equal(result.proposedPractice,null);
  assert.match(result.reason,/no specific weak skill/i);
});

test("agent finds a real original five-question recovery plan after a recorded mistake",()=>{
  const data=emptyData();
  const missed=bank.find(q=>q.category==="Craft & Structure")!;
  data.practices=[completed([wrong(missed)])];
  const result=proposeAgentPractice(data,bank,{});
  const p=result.proposedPractice;
  assert.ok(p);
  assert.equal(p.category,"Craft & Structure");
  assert.equal(p.section,"rw");
  assert.equal(p.count,5);
  assert.equal(p.difficulty,"all");
  assert.equal(p.freshOnly,true);
  assert.ok(p.freshAvailable>=5);
  assert.match(p.rationale,/recorded mistake/i);
  assert.deepEqual(validateAgentPracticeProposal(p),p);
  assert.deepEqual(recentPracticeExclusions(data,p.category),[missed.id]);
});

test("agent never claims fresh availability when original topic bank has been exhausted",()=>{
  const data=emptyData();
  const items=bank.filter(q=>q.category==="Craft & Structure");
  data.practices=[completed(items.map(wrong))];
  const result=proposeAgentPractice(data,bank,{category:"Craft & Structure"});
  assert.equal(result.proposedPractice,null);
  assert.match(result.reason,/fewer than five/i);
  assert.equal(recentPracticeExclusions(data,"Craft & Structure").length,items.length);
});

test("agent selects a Math setup only from real Math questions, never sends answer keys",()=>{
  const data=emptyData();
  const missed=bank.find(q=>q.category==="Algebra")!;
  data.practices=[completed([wrong(missed)])];
  const result=proposeAgentPractice(data,bank,{category:"Algebra"});
  const p=result.proposedPractice;
  assert.ok(p);
  assert.equal(p.section,"math");
  assert.equal(p.category,"Algebra");
  assert.ok(!JSON.stringify(result).includes(missed.explanation));
  assert.ok(!JSON.stringify(result).includes("correctAnswer"));
});

test("agent rejects malformed or model-forged practice proposals",()=>{
  const base={
    category:"Algebra",section:"math",count:5,difficulty:"all",
    freshOnly:true,freshAvailable:10,rationale:"Recorded improvement requires fresh questions.",
  };
  for(const invalid of [
    null,[],{...base,category:"System Administrator"},
    {...base,category:"Algebra",section:"rw"},
    {...base,count:27},{...base,freshOnly:false},{...base,freshAvailable:0},
    {...base,rationale:""},
  ]) assert.throws(()=>validateAgentPracticeProposal(invalid));
  assert.throws(()=>proposeAgentPractice(emptyData(),bank,{category:"Admin"}));
});

test("recent exclusions are deduplicated, bounded, and reject unsafe IDs",()=>{
  const data=emptyData();
  const topic=bank.filter(q=>q.category==="Algebra");
  data.practices=[
    completed([...topic.map(wrong),...topic.map(wrong),
      {...wrong(topic[0]),id:"../unsafe"}]),
  ];
  const result=recentPracticeExclusions(data,"Algebra");
  assert.equal(result.length,topic.length);
  assert.equal(new Set(result).size,result.length);
  assert.ok(!result.includes("../unsafe"));
});
