import test from "node:test";
import assert from "node:assert/strict";
import { spacedReviewSchedule } from "../lib/domain/revision.ts";
const attempt = (date:string, answers:boolean[]) => ({
 id:date,date,section:"rw" as const,category:"Craft & Structure",correct:answers.filter(Boolean).length,
 total:answers.length,seconds:120,categoryStats:{},answers:{},questionIds:[],
 review:answers.map((good,i)=>({
   id:date+i,section:"rw" as const,category:"Craft & Structure",
   passage:"",prompt:"Prompt",options:["A","B"],selected:good?0:1,
   correct:0,isCorrect:good,explanation:""
 }))
});
test("failed review becomes due following day",()=>{
 const result=spacedReviewSchedule({practices:[attempt("2026-10-20",[false])]},new Date("2026-10-22T00:00:00Z"));
 assert.equal(result[0].dueOn,"2026-10-21");
 assert.equal(result[0].status,"due");
});
test("three latest correct reviews receive seven-day reminder",()=>{
 const result=spacedReviewSchedule({practices:[attempt("2026-10-20",[true,true,true])]},new Date("2026-10-22T00:00:00Z"));
 assert.equal(result[0].dueOn,"2026-10-27");
 assert.equal(result[0].status,"upcoming");
});
test("empty history has no reminders",()=>{
 assert.deepEqual(spacedReviewSchedule({practices:[]}),[]);
});
