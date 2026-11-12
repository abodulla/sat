import test from "node:test";
import assert from "node:assert/strict";
import {
  EXTRA_QUESTIONS,EXTRA_SECTIONS,publicExtraQuestions,gradeExtraPractice,
  validateExtraExam,recommendExtraExamDrill,validateExtraDrillProposal,
} from "../lib/domain/extra-exam-practice.ts";

test("EST I and enhanced ACT offer distinct original mini-drill sections",()=>{
  assert.deepEqual(EXTRA_SECTIONS["est-i"],["literacy","math"]);
  assert.deepEqual(EXTRA_SECTIONS.act,["english","math","reading","science"]);
  const ids=EXTRA_QUESTIONS.map(q=>q.id);
  assert.equal(new Set(ids).size,ids.length);
  for(const exam of ["est-i","act"] as const){
    for(const section of EXTRA_SECTIONS[exam]){
      const items=publicExtraQuestions(exam,section);
      assert.equal(items.length,8);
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
  assert.equal(gradeExtraPractice("est-i","literacy",{}).total,8);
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


test("AI mini-drill recommendation uses real section history without inventing weaknesses",()=>{
  const baseline=recommendExtraExamDrill([],"est-i");
  assert.deepEqual(
    {exam:baseline.exam,section:baseline.section,available:baseline.available},
    {exam:"est-i",section:"literacy",available:8},
  );
  assert.match(baseline.rationale,/no saved attempts/i);
  const records=[
    {id:"1",exam:"est-i" as const,section:"literacy" as const,date:"2026-11-11",
      correct:2,total:4,seconds:80},
  ];
  const next=recommendExtraExamDrill(records,"est-i");
  assert.equal(next.section,"math");
  const forced=recommendExtraExamDrill(records,"est-i","literacy");
  assert.equal(forced.section,"literacy");
  assert.match(forced.rationale,/saved results/i);
  assert.deepEqual(validateExtraDrillProposal(next),next);
});
test("agent mini-drill proposals cannot be redirected to other exams or forged banks",()=>{
  assert.throws(()=>recommendExtraExamDrill([],"sat"));
  assert.throws(()=>recommendExtraExamDrill([],"act","literacy"));
  const value=recommendExtraExamDrill([],"act","science");
  assert.throws(()=>validateExtraDrillProposal({...value,available:400}));
  assert.throws(()=>validateExtraDrillProposal({...value,exam:"est-i"}));
  assert.throws(()=>validateExtraDrillProposal({...value,rationale:""}));
  assert.throws(()=>validateExtraDrillProposal(null));
});
