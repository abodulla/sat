import test from "node:test";
import assert from "node:assert/strict";
import {buildStudentResults,type PrivateStudentResultRoom} from "../lib/domain/student-results.ts";
const rooms:PrivateStudentResultRoom[]=[{
  id:"room-1",name:"SAT Algebra",assignments:[
    {id:"quiz-1",title:"Linear equations",kind:"quiz"},
    {id:"quiz-2",title:"Quadratics",kind:"quiz"},
  ],
  submissions:[
    {assignmentId:"quiz-1",studentId:"student-a",submittedAt:"2026-11-10",correct:3,total:5,
      teacherFeedback:"Review the rule.",teacherRubric:{total:12,maximum:16,comment:"Clear solution"}},
    {assignmentId:"quiz-2",studentId:"student-a",submittedAt:"2026-11-12",correct:4,total:5},
    {assignmentId:"quiz-1",studentId:"student-b",submittedAt:"2026-11-13",correct:5,total:5,
      teacherFeedback:"Another student's private notes"},
    {assignmentId:"unknown",studentId:"student-a",submittedAt:"2026-11-13",correct:1,total:1},
  ],
}];
test("only current student's graded work, feedback and authorized assignment names are returned",()=>{
  const data=buildStudentResults(rooms,"student-a");
  assert.equal(data.count,2);
  assert.equal(data.withFeedback,1);
  assert.deepEqual(data.results.map(r=>r.title),["Quadratics","Linear equations"]);
  assert.equal(data.results[1].teacherFeedback,"Review the rule.");
  assert.equal(data.results[1].rubric?.total,12);
  assert.ok(!("review" in data.results[1]));
  assert.ok(!JSON.stringify(data).includes("student-b"));
  assert.ok(!JSON.stringify(data).includes("Another student's private notes"));
  assert.deepEqual(buildStudentResults(rooms,"missing"),{results:[],count:0,withFeedback:0});
});
