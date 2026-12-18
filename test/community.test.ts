import test from "node:test";
import assert from "node:assert/strict";
import {
  chatActivity,
  chatPreferences,
  defaultChatPreferences as empty,
} from "../lib/domain/chat-preferences.ts";
import { chatView, emptyChat, changeChat } from "../lib/domain/student-chat.ts";

test("quiet hours cross midnight, mute leaves the count and unseen posts cannot be acknowledged", () => {
  const posts = [
    { id: "a", mine: false },
    { id: "b", mine: true },
  ];
  const prefs = chatPreferences(empty, posts, {
    action: "preferences",
    muted: false,
    quietStart: 22,
    quietEnd: 7,
  });
  for (const hour of [22, 23, 0, 6])
    assert.equal(chatActivity(prefs, posts, hour).notify, false);
  assert.equal(chatActivity(prefs, posts, 7).notify, true);
  assert.equal(chatActivity({ ...prefs, muted: true }, posts, 7).notify, false);
  const read = chatPreferences(prefs, posts, {
    action: "read",
    ids: ["a", "private"],
  });
  assert.deepEqual(read.seen, ["a"]);
  assert.equal(chatActivity(read, posts, 8).unread, 0);
  assert.throws(() =>
    chatPreferences(empty, posts, {
      action: "preferences",
      muted: false,
      quietStart: 1,
      quietEnd: 1,
    }),
  );
});
test("community replies use aliases, require visibility and lose parent context on block", () => {
  const admin = { id: "admin", role: "admin" };
  const user = {
    id: "private-1",
    role: "student",
    emailVerifiedAt: "verified",
  };
  const other = { ...user, id: "private-2" };
  const now = new Date().toISOString();
  let state = emptyChat();
  const run = (actor: typeof admin, action: string, id: string, data = {}) =>
    (state = changeChat(state, actor, { action, ...data }, id, now));
  run(admin, "resume", "start");
  run(user, "send", "first", { text: "Which equation?" });
  const reply = { text: "The linear one.", replyTo: "first" };
  assert.throws(() => run(other, "send", "second", reply));
  run(admin, "approve", "ok", { postId: "first" });
  run(other, "send", "second", reply);
  run(admin, "approve", "ok2", { postId: "second" });
  const shown = chatView(state, other);
  assert.equal(shown.posts[1].replyTo, "first");
  assert.doesNotMatch(JSON.stringify(shown), /private-/);
  assert.match(shown.posts[0].alias, /Learner/);
  run(other, "block", "block", { postId: "first" });
  assert.equal(chatView(state, other).posts[0].replyTo, undefined);
  for (const text of [
    "go to example.com",
    "www.test",
    "https://example.org",
    "حسابي ٠١٢٣٤٥٦٧",
  ])
    assert.throws(() => run(user, "send", "blocked", { text }));
});
