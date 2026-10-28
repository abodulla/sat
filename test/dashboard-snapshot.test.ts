import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../lib/domain/workspace.ts";
import { buildDashboardSnapshot, trailingStudyDates } from "../lib/domain/dashboard-snapshot.ts";
import { CONCEPT_LESSONS, updateConceptProgress } from "../lib/domain/concepts.ts";
import { createVocabularyCard, reviewVocabularyCard } from "../lib/domain/vocabulary.ts";

const day="2026-10-28";

test("dashboard shows honest empty state without inventing activity",()=>{
  const info=buildDashboardSnapshot(emptyData(),day);
  assert.equal(info.goalMinutes,30);
  assert.equal(info.todayMinutes,0);
  assert.equal(info.weekMinutes,0);
  assert.equal(info.activeDays,0);
  assert.equal(info.dueWords,0);
  assert.equal(info.completedLessons,0);
  assert.equal(info.nextTask,null);
  assert.equal(info.hasActiveExam,false);
  assert.equal(info.week.length,7);
  assert.ok(info.week.every(item=>item.minutes===0&&!item.goalMet));
});

test("dashboard's rolling week crosses month and year boundaries",()=>{
  assert.deepEqual(trailingStudyDates("2027-01-02"),
  ["2026-12-27","2026-12-28","2026-12-29","2026-12-30","2026-12-31","2027-01-01","2027-01-02"]);
  assert.deepEqual(trailingStudyDates("2024-03-02").slice(0,3),
    ["2024-02-25","2024-02-26","2024-02-27"]);
  assert.throws(()=>trailingStudyDates("2026-02-30"),/Invalid/);
});

test("dashboard counts actual practice and ignores scheduled estimates",()=>{
  const data=emptyData();
  data.studyGoalMinutes=20;
  data.practices=[{
    id:"p-1",date:"2026-10-28T12:00:00Z",section:"rw",category:"Craft & Structure",
    correct:5,total:8,seconds:1300,categoryStats:{},answers:{},questionIds:[]
  },{
    id:"p-2",date:"2026-10-27T12:00:00Z",section:"math",category:"Algebra",
    correct:3,total:3,seconds:600,categoryStats:{},answers:{},questionIds:[]
  },{
    id:"old",date:"2026-10-10T12:00:00Z",section:"rw",category:"Algebra",
    correct:2,total:3,seconds:1200,categoryStats:{},answers:{},questionIds:[]
  }];
  data.tasks=[{
    id:"task",title:"Review Algebra",category:"Algebra",done:false,
    createdAt:"2026-10-27T12:00:00Z",scheduledFor:day,estimatedMinutes:240
  }];
  const info=buildDashboardSnapshot(data,day);
  assert.equal(info.todayMinutes,21);
  assert.equal(info.weekMinutes,31);
  assert.equal(info.activeDays,2);
  assert.equal(info.week.filter(item=>item.goalMet).length,1);
  assert.equal(info.taskDueCount,1);
  assert.equal(info.nextTask?.title,"Review Algebra");
});

test("dashboard respects due vocabulary, verified lesson checks and overdue task order",()=>{
  const data=emptyData();
  data.vocabulary=[
    createVocabularyCard("adapt","To adjust","", "v-1",day),
    reviewVocabularyCard(createVocabularyCard("prevail","To win","", "v-2",day),"easy",day)
  ];
  data.conceptProgress=updateConceptProgress([],CONCEPT_LESSONS[0].id,2,"2026-10-28T08:00:00Z");
  data.tasks=[
    {id:"tomorrow",title:"Later",category:"Algebra",done:false,createdAt:day,scheduledFor:"2026-10-29"},
    {id:"overdue",title:"Overdue",category:"Algebra",done:false,createdAt:"2026-10-20",scheduledFor:"2026-10-25"},
    {id:"done",title:"Finished",category:"Algebra",done:true,createdAt:day,scheduledFor:"2026-10-24"},
    {id:"today",title:"Today",category:"General",done:false,createdAt:day,scheduledFor:day}
  ];
  const info=buildDashboardSnapshot(data,day);
  assert.equal(info.dueWords,1);
  assert.equal(info.completedLessons,1);
  assert.equal(info.lessonCount,CONCEPT_LESSONS.length);
  assert.equal(info.taskDueCount,2);
  assert.equal(info.nextTask?.id,"overdue");
});
