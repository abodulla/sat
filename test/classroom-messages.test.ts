import test from "node:test";
import assert from "node:assert/strict";
import {
  appendDirectMessage,
  markDirectMessagesRead,
  unreadDirectMessageCount,
  validateDirectMessage,
  type ClassroomMessageThread,
} from "../lib/domain/classroom-messages.ts";

const thread: ClassroomMessageThread = {
  roomId: "room",
  studentId: "student",
  studentName: "Learner",
  updatedAt: "2026-11-01T10:00:00.000Z",
  messages: [
    { id: "one", senderId: "teacher", senderName: "Instructor", body: "Welcome", createdAt: "2026-11-01T10:00:00.000Z", readBy: ["teacher"] },
    { id: "two", senderId: "student", senderName: "Learner", body: "Thank you", createdAt: "2026-11-01T10:01:00.000Z", readBy: ["student"] },
  ],
};

test("direct message content is normalized and bounded", () => {
  assert.equal(validateDirectMessage("  Hello\r\nthere  "), "Hello\nthere");
  assert.throws(() => validateDirectMessage("  "), /cannot be empty/);
  assert.throws(() => validateDirectMessage("x".repeat(2001)), /2000 characters/);
  assert.throws(() => validateDirectMessage(123), /Enter a message/);
});

test("unread counts only messages not sent by the viewer and not yet read", () => {
  assert.equal(unreadDirectMessageCount(thread, "student"), 1);
  assert.equal(unreadDirectMessageCount(thread, "teacher"), 1);
});

test("opening a thread marks only incoming messages as read", () => {
  const updated = markDirectMessagesRead(thread, "student");
  assert.deepEqual(updated.messages[0].readBy, ["teacher", "student"]);
  assert.deepEqual(updated.messages[1].readBy, ["student"]);
  assert.equal(unreadDirectMessageCount(updated, "student"), 0);
  assert.equal(markDirectMessagesRead(updated, "student"), updated);
});

test("appending preserves history and updates the thread timestamp", () => {
  const message = { id: "three", senderId: "teacher", senderName: "Instructor", body: "How can I help?", createdAt: "2026-11-01T10:02:00.000Z", readBy: ["teacher"] };
  const updated = appendDirectMessage(thread, message, message.createdAt);
  assert.equal(updated.messages.length, 3);
  assert.equal(updated.messages[2].id, "three");
  assert.equal(updated.updatedAt, message.createdAt);
  assert.equal(thread.messages.length, 2);
});
