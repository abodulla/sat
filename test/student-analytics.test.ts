import test from "node:test";
import assert from "node:assert/strict";
import { studentAnalytics, percent } from "../lib/domain/student-analytics.ts";
import { emptyData } from "../lib/domain/workspace.ts";
import type { PracticeRecord, ReviewItem } from "../lib/domain/types.ts";
import type { MockExamResult } from "../lib/domain/exam-types.ts";

const now=new Date("2026-12-09T18:00:00Z");
const review=(id:string,isCorrect:boolean):ReviewItem=>({id,section:"math",category:"Algebra",passage:"",prompt:"Question",options:["A","B"],selected:isCorrect?0:1,correct:0,isCorrect,explanation:"Explanation"});
const practice=(id="p1",date="2026-12-08T12:00:00Z"):PracticeRecord=>({id,date,section:"rw",category:"Craft & Structure",correct:3,total:4,seconds:60,categoryStats:{"Craft & Structure":{correct:3,total:4}},answers:{},questionIds:[]});
const exam=(id="e1"):MockExamResult=>({id,startedAt:"2026-12-08T13:00:00Z",completedAt:"2026-12-08T14:00:00Z",correct:1,total:2,seconds:90,modules:[{index:0,title:"Math",section:"math",correct:1,total:2,seconds:90,timedOut:false,review:[review("a",true),review("b",false)]}]});

test("analytics combines completed exams and practice, deduplicates imports and uses actual aggregate counts",()=>{
  const data={...emptyData(),practices:[practice(),practice("e1")],mockExams:[exam(),exam()]};
  const result=studentAnalytics(data,"all","all",now);
  assert.deepEqual(result.overall,{correct:4,total:6});
  assert.deepEqual(result.subjects,{rw:{correct:3,total:4},math:{correct:1,total:2}});
  assert.equal(result.sessions.length,2);
  assert.equal(result.seconds,150);
  assert.equal(percent(result.overall),67);
  assert.equal(result.priority[0].category,"Algebra");
  assert.equal(studentAnalytics(data,"all","sat-exam",now).overall.total,2);
  assert.equal(studentAnalytics(data,"all","practice",now).overall.total,4);
});

test("range filters use UTC calendar days and exclude incomplete/future sessions",()=>{
  const data={...emptyData(),practices:[practice("old","2026-11-01"),practice("recent","2026-12-03"),practice("future","2026-12-10"),practice("invalid","not-a-date")]};
  assert.equal(studentAnalytics(data,"7","all",now).sessions.length,1);
  assert.equal(studentAnalytics(data,"30","all",now).sessions.length,1);
  assert.equal(studentAnalytics(data,"all","all",now).sessions.length,2);
  assert.equal(percent(studentAnalytics(emptyData(),"all","all",now).overall),null);
});

test("legacy mixed aggregates remain in the overall total without invented subject evidence",()=>{
  const data={...emptyData(),practices:[{...practice(),section:"all" as const,category:"Mixed",categoryStats:{}}]};
  const result=studentAnalytics(data,"all","all",now);
  assert.equal(result.overall.total,4);
  assert.equal(result.unclassified,4);
  assert.equal(result.subjects.rw.total,0);
  assert.equal(result.subjects.math.total,0);
});

test("legacy imported practice represents a matching exam without review snapshots once",()=>{
  const legacy=exam("legacy");legacy.modules[0].review=[];
  const data={...emptyData(),practices:[practice("legacy")],mockExams:[legacy]};
  assert.equal(studentAnalytics(data,"all","all",now).sessions.length,1);
  assert.equal(studentAnalytics(data,"all","all",now).overall.total,4);
});
