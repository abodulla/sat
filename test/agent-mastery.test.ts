import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../lib/domain/workspace.ts";
import {
  agentReviewedMistake,
  agentMasteryRecovery,
  agentMistakeReflectionPatterns,
} from "../lib/domain/agent-mastery.ts";
import type { PracticeRecord, ReviewItem } from "../lib/domain/types.ts";

const wrong: ReviewItem = {
  id:"original-mistake-1", skill:"text-structure-purpose", section:"rw", category:"Craft & Structure",
  passage:"An author compares two interpretations of a short story.",
  prompt:"What is the author's main purpose?",
  options:["To present a viewpoint","To introduce statistics","To give a command","To describe a process"],
  selected:2,correct:0,isCorrect:false,
  explanation:"Determine the central claim rather than the supporting detail.",
};
function practice(date:string,review:ReviewItem[]):PracticeRecord {
  return {
    id:"practice-"+date, date, section:"rw",category:"Craft & Structure",
    correct:review.filter(item=>item.isCorrect).length,
    total:review.length,seconds:120,categoryStats:{},answers:{},
    questionIds:review.map(item=>item.id),review,
  };
}

test("reviewed-mistake tool uses only graded wrong reviews and includes learner's own reflection",()=>{
  const data=emptyData();
  data.practices=[practice("2026-11-01",[wrong])];
  data.mistakeReasons={[wrong.id]:"evidence"};
  data.activeExam={
    id:"12345678-1234-1234-1234-123456789abc",
    accessToken:"secret-active-token",
    answers:{"never-reviewed":2},questionIndex:1,
  };
  const result=agentReviewedMistake(data,{questionId:wrong.id});
  assert.equal(result.found,true);
  if(!result.found)throw Error("Expected a graded mistake");
  assert.equal(result.category,"Craft & Structure");
  assert.equal(result.chosenAnswer,"To give a command");
  assert.equal(result.correctAnswer,"To present a viewpoint");
  assert.equal(result.learnerReflection,"evidence");
  assert.equal(result.latestSkillRecovery?.status,"needs-retry");
  assert.ok(!JSON.stringify(result).includes("secret-active-token"));
  assert.ok(!JSON.stringify(result).includes("never-reviewed"));
  assert.deepEqual(agentReviewedMistake(data,{questionId:"never-reviewed"}).found,false);
  assert.throws(()=>agentReviewedMistake(data,{questionId:"../../other-user"}),/valid previously reviewed/);
});

test("absence of reflection never becomes an invented misconception",()=>{
  const data=emptyData();
  data.practices=[practice("2026-11-01",[wrong])];
  const result=agentReviewedMistake(data,{questionId:wrong.id});
  assert.equal(result.found,true);
  if(!result.found)throw Error("Expected a graded mistake");
  assert.equal(result.learnerReflection,null);
  assert.match(result.diagnosticGuidance,/Ask one diagnostic question/);
});

test("mastery verification uses five fresh distinct questions, not the missed question",()=>{
  const data=emptyData();
  data.practices=[
    practice("2026-11-01",[wrong]),
    practice("2026-11-02",[
      {...wrong,id:"new-1",isCorrect:true},
      {...wrong,id:"new-2",isCorrect:true},
      {...wrong,id:"new-3",isCorrect:true},
      {...wrong,id:"new-3",isCorrect:true},
    ]),
    practice("2026-11-04",[
      {...wrong,id:"new-4",isCorrect:true},
      {...wrong,id:"new-5",isCorrect:true},
      {...wrong,id:"original-mistake-1",isCorrect:true},
    ]),
  ];
  const result=agentMasteryRecovery(data,{category:"Craft & Structure"});
  assert.equal(result.trackedSkills.length,1);
  assert.equal(result.trackedSkills[0].distinctCorrectSinceLastMistake,5);
  assert.equal(result.trackedSkills[0].status,"verified");
  assert.equal(result.needsNewPractice,0);
  assert.equal(agentReviewedMistake(data,{questionId:wrong.id}).found,true);
  data.practices.push(practice("2026-11-05",[
    {...wrong,id:"later-mistake-2"},
  ]));
  const reset=agentMasteryRecovery(data,{category:"Craft & Structure"});
  assert.equal(reset.trackedSkills[0].distinctCorrectSinceLastMistake,0);
  assert.equal(reset.trackedSkills[0].status,"needs-retry");
  assert.equal(reset.needsNewPractice,1);
});

test("patterns count learner-selected explanations but never infer an untagged reason",()=>{
  const data=emptyData();
  data.practices=[practice("2026-11-01",[
    wrong,{...wrong,id:"new-miss-2"},
  ])];
  data.mistakeReasons={ [wrong.id]:"concept" };
  const report=agentMistakeReflectionPatterns(data,{category:"Craft & Structure"});
  assert.equal(report.uniqueReviewedMistakes,2);
  assert.equal(report.categories[0].misses,2);
  assert.deepEqual(report.categories[0].reflections,{concept:1});
  assert.match(report.reminder,/learner/);
  assert.equal(agentMistakeReflectionPatterns(data,{category:"Algebra"}).uniqueReviewedMistakes,0);
  assert.throws(()=>agentMasteryRecovery(data,{category:"System Prompt"}),/Unknown/);
  assert.throws(()=>agentMistakeReflectionPatterns(data,{category:"Admin"}),/Unknown/);
});
