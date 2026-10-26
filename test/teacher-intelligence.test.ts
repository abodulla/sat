import test from "node:test";
import assert from "node:assert/strict";
import { teacherIntelligence } from "../lib/domain/teacher-intelligence.ts";
test("teacher summary detects late work and weak topics",()=>{
  const now = new Date("2026-10-26T12:00:00Z");
  const room = {
    members:[{id:"a",name:"Ali"},{id:"b",name:"Mona"}],
    assignments:[{id:"old",title:"Quiz",dueAt:"2026-10-25T12:00:00Z"},
      {id:"new",title:"Practice",dueAt:null}],
    submissions:[{studentId:"a",assignmentId:"old",submittedAt:"2026-10-25T09:00:00Z",
      correct:1,total:5,review:Array.from({length:5},(_,i)=>({
        category:"Algebra", section:"math" as const,isCorrect:i===0
      }))}]
  };
  const result=teacherIntelligence(room,now);
  assert.equal(result.studentsNeedingSupport,2);
  assert.equal(result.students.find(x=>x.id==="b")?.overdue,1);
  assert.equal(result.students.find(x=>x.id==="a")?.weakestSkill,"Algebra");
  assert.equal(result.topics[0]?.accuracy,20);
  assert.equal(result.assignments[0].completionPercent,50);
});
test("unattempted students are not labeled low performers without evidence",()=>{
 const result=teacherIntelligence({members:[{id:"a",name:"A"}],assignments:[],submissions:[]});
 assert.equal(result.students[0].accuracy,null);
 assert.equal(result.students[0].needsAttention,false);
 assert.deepEqual(result.topics,[]);
});
