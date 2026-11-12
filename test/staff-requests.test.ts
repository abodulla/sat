import test from "node:test";
import assert from "node:assert/strict";
import {canRequestStaffRole,decideStaffRequest,newStaffRequest} from "../lib/domain/staff-requests.ts";
const timestamp="2026-11-13T00:00:00.000Z";
test("only students/instructors can ask; no role is granted by a request",()=>{
  assert.equal(canRequestStaffRole("student","instructor"),true);
  assert.equal(canRequestStaffRole("student","admin"),true);
  assert.equal(canRequestStaffRole("instructor","admin"),true);
  assert.equal(canRequestStaffRole("instructor","instructor"),false);
  assert.equal(canRequestStaffRole("admin","admin"),false);
  assert.equal(canRequestStaffRole("student","student"),false);
  assert.throws(()=>newStaffRequest("student" as never,timestamp),/Unsupported/);
});
test("staff requests have explicit transitions and require a verified decision actor",()=>{
  const pending=newStaffRequest("instructor",timestamp);
  assert.deepEqual(pending,{role:"instructor",status:"pending",requestedAt:timestamp});
  assert.throws(()=>decideStaffRequest(pending,"approved",timestamp),/administrator/);
  const approved=decideStaffRequest(pending,"approved",timestamp,"admin-id");
  assert.equal(approved.status,"approved");
  assert.equal(approved.decidedBy,"admin-id");
  assert.equal(decideStaffRequest(pending,"cancelled",timestamp).status,"cancelled");
  assert.throws(()=>decideStaffRequest(approved,"declined",timestamp,"admin-id"),/no longer pending/);
});
