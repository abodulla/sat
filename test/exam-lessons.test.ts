import test from "node:test";
import assert from "node:assert/strict";
import {
  EXAM_LESSONS,lessonsForExam,lessonById,lessonForQuestion,
} from "../lib/domain/exam-lessons.ts";
import { EXTRA_QUESTIONS,EXTRA_SECTIONS } from "../lib/domain/extra-exam-practice.ts";
import { initialExamStudy,updateExamStudy } from "../lib/domain/exam-study.ts";

test("every original EST and ACT question skill has a unique teaching lesson",()=>{
  assert.equal(EXAM_LESSONS.length,24);
  assert.equal(new Set(EXAM_LESSONS.map(x=>x.id)).size,EXAM_LESSONS.length);
  assert.equal(EXTRA_QUESTIONS.filter(question=>
    !lessonForQuestion(question.exam,question.section,question.skill)).length,0);
  for(const question of EXTRA_QUESTIONS){
    const item=lessonForQuestion(question.exam,question.section,question.skill);
    assert.ok(item,question.id+" needs lesson coverage");
    assert.equal(item?.exam,question.exam);
    assert.equal(item?.section,question.section);
  }
});
test("original mini-lessons contain a rule, example, two steps and an answerable check",()=>{
  for(const lesson of EXAM_LESSONS){
    assert.ok(EXTRA_SECTIONS[lesson.exam].includes(lesson.section));
    assert.ok(lesson.title.length>4);
    assert.ok(lesson.principle.length>15);
    assert.ok(lesson.workedExample.length>15);
    assert.equal(lesson.steps.length,2);
    assert.ok(lesson.steps.every(x=>x.length>10));
    assert.equal(lesson.check.choices.length,2);
    assert.ok(lesson.check.correct===0||lesson.check.correct===1);
    assert.notEqual(lesson.check.choices[0],lesson.check.choices[1]);
    assert.ok(lesson.check.feedback.length>12);
  }
  assert.equal(lessonsForExam("est-i").length,8);
  assert.equal(lessonsForExam("act").length,16);
  assert.equal(lessonsForExam("est-i","math").length,4);
  assert.equal(lessonsForExam("act","science").length,4);
  assert.equal(lessonById("est-i","act-eng-punctuation"),null);
  assert.equal(lessonById("act","est-math-linear"),null);
  assert.equal(lessonById("act",{}),null);
  assert.equal(lessonForQuestion("est-i","literacy","Subject-verb agreement"),null);
});
test("saved lesson completion is exam-isolated, validated, reversible and legacy-compatible",()=>{
  const existing={...initialExamStudy("est-i"),lessons:undefined};
  const complete=updateExamStudy(existing,"est-i","lesson-complete",
    {lessonId:"est-lit-transitions"},"2026-11-12T11:00:00.000Z");
  assert.equal(complete.lessons?.["est-lit-transitions"],"2026-11-12T11:00:00.000Z");
  assert.equal(existing.lessons,undefined);
  assert.equal(complete.completed.literacy,undefined,"lesson review must not auto-certify entire section");
  const second=updateExamStudy(complete,"est-i","lesson-complete",
    {lessonId:"est-lit-main"},"2026-11-12T12:00:00.000Z");
  assert.equal(Object.keys(second.lessons??{}).length,2);
  const reset=updateExamStudy(second,"est-i","lesson-reset",
    {lessonId:"est-lit-transitions"},"2026-11-12T13:00:00.000Z");
  assert.deepEqual(Object.keys(reset.lessons??{}),["est-lit-main"]);
  for(const action of ["lesson-complete","lesson-reset"]){
    assert.throws(()=>updateExamStudy(existing,"est-i",action,
      {lessonId:"act-eng-punctuation"},"2026-11-12T00:00:00Z"),/this exam/);
    assert.throws(()=>updateExamStudy(existing,"est-i",action,
      {lessonId:"__proto__"},"2026-11-12T00:00:00Z"),/this exam/);
  }
  assert.throws(()=>updateExamStudy(existing,"act","lesson-complete",
    {lessonId:"act-eng-transitions"},"2026-11-12T00:00:00Z"),/another exam/);
  const act=updateExamStudy(initialExamStudy("act"),"act","lesson-complete",
    {lessonId:"act-math-mean"},"2026-11-12T00:00:00Z");
  assert.equal(act.lessons?.["act-math-mean"],"2026-11-12T00:00:00Z");
  assert.equal(act.lessons?.["est-lit-main"],undefined);
});
