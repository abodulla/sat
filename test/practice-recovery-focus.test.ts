import test from "node:test";
import assert from "node:assert/strict";
import {nextMissedPracticeFocus} from "../lib/domain/practice-recovery-focus.ts";
test("recovery uses observed wrong answers and highest missed count",()=>{
  const result=nextMissedPracticeFocus([
    {section:"rw",category:"Craft & Structure",isCorrect:false},
    {section:"rw",category:"Craft & Structure",isCorrect:false},
    {section:"math",category:"Algebra",isCorrect:false},
    {section:"rw",category:"Craft & Structure",isCorrect:true},
    {section:"math",category:"Algebra",isCorrect:true},
  ]);
  assert.deepEqual(result,{section:"rw",category:"Craft & Structure",missed:2,attempted:3});
});
test("recovery is absent when every reviewed answer is correct",()=>{
  assert.equal(nextMissedPracticeFocus([]),null);
  assert.equal(nextMissedPracticeFocus([
    {section:"math",category:"Algebra",isCorrect:true},
  ]),null);
});
test("ties prioritize a higher observed error rate, not imaginary scores",()=>{
  const result=nextMissedPracticeFocus([
    {section:"math",category:"Algebra",isCorrect:false},
    {section:"math",category:"Algebra",isCorrect:true},
    {section:"rw",category:"Information & Ideas",isCorrect:false},
  ]);
  assert.equal(result?.category,"Information & Ideas");
});
