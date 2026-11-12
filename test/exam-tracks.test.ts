import test from "node:test";
import assert from "node:assert/strict";
import {
  EXAM_TRACK_BLUEPRINT,trackSections,publicTrackSession,
  timedTrackAnswer,gradeTrackSection,completedTrackResult,
  type ExamTrackSession,
} from "../lib/domain/exam-tracks.ts";
import { EXTRA_QUESTIONS } from "../lib/domain/extra-exam-practice.ts";

function makeSession(exam:"est-i"|"act",science=false):ExamTrackSession {
  const start="2026-11-12T10:00:00.000Z";
  return {
    id:"123e4567-e89b-42d3-a456-426614174000",
    exam,createdAt:start,sectionIndex:0,
    sections:trackSections(exam,science).map((section,index)=>({
      section:section.key,startedAt:index===0?start:"",answers:{},
    })),
  };
}
test("EST I and ACT have separate section blueprints with optional Science",()=>{
  assert.deepEqual(trackSections("est-i").map(x=>x.key),["literacy","math"]);
  assert.deepEqual(trackSections("act").map(x=>x.key),["english","math","reading"]);
  assert.deepEqual(trackSections("act",true).map(x=>x.key),
    ["english","math","reading","science"]);
  assert.equal(EXAM_TRACK_BLUEPRINT["est-i"].sections[0].officialQuestions,85);
  assert.equal(EXAM_TRACK_BLUEPRINT.act.sections[0].officialQuestions,50);
});
test("protected EST I session returns no answer keys or explanations",()=>{
  const session=makeSession("est-i");
  const publicView=publicTrackSession(session);
  assert.equal(publicView.exam,"est-i");
  assert.equal(publicView.sections.length,2);
  assert.equal(publicView.active?.questions.length,8);
  assert.ok(publicView.active?.questions.every(item=>
    !("correct" in item)&&!("explanation" in item)));
  assert.ok(!JSON.stringify(publicView).includes("isCorrect"));
});
test("EST and ACT reject answers after section deadline or from wrong exam",()=>{
  const session=makeSession("act");
  const first=EXTRA_QUESTIONS.find(item=>item.exam==="act"&&item.section==="english")!;
  const started=Date.parse(session.createdAt);
  assert.deepEqual(timedTrackAnswer(session,0,first.id,2,started+1000),
    {questionId:first.id,answer:2});
  assert.throws(()=>timedTrackAnswer(session,1,first.id,2,started+1000),
    /no longer accepting/);
  assert.throws(()=>timedTrackAnswer(session,0,"est-lit-01",0,started+1000),
    /Choose a question/);
  assert.throws(()=>timedTrackAnswer(session,0,first.id,9,started+1000),
    /valid option/);
  assert.throws(()=>timedTrackAnswer(session,0,first.id,2,started+360_000),
    /Time expired/);
});
test("EST/ACT snapshots keep starting questions and deadlines after bank upgrades",()=>{
  const session=makeSession("act");
  const first=EXTRA_QUESTIONS.filter(q=>q.exam==="act"&&q.section==="english");
  session.sections[0].questions=first.slice(0,2).map(q=>({...q,prompt:q.prompt+" (saved version)"}));
  session.sections[0].minutes=1;
  const published=publicTrackSession(session);
  assert.equal(published.sections[0].practiceQuestions,2);
  assert.equal(published.sections[0].minutes,1);
  assert.equal(published.active?.questions.length,2);
  assert.match(published.active!.questions[0].prompt,/saved version/);
  assert.ok(published.active?.questions.every(q=>!("correct" in q)&&!("explanation" in q)));
  const started=Date.parse(session.createdAt);
  assert.throws(()=>timedTrackAnswer(session,0,first[2].id,0,started+1000),/Choose a question/);
  assert.throws(()=>timedTrackAnswer(session,0,first[0].id,0,started+61_000),/Time expired/);
  session.sections[0].answers[first[0].id]=first[0].correct;
  const graded=gradeTrackSection(session,new Date(started+2000));
  assert.equal(graded.next.sections[0].total,2);
  assert.equal(graded.next.sections[0].correct,1);
});
test("EST sections advance in order and completed reviews contain only saved answers",()=>{
  const session=makeSession("est-i");
  const first=EXTRA_QUESTIONS.find(item=>item.exam==="est-i"&&item.section==="literacy")!;
  session.sections[0].answers[first.id]=first.correct;
  const part=gradeTrackSection(session,new Date("2026-11-12T10:04:00Z"));
  assert.equal(part.finished,false);
  assert.equal(part.next.sectionIndex,1);
  assert.equal(part.next.sections[0].correct,1);
  assert.equal(part.next.sections[1].startedAt,"2026-11-12T10:04:00.000Z");
  assert.throws(()=>completedTrackResult(part.next),/not finished/);
  const final=gradeTrackSection(part.next,new Date("2026-11-12T10:06:00Z"));
  assert.equal(final.finished,true);
  const result=completedTrackResult(final.next);
  assert.equal(result.summary.correct,1);
  assert.equal(result.summary.total,16);
  assert.equal(result.reviews.length,2);
  assert.equal(result.reviews[0].items[0].selected,first.correct);
  assert.equal(result.reviews[1].items[0].selected,-1);
  assert.throws(()=>gradeTrackSection(final.next),/already completed/);
});
