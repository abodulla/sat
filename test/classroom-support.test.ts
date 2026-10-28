import test from "node:test";
import assert from "node:assert/strict";
import {classroomSupportSuggestions} from "../lib/domain/classroom-support.ts";
import type {StudentInsight} from "../lib/domain/teacher-intelligence.ts";

const student=(overrides:Partial<StudentInsight>={}):StudentInsight=>({
 id:"student-a",name:"Learner A",submitted:0,assigned:2,
 accuracy:null,overdue:0,lastActivity:null,weakestSkill:null,
 needsAttention:false,...overrides,
});
test("follow-up prompts distinguish overdue, under-practiced and strong performance",()=>{
 const suggestions=classroomSupportSuggestions([
  student({id:"overdue",name:"Learner B",overdue:2,submitted:1}),
  student({id:"needs-practice",name:"Learner C",accuracy:54,submitted:2,weakestSkill:"Craft & Structure",needsAttention:true}),
  student({id:"starting",name:"Learner D"}),
  student({id:"strong",name:"Learner E",accuracy:90,submitted:3}),
 ]);
 assert.deepEqual(suggestions.filter(x=>x.severity==="action").map(x=>x.studentId),["needs-practice","overdue"]);
 assert.ok(suggestions.some(x=>x.studentId==="starting"&&x.nextStep.includes("access")));
 assert.ok(suggestions.some(x=>x.studentId==="strong"&&x.severity==="celebrate"));
 assert.ok(suggestions.some(x=>x.studentId==="needs-practice"&&x.reason.includes("Craft & Structure")));
});
test("limited data is never automatically treated as failure",()=>{
 const result=classroomSupportSuggestions([student({id:"new"})]);
 assert.equal(result.length,1);
 assert.equal(result[0].severity,"observe");
 assert.ok(!result[0].reason.toLowerCase().includes("failed"));
 assert.deepEqual(classroomSupportSuggestions([]),[]);
});
