import test from "node:test";
import assert from "node:assert/strict";
import { accountWorkspaceRevision, workspaceRevision, workspaceRevisionStatus } from "../lib/domain/workspace-revisions.ts";
test("workspace revision changes with data and stays stable across identical content",()=>{
 const data={tests:[],target:1500,name:"Learner"};
 const one=workspaceRevision(data);
 assert.equal(one.length,64);
 assert.equal(one,workspaceRevision({...data}));
 assert.notEqual(one,workspaceRevision({...data,target:1400}));
});
test("workspace revision rejects invalid JSON input",()=>{
 assert.throws(()=>workspaceRevision(undefined),/JSON serializable/);
});

test("live workspace revisions require the same account even for identical data", () => {
  const data = { tests: [], target: 1500 };
  const first = accountWorkspaceRevision("student-a", data);
  const second = accountWorkspaceRevision("student-b", data);
  assert.notEqual(first, second);
  assert.equal(first.split(".")[1], workspaceRevision(data));
  assert.equal(workspaceRevisionStatus("student-a", first), "valid");
  assert.equal(workspaceRevisionStatus("student-b", first), "different-account");
  assert.equal(workspaceRevisionStatus("student-a", workspaceRevision(data)), "legacy");
  assert.equal(workspaceRevisionStatus("student-a", first + ".unknown"), "invalid");
});
