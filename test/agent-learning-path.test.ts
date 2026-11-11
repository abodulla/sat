import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildAdaptiveLearningPath } from "../lib/domain/agent-learning-path.ts";
import { emptyData } from "../lib/domain/workspace.ts";
import type {
  Data, PracticeRecord, Question, ReviewItem,
} from "../lib/domain/types.ts";

const originals=JSON.parse(readFileSync(
  new URL("../lib/questions.json",import.meta.url),"utf8",
)) as Question[];
const topic=(category:string)=>originals.filter(q=>q.category===category);
const craft=topic("Craft & Structure"),algebra=topic("Algebra");
const questionReview=(q:Question,selected:number):ReviewItem=>({
  ...q,selected,isCorrect:selected!==q.correct,
  // deliberately incorrect client-side correctness to prove server regrades
});
function record(
  id:string,date:string,answers:{question:Question;selected:number}[],
):PracticeRecord {
  return {
    id,date,section:answers[0]?.question.section??"rw",
    category:answers[0]?.question.category??"Mixed",
    correct:0,total:answers.length,seconds:50,categoryStats:{},
    answers:{},questionIds:answers.map(a=>a.question.id),
    review:answers.map(a=>questionReview(a.question,a.selected)),
  };
}
function missed(q:Question) {
  return (q.correct+1)%q.options.length;
}

test("without practice the path clearly labels balanced starter topics, not fabricated weaknesses",()=>{
  const data=emptyData();
  data.tests=[{
    id:"score",date:"2026-11-09",rw:500,math:600,
    mistakes:{"Craft & Structure":6},source:"self report",
    notes:"Private note",
  }];
  const result=buildAdaptiveLearningPath(data,originals);
  assert.equal(result.needsBaseline,true);
  assert.deepEqual(result.steps.map(s=>s.category),
    ["Craft & Structure","Algebra"]);
  assert.ok(result.steps.every(s=>
    s.evidence.observedAccuracy===null && s.stage==="explore"));
  assert.ok(!JSON.stringify(result).includes("Private note"));
  assert.ok(!JSON.stringify(result).includes("score"));
});

test("original grading wins over editable isCorrect, and the earliest remedial priority is evidence-based",()=>{
  const data=emptyData();
  data.practices=[
    record("weak","2026-11-08T10:00:00Z",[
      {question:craft[0],selected:missed(craft[0])},
      {question:craft[1],selected:missed(craft[1])},
      {question:craft[2],selected:missed(craft[2])},
    ]),
    record("math","2026-11-09T11:00:00Z",[
      {question:algebra[0],selected:algebra[0].correct},
      {question:algebra[1],selected:missed(algebra[1])},
      {question:algebra[2],selected:algebra[2].correct},
    ]),
  ];
  const report=buildAdaptiveLearningPath(data,originals);
  assert.equal(report.needsBaseline,false);
  assert.deepEqual(report.steps.map(x=>x.category).slice(0,2),
    ["Craft & Structure","Algebra"]);
  assert.equal(report.steps[0].evidence.observedAccuracy,0);
  assert.equal(report.steps[1].evidence.observedAccuracy,67);
  assert.equal(report.steps[1].evidence.distinctCorrect,2);
  assert.equal(report.steps[0].stage,"review-mistake");
  assert.ok(!JSON.stringify(report).includes(craft[0].explanation));
  assert.ok(!JSON.stringify(report).includes(craft[0].prompt));
});

test("five distinct truly NEW correct answers after the latest mistake change route stage",()=>{
  assert.ok(algebra.length >= 9);
  const data=emptyData();
  data.practices=[
    record("miss","2026-11-09T11:00:00Z",[
      {question:algebra[0],selected:missed(algebra[0])},
    ]),
    record("new","2026-11-09T12:00:00Z",
      algebra.slice(1,6).map(q=>({question:q,selected:q.correct}))),
  ];
  const result=buildAdaptiveLearningPath(data,originals);
  assert.equal(result.steps[0].evidence.newCorrectSinceLastMiss,5);
  assert.equal(result.steps[0].stage,"check-recovery");
  assert.ok(result.steps[0].explanation.includes("five distinct fresh"));
  assert.equal(result.steps[0].practice?.freshOnly,true);
});

test("repeated correct answers cannot inflate recovery, and a later mistake resets it",()=>{
  const data=emptyData();
  data.practices=[
    record("miss","2026-11-09T11:00:00Z",[
      {question:algebra[0],selected:missed(algebra[0])},
    ]),
    record("repeated","2026-11-09T12:00:00Z",
      Array(8).fill({question:algebra[1],selected:algebra[1].correct})),
    record("two","2026-11-09T13:00:00Z",[
      {question:algebra[2],selected:algebra[2].correct},
    ]),
  ];
  let step=buildAdaptiveLearningPath(data,originals).steps[0];
  assert.equal(step.evidence.newCorrectSinceLastMiss,2);
  data.practices.push(record("mistake-again","2026-11-09T14:00:00Z",[
    {question:algebra[1],selected:missed(algebra[1])},
  ]));
  step=buildAdaptiveLearningPath(data,originals).steps[0];
  assert.equal(step.evidence.newCorrectSinceLastMiss,0);
  assert.equal(step.evidence.lastMissDate,"2026-11-09T14:00:00Z");
  assert.equal(step.stage,"review-mistake");
  assert.equal(step.evidence.distinctAttempted,3);
});

test("coaching results and active hidden answers do not become study evidence",()=>{
  const data:Data=emptyData();
  data.activeExam={id:"hidden",answers:{"secret-answer":2},
    accessToken:"private-token",questionIndex:0};
  const snapshot=JSON.stringify(data);
  const path=buildAdaptiveLearningPath(data,originals);
  assert.equal(path.needsBaseline,true);
  assert.ok(!JSON.stringify(path).includes("private-token"));
  assert.ok(!JSON.stringify(path).includes("secret-answer"));
  assert.equal(JSON.stringify(data),snapshot);
});

test("route never authorizes unavailable fresh practice and does not repeat after exhaustion",()=>{
  const data=emptyData();
  const q=craft.slice(0,5);
  data.practices=[record("full","2026-11-09T10:00:00Z",
    q.map(question=>({question,selected:missed(question)})))];
  const path=buildAdaptiveLearningPath(data,q);
  assert.equal(path.steps[0].freshAvailable,0);
  assert.equal(path.steps[0].practice,null);
  assert.ok(path.steps[0].action.includes("Fewer than five"));
});

test("paths have deterministic length limits and no arbitrary skill inference",()=>{
  const data=emptyData();
  assert.equal(buildAdaptiveLearningPath(data,originals,1).steps.length,1);
  assert.throws(()=>buildAdaptiveLearningPath(data,originals,0));
  assert.throws(()=>buildAdaptiveLearningPath(data,originals,9));
});

test("one-topic practice retains its evidenced priority and adds balanced untested baselines",()=>{
  const data=emptyData();
  data.practices=[record("only-craft","2026-11-09T15:00:00Z",[
    {question:craft[0],selected:missed(craft[0])},
  ])];
  const path=buildAdaptiveLearningPath(data,originals);
  assert.equal(path.needsBaseline,false);
  assert.equal(path.steps[0].category,"Craft & Structure");
  assert.equal(path.steps[0].stage,"review-mistake");
  assert.equal(path.steps.length,4);
  assert.equal(path.steps[1].section,"math");
  assert.ok(path.steps.slice(1).every(step=>
    step.stage==="explore" && step.evidence.observedAccuracy===null &&
    step.explanation.includes("not an identified weakness")));
  assert.equal(new Set(path.steps.map(step=>step.category)).size,4);
});

test("baseline extensions never invent bank categories or override recorded priorities",()=>{
  const data=emptyData();
  data.practices=[record("limited","2026-11-09T15:00:00Z",[
    {question:craft[0],selected:missed(craft[0])},
  ])];
  const path=buildAdaptiveLearningPath(data,[craft[0]],4);
  assert.deepEqual(path.steps.map(step=>step.category),["Craft & Structure"]);
  assert.equal(buildAdaptiveLearningPath(data,originals,1).steps.length,1);
});

test("unstarted learners only receive baseline categories present in the original bank",()=>{
  const advanced=topic("Advanced Math");
  assert.ok(advanced.length>0);
  const path=buildAdaptiveLearningPath(emptyData(),[craft[0],advanced[0]]);
  assert.deepEqual(path.steps.map(step=>step.category),
    ["Craft & Structure","Advanced Math"]);
  assert.ok(path.steps.every(step=>step.stage==="explore" && step.practice===null));
});

test("empty and duplicate-only banks never manufacture fresh practice",()=>{
  const empty=buildAdaptiveLearningPath(emptyData(),[]);
  assert.equal(empty.needsBaseline,true);
  assert.deepEqual(empty.steps,[]);
  assert.match(empty.explanation,/No original Practice Lab questions/);
  const duplicates=buildAdaptiveLearningPath(emptyData(),
    [craft[0],craft[0],craft[0],craft[0],craft[0]]);
  assert.deepEqual(duplicates.steps.map(step=>step.category),
    ["Craft & Structure"]);
  assert.equal(duplicates.steps[0].freshAvailable,1);
  assert.equal(duplicates.steps[0].practice,null);
});
