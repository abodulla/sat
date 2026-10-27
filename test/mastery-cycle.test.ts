import test from "node:test";
import assert from "node:assert/strict";
import { masteryRecoveryCycles } from "../lib/domain/mastery-cycle.ts";
import type { PracticeRecord, ReviewItem } from "../lib/domain/types.ts";
const review=(id:string,correct:boolean):ReviewItem=>({
  id,section:"rw",category:"Craft & Structure",prompt:"A question",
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
