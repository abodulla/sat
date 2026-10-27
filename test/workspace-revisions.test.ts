import test from "node:test";
import assert from "node:assert/strict";
import { workspaceRevision } from "../lib/domain/workspace-revisions.ts";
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
