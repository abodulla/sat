import test from "node:test";
import assert from "node:assert/strict";
import { mathInputQuestions, gradeMathResponses, parseMathResponse } from "../lib/domain/math-response.ts";

test("numeric parser accepts integers, decimals, negative values and fractions", () => {
  assert.equal(parseMathResponse("9"), 9);
  assert.equal(parseMathResponse("-5"), -5);
  assert.equal(parseMathResponse(".25"), 0.25);
  assert.equal(parseMathResponse("1/4"), 0.25);
  assert.equal(parseMathResponse("  3 / 12  "), 0.25);
  for(const input of ["", "1/0", "2+3", "1/0.5", "Infinity","0x10","123abc", "1e3", "1000001"]) assert.equal(parseMathResponse(input),null);
  assert.equal(parseMathResponse(null),null);
});

test("math input bank uses distinct IDs and all four SAT math domains", () => {
  assert.equal(mathInputQuestions.length,12);
  assert.equal(new Set(mathInputQuestions.map(q=>q.id)).size,12);
  assert.equal(new Set(mathInputQuestions.map(q=>q.category)).size,4);
});

test("numeric response grading rejects duplicate unknown and missing IDs", () => {
  const responses = mathInputQuestions.map(q=>({id:q.id,answer:String(q.answer)}));
  const full=gradeMathResponses(responses);
  assert.equal(full.correct,12);
  assert.equal(full.total,12);
  assert.deepEqual(Object.keys(full.review[0]).includes("explanation"),true);
  assert.equal(gradeMathResponses(responses.map((r,i)=>i===0?{...r,answer:""}:r)).correct,11);
  const fraction=responses.map(r=>r.id==="grid-10"?{...r,answer:"1/4"}:r);
  assert.equal(gradeMathResponses(fraction).correct,12);
  assert.throws(()=>gradeMathResponses(responses.slice(1)),/one answer/i);
  assert.throws(()=>gradeMathResponses([{...responses[0] },...responses.slice(0,11)]),/duplicate/i);
  assert.throws(()=>gradeMathResponses([{id:"fake",answer:"1"},...responses.slice(1)]),/unknown/i);
});
