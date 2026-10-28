import test from "node:test";
import assert from "node:assert/strict";
import {
  classroomEventDraft, classroomAgenda, upsertClassroomEvent, MAX_CLASSROOM_EVENTS,
  type ClassroomEvent,
} from "../lib/domain/classroom-events.ts";

const event=(id:string,startsAt="2026-11-03T09:00:00.000Z"):ClassroomEvent=>({
  id,title:"Weekly SAT class",description:"Focus on vocabulary",kind:"lesson",
  startsAt,endsAt:null,createdAt:"2026-10-28T09:00:00Z",createdBy:"Instructor",
});

test("validates calendar event titles, kinds, dates and timezone",()=>{
  const input={title:"  Review   lesson ",description:"  Come prepared  ",kind:"lesson",startsAt:"2026-11-03T10:30:00+02:00",endsAt:"2026-11-03T12:00:00+02:00"};
  assert.deepEqual(classroomEventDraft(input),{
    title:"Review lesson",description:"Come prepared",kind:"lesson",
    startsAt:"2026-11-03T08:30:00.000Z",endsAt:"2026-11-03T10:00:00.000Z",
  });
  assert.throws(()=>classroomEventDraft({...input,title:"A"}),/3–100/);
  assert.throws(()=>classroomEventDraft({...input,description:"x".repeat(601)}),/600/);
  assert.throws(()=>classroomEventDraft({...input,kind:"private-chat"}),/valid event/);
  assert.throws(()=>classroomEventDraft({...input,startsAt:"2026-11-03T08:30"}),/time zone/);
  assert.throws(()=>classroomEventDraft({...input,endsAt:input.startsAt}),/End time/);
  assert.throws(()=>classroomEventDraft({...input,endsAt:"2026-11-20T12:00:00Z"}),/seven days/);
});

test("event create/update preserve other events, sort chronologically and enforce limit",()=>{
  const one=event("one");
  const older=event("older","2026-10-30T12:00:00.000Z");
  const sorted=upsertClassroomEvent([one],older);
  assert.deepEqual(sorted.map(item=>item.id),["older","one"]);
  assert.equal(one.title,"Weekly SAT class");
  const changed=upsertClassroomEvent(sorted,{...one,title:"Updated lesson"});
  assert.equal(changed.length,2);
  assert.equal(changed[1].title,"Updated lesson");
  const filled=Array.from({length:MAX_CLASSROOM_EVENTS},(_,i)=>event(String(i)));
  assert.throws(()=>upsertClassroomEvent(filled,event("new")) ,/60 calendar events/);
  assert.equal(upsertClassroomEvent(filled,{...filled[0],title:"Edit saved event"}).length,MAX_CLASSROOM_EVENTS);
});

test("agenda includes assignment deadlines without copying answers or altering records",()=>{
  const meeting=event("meeting","2026-11-02T14:00:00.000Z");
  const result=classroomAgenda([meeting],[
    {id:"quiz",title:"Algebra practice",description:"Practice problems",dueAt:"2026-11-01T23:00:00Z"},
    {id:"unscheduled",title:"Open study",description:"",dueAt:null},
  ]);
  assert.deepEqual(result.map(item=>[item.source,item.id]),[["assignment","quiz"],["event","meeting"]]);
  assert.equal(result[0].kind,"deadline");
  assert.equal(result[1].description,"Focus on vocabulary");
  assert.equal(meeting.title,"Weekly SAT class");
});
