import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../lib/domain/workspace.ts";
import { reconcileVerifiedExam } from "../lib/domain/exam-workspace-recovery.ts";
import type { MockExamView } from "../lib/domain/exam-types.ts";

function examView(answers:Record<string,number|string>,moduleIndex=0):MockExamView {
  return {
    id:"exam-a",startedAt:"2026-11-22T10:00:00Z",
    serverNow:"2026-11-22T10:05:00Z",
    moduleIndex,totalModules:4,completedModules:[],
    module:{
      title:"Reading",section:"rw",deadline:"2026-11-22T10:35:00Z",
      durationSeconds:2100,questions:[],answers,
    },result:null,
  };
}
test("cloud restore reconciles stale workspace answers against exam server",()=>{
  const data=emptyData();
  data.activeExam={id:"exam-a",accessToken:"token",answers:{"q1":1},questionIndex:2,moduleIndex:0,flaggedQuestionIds:["q1"]};
  const original=data;
  const restored=reconcileVerifiedExam(data,undefined,examView({"q1":0,"q2":3}));
  assert.notEqual(restored,original);
  assert.deepEqual(restored.activeExam?.answers,{"q1":0,"q2":3});
  assert.equal(restored.activeExam?.questionIndex,2);
  assert.deepEqual(restored.activeExam?.flaggedQuestionIds,["q1"]);
  assert.deepEqual(original.activeExam?.answers,{"q1":1},"original snapshot remains unmodified");
});
test("verified exam can restore the pointer missing from a cloud snapshot",()=>{
  const data=emptyData();
  const inBrowser={id:"exam-a",accessToken:"token",answers:{"q1":3},questionIndex:4,moduleIndex:0};
  const restored=reconcileVerifiedExam(data,inBrowser,examView({"q1":2}));
  assert.equal(restored.activeExam?.id,"exam-a");
  assert.deepEqual(restored.activeExam?.answers,{"q1":2});
});
test("server module change drops stale answer map and flags without ending exam",()=>{
  const data=emptyData();
  data.activeExam={id:"exam-a",accessToken:"token",answers:{"q1":0},questionIndex:12,moduleIndex:0,flaggedQuestionIds:["q1"]};
  const restored=reconcileVerifiedExam(data,undefined,examView({"math":2},1));
  assert.equal(restored.activeExam?.moduleIndex,1);
  assert.deepEqual(restored.activeExam?.answers,{"math":2});
  assert.equal(restored.activeExam?.questionIndex,0);
  assert.deepEqual(restored.activeExam?.flaggedQuestionIds,[]);
});
test("never overwrite a newer independent attempt or a completed exam",()=>{
  const data=emptyData();
  data.activeExam={id:"exam-b",accessToken:"fresh",answers:{},questionIndex:0,moduleIndex:0};
  const old={id:"exam-a",accessToken:"old",answers:{},questionIndex:0,moduleIndex:0};
  assert.equal(reconcileVerifiedExam(data,old,examView({"q1":1})),data);
  const finished:MockExamView={...examView({}),result:{id:"exam-b",format:"sat-practice",startedAt:"",completedAt:"",correct:0,total:0,seconds:0,modules:[]}};
  assert.equal(reconcileVerifiedExam(data,undefined,finished),data);
});
