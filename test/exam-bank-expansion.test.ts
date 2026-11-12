import test from "node:test";
import assert from "node:assert/strict";
import {
  EXTRA_QUESTIONS,EXTRA_SECTIONS,publicExtraQuestions,gradeExtraPractice,
} from "../lib/domain/extra-exam-practice.ts";
import { EXTRA_QUESTIONS_V2 } from "../lib/domain/extra-exam-bank-2026.ts";
import { trackSections,publicTrackSession,type ExamTrackSession } from "../lib/domain/exam-tracks.ts";
import {lessonForQuestion} from "../lib/domain/exam-lessons.ts";

test("six exam sections now each contain eight distinct original formative questions",()=>{
  assert.equal(EXTRA_QUESTIONS_V2.length,24);
  assert.equal(EXTRA_QUESTIONS.length,48);
  assert.equal(new Set(EXTRA_QUESTIONS.map(item=>item.id)).size,48);
  // Generic stems may repeat, but the passage-plus-stem pair must be distinct.
  assert.equal(new Set(EXTRA_QUESTIONS.map(item=>item.passage+" :: "+item.prompt)).size,48);
  for(const exam of ["est-i","act"] as const){
    for(const section of EXTRA_SECTIONS[exam]){
      const bank=EXTRA_QUESTIONS.filter(q=>q.exam===exam&&q.section===section);
      assert.equal(bank.length,8,exam+" "+section+" bank count");
      assert.equal(bank.filter(q=>q.id.endsWith("-05")||
        q.id.endsWith("-06")||q.id.endsWith("-07")||q.id.endsWith("-08")).length,4);
      const publicQuestions=publicExtraQuestions(exam,section);
      assert.equal(publicQuestions.length,bank.length);
      for(const item of publicQuestions){
        assert.ok(!("correct" in item));
        assert.ok(!("explanation" in item));
      }
      assert.equal(gradeExtraPractice(exam,section,{}).total,8);
      const fullScore=gradeExtraPractice(exam,section,
        Object.fromEntries(bank.map(q=>[q.id,q.correct])));
      assert.equal(fullScore.correct,8);
      assert.equal(fullScore.review.length,8);
    }
  }
});
test("new original items have one valid key, skill lesson, passage and feedback",()=>{
  for(const q of EXTRA_QUESTIONS_V2){
    assert.ok(q.prompt.length>20);
    assert.ok(q.explanation.length>22);
    assert.equal(q.options.length,4);
    assert.equal(new Set(q.options).size,4,q.id+" duplicate options");
    assert.ok(Number.isInteger(q.correct)&&q.correct>=0&&q.correct<4);
    assert.ok(lessonForQuestion(q.exam,q.section,q.skill),q.id+" missing lesson");
  }
});
test("new EST and ACT sections use scaled timers and hide keys on active session",()=>{
  for(const exam of ["est-i","act"] as const){
    const sections=trackSections(exam,true);
    const session:ExamTrackSession={
      id:"123e4567-e89b-42d3-a456-426614174000",
      exam,createdAt:"2026-11-12T10:00:00Z",sectionIndex:0,
      sections:sections.map((item,index)=>({
        section:item.key,startedAt:index===0?"2026-11-12T10:00:00Z":"",
        answers:{},questions:EXTRA_QUESTIONS.filter(q=>q.exam===exam&&q.section===item.key),
        minutes:item.minutes,
      })),
    };
    const view=publicTrackSession(session);
    assert.equal(view.active?.questions.length,8);
    assert.equal(view.sections.every(x=>x.practiceQuestions===8),true);
    assert.equal(view.sections[0].minutes,exam==="est-i"?10:6);
    assert.ok(view.active?.questions.every(q=>!("correct" in q)&&!("explanation" in q)));
  }
});
