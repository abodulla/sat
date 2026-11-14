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

test("student results deduplicate valid grades with the same instructor selection rule",()=>{
  const duplicated:PrivateStudentResultRoom[]=[{
    id:"current-room",name:"SAT classroom",
    assignments:[
      {id:"quiz-1",title:"Reading quiz",kind:"quiz"},
      {id:"quiz-2",title:"Math quiz",kind:"quiz"},
    ],
    submissions:[
      {id:"older",assignmentId:"quiz-1",studentId:"student-a",
        submittedAt:"2026-11-14T09:30:00+03:00",correct:0,total:4,
        teacherFeedback:"Old feedback"},
      {id:"newer",assignmentId:"quiz-1",studentId:"student-a",
        submittedAt:"2026-11-14T07:20:00Z",correct:3,total:4,
        teacherFeedback:"Reviewed the revised attempt"},
      {id:"other",assignmentId:"quiz-2",studentId:"student-a",
        submittedAt:"2026-11-14T07:10:00Z",correct:4,total:4},
      {id:"malformed",assignmentId:"quiz-2",studentId:"student-a",
        submittedAt:"2026-11-14T08:00:00Z",correct:5,total:4},
      {id:"invalid-date",assignmentId:"quiz-1",studentId:"student-a",
        submittedAt:"not-a-date",correct:4,total:4},
      {id:"not-assigned",assignmentId:"unknown",studentId:"student-a",
        submittedAt:"2026-11-14T09:00:00Z",correct:2,total:2},
      {id:"another-person",assignmentId:"quiz-1",studentId:"student-b",
        submittedAt:"2026-11-14T10:00:00Z",correct:4,total:4,
        teacherFeedback:"Never show a different learner's feedback"},
    ],
  }];
  for(const submissions of [duplicated[0].submissions,
      [...duplicated[0].submissions].reverse()]){
    const output=buildStudentResults([{...duplicated[0],submissions}],"student-a");
    assert.equal(output.count,2);
    assert.equal(output.withFeedback,1);
    assert.deepEqual(output.results.map(item=>item.assignmentId),["quiz-1","quiz-2"]);
    assert.equal(output.results[0].correct,3);
    assert.equal(output.results[0].teacherFeedback,"Reviewed the revised attempt");
    assert.equal(output.results[1].correct,4);
    assert.ok(!JSON.stringify(output).includes("student-b"));
    assert.ok(!JSON.stringify(output).includes("another-person"));
    assert.ok(!JSON.stringify(output).includes("Never show a different learner"));
    assert.ok(!("id" in output.results[0]),"Private submission IDs stay server-side.");
  }
});

test("student dashboard orders different classroom results by the true timestamp",()=>{
  const records:PrivateStudentResultRoom[]=[
    {id:"a",name:"First",assignments:[{id:"a1",title:"A",kind:"quiz"}],
      submissions:[{assignmentId:"a1",studentId:"student-a",
        submittedAt:"2026-11-14T10:00:00+03:00",correct:1,total:1}]},
    {id:"b",name:"Second",assignments:[{id:"b1",title:"B",kind:"quiz"}],
      submissions:[{assignmentId:"b1",studentId:"student-a",
        submittedAt:"2026-11-14T07:30:00Z",correct:1,total:1}]},
  ];
  assert.deepEqual(buildStudentResults(records,"student-a").results.map(r=>r.roomId),["b","a"]);
});

