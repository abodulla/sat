import test from "node:test";
import assert from "node:assert/strict";
import {
  canActOnConsent,canApproveConsent,canRequestConsent,
  nextConsentStatus,parentProgressSummary,
} from "../lib/domain/consent-links.ts";

test("only student can approve parent and instructor can approve center",()=>{
  assert.equal(canRequestConsent("parent","parent","student"),true);
  assert.equal(canRequestConsent("center","center","instructor"),true);
  for(const role of ["student","instructor","admin","center"])
    assert.equal(canRequestConsent("parent",role,"student"),false);
  assert.equal(canRequestConsent("parent","parent","instructor"),false);
  assert.equal(canRequestConsent("center","center","student"),false);
  assert.equal(canApproveConsent("parent","student"),true);
  assert.equal(canApproveConsent("center","instructor"),true);
  assert.equal(canApproveConsent("parent","admin"),false);
});
test("consent status cannot be self approved or resurrected after revocation",()=>{
  const pending={actorId:"p",status:"pending" as const,requestedAt:"2026-11-22",updatedAt:"2026-11-22"};
  assert.equal(canActOnConsent("pending","approve",false),false);
  assert.equal(canActOnConsent("pending","withdraw",false),true);
  const approved=nextConsentStatus(pending,"approve","2026-11-23",true);
  assert.equal(approved.status,"approved");
  assert.equal(nextConsentStatus(approved,"revoke","2026-11-24",true).status,"revoked");
  assert.throws(()=>nextConsentStatus(approved,"approve","2026-11-24",false));
  assert.equal(canActOnConsent("revoked","approve",true),false);
});
test("parent progress exposes aggregate counts and calendar only, no answer text",()=>{
  const summary=parentProgressSummary({
    target:1450,tests:[{date:"2026-11-17",rw:580,math:620}],
    practices:[{correct:3,total:5,seconds:420,
      categoryStats:{"Craft & Structure":{correct:1,total:3}}}],
    tasks:[{done:true,scheduledFor:"2026-11-23"},{done:false,scheduledFor:"2026-11-23"}],
  });
  assert.equal(summary.latestScore?.score,1200);
  assert.equal(summary.practiceAccuracy,60);
  assert.equal(summary.weakestTopic?.category,"Craft & Structure");
  assert.deepEqual(summary.calendar,[{day:"2026-11-23",scheduled:2,completed:1}]);
  assert.equal(Object.hasOwn(summary,"bookmarks"),false);
  assert.equal(Object.hasOwn(summary,"review"),false);
});
