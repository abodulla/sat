import test from "node:test";
import assert from "node:assert/strict";
import {
  canActOnConsent,canApproveConsent,canRequestConsent,
  nextConsentStatus,parentProgressSummary,sharedProgress,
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

test("seven-day family activity omits scores, private dates, missing data and future sessions",()=>{
  const session={total:5,correct:2,seconds:90,categoryStats:{}};
  const summary=parentProgressSummary({target:1410,tests:[],tasks:[],
    practices:["2026-10-31","2026-11-01","2026-11-07T03:00:00Z","2026-11-08",undefined,"unknown"]
      .map(date=>({...session,date}))},Date.parse("2026-11-07T10:00:00Z"));
  const permissions={activity:true,calendar:false,scores:false,attendance:false,assignments:false};
  const view=sharedProgress(summary,permissions);
  assert.deepEqual(view.practiceWeek,{from:"2026-11-01",through:"2026-11-07",sessions:2,questions:10,minutes:3});
  assert.ok(!("practiceAccuracy" in view));
  assert.ok(!("practiceWeek" in sharedProgress(summary,{...permissions,activity:false,scores:true})));
});

test("a long study plan cannot hide upcoming family reminders behind distant dates",()=>{
  const now=Date.parse("2027-01-01T12:00:00Z");
  const tasks=Array.from({length:100},(_,index)=>({
    done:false,scheduledFor:new Date(now+(index-15)*86400000).toISOString().slice(0,10),
  }));
  const summary=parentProgressSummary({target:1400,tests:[],practices:[],tasks},now);
  assert.equal(summary.calendar.length,60);
  assert.equal(summary.calendar[0].day,"2027-01-01");
  assert.equal(summary.calendar[6].day,"2027-01-07");
});
