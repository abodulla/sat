import test from "node:test";
import assert from "node:assert/strict";
import {
  EXTRA_QUESTIONS,EXTRA_SECTIONS,publicExtraQuestions,gradeExtraPractice,
  validateExtraExam,
} from "../lib/domain/extra-exam-practice.ts";

test("EST I and enhanced ACT offer distinct original mini-drill sections",()=>{
  assert.deepEqual(EXTRA_SECTIONS["est-i"],["literacy","math"]);
  assert.deepEqual(EXTRA_SECTIONS.act,["english","math","reading","science"]);
  const ids=EXTRA_QUESTIONS.map(q=>q.id);
  assert.equal(new Set(ids).size,ids.length);
  for(const exam of ["est-i","act"] as const){
    for(const section of EXTRA_SECTIONS[exam]){
      const items=publicExtraQuestions(exam,section);
      assert.ok(items.length>=4);
      for(const item of items){
        assert.ok(item.prompt.length>8);
        assert.equal(item.options.length,4);
        assert.ok(!("correct" in item));
        assert.ok(!("explanation" in item));
      }
    }
  }
});
test("server grades every original question and reveals feedback only after submission",()=>{
  const set=EXTRA_QUESTIONS.filter(q=>q.exam==="act"&&q.section==="science");
  const answers=Object.fromEntries(set.map(q=>[q.id,q.correct]));
  const graded=gradeExtraPractice("act","science",answers);
  assert.equal(graded.total,set.length);
  assert.equal(graded.correct,set.length);
  assert.ok(graded.review.every(item=>item.isCorrect && item.explanation));
  assert.equal(gradeExtraPractice("act","science",{}).correct,0);
  assert.equal(gradeExtraPractice("est-i","literacy",{}).total,4);
});
test("drill selection rejects invalid exams, sections and injected answer IDs",()=>{
  for(const pair of [["sat","math"],["est-i","science"],["act","literacy"],["act","admin"]])
    assert.throws(()=>validateExtraExam(pair[0],pair[1]));
  assert.deepEqual(validateExtraExam("est-i","literacy"),
    {exam:"est-i",section:"literacy"});
  assert.throws(()=>gradeExtraPractice("act","english",{"__proto__":4,"forged":1}));
  const first=EXTRA_QUESTIONS.find(q=>q.exam==="act"&&q.section==="english")!;
  assert.throws(()=>gradeExtraPractice("act","english",{[first.id]:7}));
  assert.throws(()=>gradeExtraPractice("act","english",{[first.id]:1.5}));
  assert.throws(()=>gradeExtraPractice("act","english",[]));
});
