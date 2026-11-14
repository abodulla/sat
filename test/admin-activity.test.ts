import test from "node:test";
import assert from "node:assert/strict";
import {summarizeAdminActivity} from "../lib/domain/admin-activity.ts";
const account={
  id:"target1",name:"Example Account",
  adminAudit:[
    {id:"b",at:"2026-11-12T12:00:00Z",actorId:"12345678abcdef",beforeRole:"student" as const,
      afterRole:"instructor" as const,changedFields:["role" as const]},
    {id:"a",at:"2026-11-13T13:00:00Z",actorId:"12345678abcdef",beforeRole:"instructor" as const,
      afterRole:"admin" as const,changedFields:["role" as const]},
  ],
};
test("permission activity is real, newest-first and restricted for non-primary admins",()=>{
  const primary=summarizeAdminActivity([account],true);
  assert.deepEqual(primary.events.map(item=>item.id),["a","b"]);
  assert.equal(primary.events[0].targetName,"Example Account");
  assert.equal(primary.events[0].actorRef,"12345678");
  assert.equal(primary.scannedChangeCount,2);
  const nonPrimary=summarizeAdminActivity([account],false);
  assert.deepEqual(nonPrimary.events.map(item=>item.id),["b"]);
  assert.equal(nonPrimary.scannedChangeCount,1);
});
test("empty or invalid activity never fabricates account events",()=>{
  assert.deepEqual(summarizeAdminActivity([],true),{events:[],scannedChangeCount:0});
  assert.equal(summarizeAdminActivity([{
    id:"bad",name:"Legacy",adminAudit:[{id:"bad",at:"invalid",actorId:"x",
      beforeRole:"student",afterRole:"instructor",changedFields:["role"]}],
  }],true).events.length,0);
});
