import test from "node:test";
import assert from "node:assert/strict";
import {canRequestStaffRole,decideStaffRequest,newStaffRequest,matchesReviewedStaffRequest} from "../lib/domain/staff-requests.ts";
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

test("review identities reject cancelled, replaced and role-changed staff requests",()=>{
  const old={...newStaffRequest("instructor",timestamp),
    requestId:"123e4567-e89b-42d3-a456-426614174000"};
  const expected={
    role:old.role,requestedAt:old.requestedAt,requestId:old.requestId,
  };
  assert.equal(matchesReviewedStaffRequest(old,expected),true);
  assert.equal(matchesReviewedStaffRequest(null,expected),false);
  assert.equal(matchesReviewedStaffRequest({...old,status:"cancelled"},expected),false);
  assert.equal(matchesReviewedStaffRequest({...old,role:"admin"},expected),false);
  assert.equal(matchesReviewedStaffRequest({
    ...old,requestId:"123e4567-e89b-42d3-a456-426614174001",
  },expected),false);
  assert.equal(matchesReviewedStaffRequest({...old,requestedAt:"2026-11-13T00:00:01.000Z"},expected),false);
  assert.equal(matchesReviewedStaffRequest({...old,requestId:undefined},expected),false);
  const legacy=newStaffRequest("instructor",timestamp);
  assert.equal(matchesReviewedStaffRequest(legacy,{
    role:"instructor",requestedAt:timestamp,
  }),true,"Pre-upgrade pending requests remain reviewable.");
});

