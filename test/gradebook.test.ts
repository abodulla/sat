import test from "node:test";
import assert from "node:assert/strict";
import { buildGradebook, gradebookCounts, gradebookCsv, csvField } from "../lib/domain/gradebook.ts";

const room = {
  members:[{id:"s1",name:"Zara"},{id:"s2",name:"Adam"}],
  assignments:[
    {id:"a1",title:"SAT Algebra",dueAt:"2026-10-27T12:00:00.000Z"},
    {id:"a2",title:"Grammar Quiz",dueAt:"2026-10-30T12:00:00.000Z"},
    {id:"a3",title:"Open review",dueAt:null},
  ],
  submissions:[
    {id:"old",studentId:"s1",assignmentId:"a1",submittedAt:"2026-10-26T10:00:00Z",correct:2,total:4},
    {id:"new",studentId:"s1",assignmentId:"a1",submittedAt:"2026-10-27T10:00:00Z",correct:3,total:4,teacherFeedback:"Good progress"},
    {id:"bad",studentId:"s2",assignmentId:"a2",submittedAt:"2026-10-27T10:00:00Z",correct:12,total:2},
  ],
};

test("gradebook keeps every approved student/assignment and never invents zero scores",()=>{
  const rows=buildGradebook(room,{},new Date("2026-10-28T18:00:00Z"));
  assert.equal(rows.length,6);
  assert.equal(rows[0].studentName,"Adam");
  const submitted=rows.find(row=>row.studentId==="s1"&&row.assignmentId==="a1")!;
  assert.equal(submitted.status,"submitted");
  assert.equal(submitted.correct,3);
  assert.equal(submitted.total,4);
  assert.equal(submitted.accuracy,75);
  assert.equal(submitted.feedback,true);
  const overdue=rows.find(row=>row.studentId==="s2"&&row.assignmentId==="a1")!;
  assert.equal(overdue.status,"overdue");
  assert.equal(overdue.accuracy,null);
  assert.equal(overdue.correct,null);
  const future=rows.find(row=>row.studentId==="s2"&&row.assignmentId==="a2")!;
  assert.equal(future.status,"pending");
  assert.equal(future.total,null);
  assert.deepEqual(gradebookCounts(rows),{total:6,submitted:1,overdue:1,pending:4});
});

test("filters are conjunctive and do not alter source data",()=>{
  const rows=buildGradebook(room,{studentId:"s2",status:"overdue"},new Date("2026-10-28T18:00:00Z"));
  assert.deepEqual(rows.map(row=>row.assignmentId),["a1"]);
  assert.deepEqual(buildGradebook(room,{assignmentId:"a3",status:"overdue"},new Date("2026-10-28T18:00:00Z")),[]);
  assert.equal(room.submissions.length,3);
});

test("CSV safely escapes commas, quotations, newlines and spreadsheet formulas",()=>{
  assert.equal(csvField('Jane, "student"'),'"Jane, ""student"""');
  assert.equal(csvField('=HYPERLINK("https://invalid.test")'),'"\'=HYPERLINK(""https://invalid.test"")"');
  assert.equal(csvField("   +SUM(A1:A3)"),'"\'   +SUM(A1:A3)"');
  assert.equal(csvField("-42"),'"\'-42"');
  assert.equal(csvField(null),'""');
  const rows=buildGradebook({...room,members:[{id:"s1",name:"=1+1"}],assignments:[{id:"a1",title:"Math, Skills",dueAt:null}]});
  const csv=gradebookCsv(rows);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes('"\'=1+1"'));
  assert.ok(csv.includes('"Math, Skills"'));
  assert.ok(csv.includes('"75"'));
  assert.ok(csv.endsWith("\r\n"));
});

test("CSV distinguishes absent submissions from submitted work awaiting teacher feedback",()=>{
  const now=new Date("2026-10-28T18:00:00Z");
  const initial=gradebookCsv(buildGradebook(room,{},now));
  assert.ok(initial.includes('"Provided"'));
  assert.ok(initial.includes('"Not applicable"'));
  const withUnreviewed={...room,submissions:room.submissions.filter(item=>item.id!=="new")};
  const unreviewed=gradebookCsv(buildGradebook(withUnreviewed,{},now));
  assert.ok(unreviewed.includes('"Needs feedback"'));
  assert.ok(!unreviewed.includes('"Not provided"'));
});

test("gradebook filters submitted work that needs feedback and retains submission ids",()=>{
  const now=new Date("2026-10-28T18:00:00Z");
  const missing=buildGradebook(room,{feedbackStatus:"missing"},now);
  assert.deepEqual(missing,[]);
  const provided=buildGradebook(room,{feedbackStatus:"provided"},now);
  assert.equal(provided.length,1);
  assert.equal(provided[0].submissionId,"new");
  assert.equal(provided[0].studentId,"s1");
  const withRubric={...room,submissions:[...room.submissions,
    {id:"rubric",studentId:"s2",assignmentId:"a2",
      submittedAt:"2026-10-28T10:00:00Z",correct:1,total:2,
      teacherRubric:{total:12,maximum:16}}]};
  const graded=buildGradebook(withRubric,{feedbackStatus:"provided"},now);
  assert.equal(graded.length,2);
  assert.equal(graded.find(row=>row.studentId==="s2")?.feedback,true);
  const absent=buildGradebook({...room,submissions:room.submissions.filter(row=>row.id!=="new")},{
    feedbackStatus:"missing"},now);
  assert.equal(absent.length,1);
  assert.equal(absent[0].submissionId,"old");
  assert.ok(!absent.some(row=>row.status!=="submitted"));
});

test("gradebook selects the latest actual instant across time zone offsets",()=>{
  const offsetRoom={
    members:[{id:"student",name:"Student"}],
    assignments:[{id:"practice",title:"SAT practice",dueAt:null}],
    submissions:[
      // Text comparison incorrectly prefers the later-looking 09:30+03
      // over 07:20Z, although 09:30+03 is 06:30Z.
      {id:"old",studentId:"student",assignmentId:"practice",
        submittedAt:"2026-11-14T09:30:00+03:00",correct:1,total:4},
      {id:"latest",studentId:"student",assignmentId:"practice",
        submittedAt:"2026-11-14T07:20:00Z",correct:3,total:4,teacherFeedback:"Updated"},
    ],
  };
  for(const submissions of [offsetRoom.submissions,[...offsetRoom.submissions].reverse()]){
    const rows=buildGradebook({...offsetRoom,submissions});
    assert.equal(rows.length,1);
    assert.equal(rows[0].submissionId,"latest");
    assert.equal(rows[0].correct,3);
    assert.equal(rows[0].feedback,true);
    assert.ok(gradebookCsv(rows).includes('"3"'));
  }
});

test("gradebook ignores orphaned, malformed and older duplicate submission snapshots",()=>{
  const caseRoom={
    members:[{id:"s1",name:"Student"}],
    assignments:[{id:"a1",title:"Current activity",dueAt:null}],
    submissions:[
      {id:"valid",studentId:"s1",assignmentId:"a1",
        submittedAt:"2026-11-13T09:00:00Z",correct:2,total:3},
      {id:"removed-student",studentId:"former",assignmentId:"a1",
        submittedAt:"2026-11-13T10:00:00Z",correct:0,total:3},
      {id:"deleted-activity",studentId:"s1",assignmentId:"old",
        submittedAt:"2026-11-13T10:00:00Z",correct:0,total:3},
      {id:"bad-score",studentId:"s1",assignmentId:"a1",
        submittedAt:"2026-11-13T11:00:00Z",correct:1.5,total:3},
      {id:"bad-date",studentId:"s1",assignmentId:"a1",
        submittedAt:"invalid",correct:3,total:3},
    ],
  };
  const rows=buildGradebook(caseRoom);
  assert.equal(rows.length,1);
  assert.equal(rows[0].submissionId,"valid");
  assert.equal(rows[0].accuracy,67);
  assert.ok(!gradebookCsv(rows).includes("former"));
  assert.ok(!gradebookCsv(rows).includes("old"));
});


test("a personal extension affects one gradebook row and never shortens a class deadline", () => {
  const activity = { ...room.assignments[0], extensions: {
    s1:"2026-10-30T12:00:00.000Z",s2:"2026-10-20T12:00:00.000Z",
  }};
  const rows = buildGradebook({ ...room, assignments: [activity], submissions: [] },
    {},new Date("2026-10-28T12:00:00Z"));
  assert.equal(rows.find(row => row.studentId==="s1")?.status,"pending");
  assert.equal(rows.find(row => row.studentId==="s1")?.dueAt,activity.extensions.s1);
  assert.equal(rows.find(row => row.studentId==="s2")?.status,"overdue");
  assert.equal(rows.find(row => row.studentId==="s2")?.dueAt,activity.dueAt);
  assert.ok(!JSON.stringify(rows).includes("extensions"));
});
