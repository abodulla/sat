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

test("teacher analytics match gradebook: no removed learners, deleted work or duplicate scores",()=>{
  const review=(correct:boolean)=>Array.from({length:3},(_,i)=>({
    category:"Algebra",section:"math" as const,isCorrect:correct && i===0,
  }));
  const room={
    members:[{id:"active",name:"Active learner"}],
    assignments:[{id:"current",title:"Current activity",dueAt:null}],
    submissions:[
      {id:"stale",studentId:"active",assignmentId:"current",
        submittedAt:"2026-11-14T09:00:00+03:00",correct:0,total:3,review:review(false)},
      {id:"latest",studentId:"active",assignmentId:"current",
        submittedAt:"2026-11-14T07:30:00Z",correct:1,total:3,review:review(true)},
      {id:"removed",studentId:"left",assignmentId:"current",
        submittedAt:"2026-11-14T08:30:00Z",correct:0,total:3,review:review(false)},
      {id:"retired",studentId:"active",assignmentId:"retired",
        submittedAt:"2026-11-14T08:30:00Z",correct:0,total:3,review:review(false)},
      {id:"corrupt",studentId:"active",assignmentId:"current",
        submittedAt:"2026-11-14T10:30:00Z",correct:1.5,total:3,review:review(false)},
    ],
  };
  for(const submissions of [room.submissions,[...room.submissions].reverse()]){
    const result=teacherIntelligence({...room,submissions},new Date("2026-11-15T00:00:00Z"));
    assert.equal(result.totalSubmissions,1);
    assert.equal(result.enrolled,1);
    assert.equal(result.students[0].submitted,1);
    assert.equal(result.students[0].accuracy,33);
    assert.equal(result.students[0].lastActivity,"2026-11-14T07:30:00Z");
    assert.equal(result.assignments[0].completionPercent,100);
    assert.equal(result.assignments[0].averageAccuracy,33);
    assert.equal(result.topics[0].attempted,3);
    assert.equal(result.topics[0].accuracy,33);
  }
});

test("teacher last activity is ordered by actual instant, not formatted timezone string",()=>{
  const room={
    members:[{id:"s1",name:"Student"}],
    assignments:[{id:"a",title:"A",dueAt:null},{id:"b",title:"B",dueAt:null}],
    submissions:[
      {studentId:"s1",assignmentId:"a",submittedAt:"2026-11-14T10:00:00+03:00",
        correct:1,total:1,review:[]},
      {studentId:"s1",assignmentId:"b",submittedAt:"2026-11-14T07:20:00Z",
        correct:1,total:1,review:[]},
    ],
  };
  assert.equal(teacherIntelligence(room).students[0].lastActivity,
    "2026-11-14T07:20:00Z");
});

