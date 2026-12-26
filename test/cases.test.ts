import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { visibleCases, updateCases } from "../lib/domain/cases.ts";
test("corrections stay isolated and require a different reviewer before release", () => {
  const id = randomUUID(),
    at = new Date().toISOString();
  const author = { id: "A", role: "student" },
    reviewer = { id: "B", role: "admin" },
    second = { id: "C", role: "admin" };
  const open = {
    id,
    action: "open",
    kind: "correction",
    summary: "Check unit conversion",
  };
  const cases = updateCases([], author, open, at);
  assert.deepEqual(updateCases(cases, author, open, at), cases);
  assert.deepEqual(visibleCases(cases, { id: "D", role: "parent" }), []);
  const claim = { id, action: "claim",reason:"Review the reported issue", revision: 1 };
  assert.throws(() => updateCases(cases, author, claim, at));
  const assigned = updateCases(cases, reviewer, claim, at);
  assert.throws(() => updateCases(assigned, second, claim, at));
  const response = "Unit conversion verified.";
  const pending = updateCases(
    assigned,
    reviewer,
    { id, action: "respond", revision: 2, response },
    at,
  );
  assert.equal(visibleCases(pending, author)[0].response, undefined);
  const approve = { id, action: "approve", reason:"Checked independently", revision: 3 };
  assert.throws(() => updateCases(pending, reviewer, approve, at));
  const done = updateCases(pending, second, approve, at);
  assert.equal(visibleCases(done, author)[0].response, response);
  assert.equal(visibleCases(done, author)[0].history, undefined);
  assert.equal(visibleCases(done, reviewer)[0].history?.length, 4);
});

test("relationship disputes remain private to their author and reviewers and can be retried",()=>{
  const actor={role:"parent",id:"guardian"};
  const input={action:"open",id:randomUUID(),kind:"relationship",summary:"I did not request this connection."};
  const at=new Date().toISOString();
  const cases=updateCases([],actor,input,at);
  assert.equal(updateCases(cases,actor,input,at).length,1);
  assert.equal(visibleCases(cases,actor)[0].kind,"relationship");
  assert.equal(visibleCases(cases,{role:"admin",id:"reviewer"})[0].status,"open");
  assert.deepEqual(visibleCases(cases,{role:"parent",id:"second"}),[]);
});
