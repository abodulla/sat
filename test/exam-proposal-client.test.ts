import test from "node:test";
import assert from "node:assert/strict";
import {parsePublicExtraDrillProposal} from "../lib/domain/extra-exam-proposal-client.ts";
import {validateExtraDrillProposal} from "../lib/domain/extra-exam-practice.ts";

test("client-safe recommendation accepts authorized server proposal shape",()=>{
  for(const pair of [["est-i","literacy"],["est-i","math"],["act","science"],["act","reading"]] as const){
    const server=validateExtraDrillProposal({
      exam:pair[0],section:pair[1],available:8,rationale:"Original practice is available.",
    });
    assert.deepEqual(parsePublicExtraDrillProposal(server),server);
  }
});
test("client cannot select another exam or forge unusable proposal data",()=>{
  for(const candidate of [
    null,{},[],{exam:"sat",section:"math",available:8,rationale:"Valid"},
    {exam:"est-i",section:"science",available:8,rationale:"Valid"},
    {exam:"act",section:"literacy",available:8,rationale:"Valid"},
    {exam:"act",section:"science",available:0,rationale:"Valid"},
    {exam:"act",section:"science",available:1.5,rationale:"Valid"},
    {exam:"act",section:"science",available:8,rationale:""},
    {exam:"act",section:"science",available:8,rationale:"X".repeat(241)},
  ])assert.throws(()=>parsePublicExtraDrillProposal(candidate));
});
test("actual bank count remains enforced by server, not the browser",()=>{
  const purported={exam:"est-i",section:"math",available:12,
    rationale:"A suggested question set."};
  assert.deepEqual(parsePublicExtraDrillProposal(purported),purported);
  assert.throws(()=>validateExtraDrillProposal(purported),/availability/);
});
