import assert from "node:assert/strict";
import test from "node:test";
import { centerOverview, upcomingSlot } from "../lib/domain/center-overview.ts";
import type { CenterRoomSummary } from "../lib/domain/consent-summaries.ts";
import { reviewQueues, unassignedCase, urgentReview } from "../lib/domain/admin-overview.ts";
import { caseActions, dailyBriefing } from "../lib/domain/admin-briefing.ts";
import { updateCases } from "../lib/domain/cases.ts";
import { inspectRooms, takeRoomIntent } from "../features/center/room-intent.ts";

const now = new Date(2026, 3, 3, 10).getTime();
const hour = 3_600_000;
function room(id:string, branch:string): CenterRoomSummary {
  return {id, name:id, branch:{id:branch, name:branch}, students: 4,
    assignments:0, submissions:0, performance:null, instructorName:"Shared display name",
    attendance:{recorded:0, present:0, late:0, absent:0, excused:0},
    events:[{id:"event", title:"Reading", startsAt:new Date(now).toISOString(), kind:"lesson", endsAt:null}]};
}

test("Center banner counts shared teaching events once and branch filters preserve reporting-only access", () => {
  const north = { ...room("a","north"), capacity:6, vacancies:1, waitlist:0, expiresAt:now+hour };
  const south = room("b","south");
  const links = [
    {id:"t",status:"approved",classrooms:[north,south]},
    {id:"u",status:"approved",classrooms:[room("c","north")]},
    {id:"v",status:"revoked",classrooms:[room("d","north")]},
  ];
  const all = centerOverview(links,"",now);
  assert.equal(all.today.length,3);
  assert.equal(all.enrolled,12);
  assert.equal(all.instructors,2);
  const selected = centerOverview(links,"north",now);
  assert.deepEqual(selected.seats,{count:1,capacity:6,used:4,vacancies:1,waitlist:0});
  assert.equal(selected.instructors,2);
  assert.equal(selected.today.length,2);
  const other = centerOverview(links,"south",now);
  assert.equal(other.seats,null);
  assert.equal(other.instructors,1);
  assert.equal(other.today[0].roomId,"b");
  assert.equal(centerOverview(links,"north",now+hour).seats,null);
  assert.equal(centerOverview(links,"removed",now).classrooms.length,0);
});

test("The timetable can cross midnight without adding tomorrow to the daily totals", () => {
  const late = new Date(2026, 3, 3, 23, 30).getTime();
  const north = room("a", "north");
  north.events[0].startsAt = new Date(late + hour).toISOString();
  const links = [{ id: "t", status: "approved", classrooms: [north] }];
  const view = centerOverview(links, "north", late);
  assert.equal(view.today.length, 0);
  assert.equal(view.sessions[0].roomName, "a");
  assert.equal(centerOverview(links, "south", late).sessions.length, 0);
  assert.equal(centerOverview(links, "north", late + hour).today.length, 1);
});

test("Unconfirmed or stale room data never suggests a slot and location matching is exact", () => {
  const venue = {name:"A",capacity:8,equipment:"",accessible:true};
  const calendar = {
    branches: [{ id:"a",name:"A",location:"Main",classIds:[] }],
    rooms:[{ ...venue,id:"m",location:" MAIN " },{ ...venue,id:"n",location:"Main Annex" }],
    bookings:[{id:"r",roomId:"m",start:now+hour,end:now+2*hour,seats:1}],
  };
  assert.equal(upcomingSlot(calendar,"",now,true)?.free,1);
  assert.equal(upcomingSlot(calendar,"a",now,true)?.free,0);
  assert.equal(upcomingSlot(calendar,"a",now,false),null);
  assert.equal(upcomingSlot(calendar,"unknown",now,true),null);
  assert.equal(upcomingSlot(undefined,"",now,true),null);
  inspectRooms("one","a",now);
  assert.equal(takeRoomIntent("two"),undefined);
  inspectRooms("one","a",now);
  assert.equal(takeRoomIntent("one")?.branch,"a");
  assert.equal(takeRoomIntent("one"),undefined);
});

test("Admin counts include only actionable cases and classify urgency without double-counting", () => {
  const base = {owner:"other",summary:"",createdAt:"",revision:1,history:[]};
  const rows = caseActions([
    {...base,id:"own",owner:"me",kind:"incident",status:"open"},
    {...base,id:"closed",kind:"support",status:"closed"},
    {...base,id:"help",kind:"support",status:"open"},
    {...base,id:"event",kind:"incident",status:"assigned",assigned:"me",priority:"High"},
  ],"me",new Map());
  rows[1].due=now-100;
  assert.deepEqual(reviewQueues(dailyBriefing(rows,now)), {
    approvals:0, incidents:1, reviewer:"You", tickets:1, unassigned:1, urgent:1,
  });
  assert.equal(reviewQueues(undefined),null);
});

test("Admin briefing separates urgent service alerts from unassigned cases", () => {
  const base = {owner:"other",summary:"",createdAt:"",revision:1,history:[]};
  const rows = caseActions([
    {...base,id:"help",kind:"support",status:"open"},
    {...base,id:"claimed",kind:"incident",status:"assigned",assigned:"me"},
  ],"me",new Map());
  const briefing = dailyBriefing([...rows, {
    id:"service:storage", category:"Service", title:"Storage", status:"Unavailable",
    owner:"Unassigned", due:null, priority:"High", action:"Check integration", page:"admin-integrations",
  }],now);
  assert.deepEqual(briefing.items.filter(unassignedCase).map(item => item.id), ["case:help"]);
  assert.deepEqual(briefing.items.filter(item => urgentReview(item,briefing.generatedAt)).map(item => item.id), ["service:storage"]);
  assert.equal(reviewQueues(briefing)?.unassigned,1);
  assert.equal(reviewQueues(briefing)?.urgent,1);
});

test("Branch rollups never infer unknown waiting counts or retain expired permissions", () => {
  const rooms = [
    { ...room("one", "east"), capacity: 10, vacancies: 6, waitlist: 2 },
    { ...room("two", "east"), capacity: 5, expiresAt: now + hour },
    { ...room("three", "west"), capacity: 12, vacancies: 8, waitlist: 7 },
  ];
  const links = [{ id: "owner", status: "approved", classrooms: rooms }];
  const current = centerOverview(links, "east", now);
  assert.deepEqual(current.seats, {
    count: 2, used: 8, capacity: 15, waitlist: null, vacancies: null,
  });
  const after = centerOverview(links, "east", now + hour);
  assert.deepEqual(after.seats, {
    count: 1, used: 4, capacity: 10, waitlist: 2, vacancies: 6,
  });
  assert.deepEqual(after.sessions.map(event => event.roomId), ["one"]);
  assert.equal(centerOverview(links, "", now + hour).seats?.waitlist, 9);
  assert.equal(centerOverview([{ ...links[0], status: "revoked" }], "east", now).seats, null);
});

test("An overnight reservation occupies the first slot until its exact end", () => {
  const midnight = new Date(2026, 3, 4).getTime();
  const calendar = {
    rooms: [{id:"room",name:"Room",location:"Main",capacity:6,equipment:"",accessible:true}],
    bookings: [{id:"overnight",roomId:"room",start:midnight-hour,end:midnight+hour,seats:1}],
  };
  const continuing = upcomingSlot(calendar, "", midnight - 1, true);
  assert.equal(continuing?.start, midnight);
  assert.equal(continuing?.free, 0);
  assert.equal(upcomingSlot(calendar, "", midnight + hour - 1, true)?.free, 1);
  assert.equal(upcomingSlot(calendar, "", midnight, false), null);
});

test("Case assignment updates reviewer and unassigned totals only after an authorized claim", () => {
  const id = "bb340991-7b2c-4217-a068-05d0d4b26299";
  const at = new Date(now).toISOString();
  const cases = updateCases([], {id:"author"}, {id, action:"open", kind:"relationship", summary:"Check this classroom request"}, at);
  const reviewer = {id:"reviewer",role:"admin"};
  const check = (rows: typeof cases) => reviewQueues(dailyBriefing(caseActions(rows, reviewer.id, new Map()), now));
  const claim = {id, action:"claim", revision:1, reason:"Available for independent review"};
  assert.equal(check(cases)?.unassigned, 1);
  assert.throws(() => updateCases(cases, {id:"author",role:"admin"}, claim, at));
  assert.throws(() => updateCases(cases, {id:"learner",role:"student"}, claim, at));
  const assigned = updateCases(cases, reviewer, claim, at);
  assert.equal(check(assigned)?.reviewer, "You");
  assert.equal(check(assigned)?.unassigned, 0);
  assert.throws(() => updateCases(assigned, reviewer, claim, at));
  const released = updateCases(assigned, reviewer, {...claim, action:"release", revision:2, reason:"Another reviewer required"}, at);
  assert.equal(check(released)?.unassigned, 1);
  assert.equal(check(released)?.reviewer, "Unassigned");
  assert.deepEqual(released[0].history.map(entry => entry.action), ["open", "claim", "release"]);
});
