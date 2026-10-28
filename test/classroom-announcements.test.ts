import test from "node:test";
import assert from "node:assert/strict";
import {
  announcementDraft,
  publishAnnouncement,
  pinAnnouncement,
  orderedAnnouncements,
  MAX_CLASSROOM_ANNOUNCEMENTS,
} from "../lib/domain/classroom-announcements.ts";
import type { ClassroomAnnouncement } from "../lib/domain/classroom-announcements.ts";

const entry = (id: string, pinned = false): ClassroomAnnouncement => ({
  id, title: "Class schedule", body: "Review chapter three on Thursday.",
  createdAt: "2026-10-28T15:00:00.000Z", authorName: "Instructor",
  pinned,
});

test("announcement titles and messages are validated and normalized", () => {
  assert.deepEqual(announcementDraft("  Exam   prep  ", "  First line\r\nSecond line  "),
    {title:"Exam prep",body:"First line\nSecond line"});
  assert.throws(() => announcementDraft("x","Description"), /titles must/);
  assert.throws(() => announcementDraft("Valid title"," "), /messages must/);
  assert.throws(() => announcementDraft("a".repeat(101),"Valid text"), /titles must/);
  assert.throws(() => announcementDraft("Valid title","a".repeat(1501)), /messages must/);
  assert.throws(() => announcementDraft(123,"Valid text"), /Enter an announcement/);
});

test("new posts are prepended without mutating older classroom records", () => {
  const previous=[entry("one")];
  const next=publishAnnouncement(previous,entry("two"));
  assert.deepEqual(next.map(e=>e.id),["two","one"]);
  assert.equal(previous.length,1);
  assert.equal(publishAnnouncement(next,entry("two")).length,2);
  assert.throws(()=>publishAnnouncement(Array.from({length:MAX_CLASSROOM_ANNOUNCEMENTS},(_,i)=>entry(String(i))),entry("last")),/30 announcements/);
});

test("only three posts can be pinned, pinned posts sort first and unpinning is safe", () => {
  const original=[entry("one"),entry("two"),entry("three"),entry("four")];
  const first=pinAnnouncement(original,"one",true);
  const second=pinAnnouncement(first,"two",true);
  const third=pinAnnouncement(second,"three",true);
  assert.throws(()=>pinAnnouncement(third,"four",true),/three/);
  assert.throws(()=>pinAnnouncement(third,"missing",true),/not found/);
  assert.equal(original[0].pinned,false);
  const unpinned=pinAnnouncement(third,"one",false);
  assert.equal(unpinned[0].pinned,false);
  assert.equal(pinAnnouncement(unpinned,"four",true)[3].pinned,true);
  assert.deepEqual(orderedAnnouncements(second).slice(0,2).map(x=>x.id),["two","one"]);
});
