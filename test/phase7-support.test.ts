import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import {
  addOutcome,
  cleanResponse,
  emptyQuality,
  phrases,
  updateQuality,
} from "../lib/domain/admin-quality.ts";
import { updateCases, caseReport, visibleCases } from "../lib/domain/cases.ts";
import {
  changeChat,
  chatView,
  emptyChat,
  retainChat,
} from "../lib/domain/student-chat.ts";
const at = "2026-01-02T03:04:05.000Z";
const user = { id: randomUUID(), role: "student", emailVerifiedAt: at };
const admin = { id: randomUUID(), role: "admin" };
const reviewer = { id: randomUUID(), role: "admin" };

test("only reusable sentences survive promotion, with independent approval and per-use staff review", () => {
  const sentence = phrases[0];
  const source =
    "Jane Doe. Case " +
    randomUUID() +
    ".\n" +
    sentence +
    "\n+1 (212) 555-5555. learner@example.test.";
  assert.equal(cleanResponse(source), sentence);
  assert.throws(() => cleanResponse("Jane Doe, email learner@example.test"));
  const templateId = randomUUID();
  const pending = updateQuality(
    emptyQuality(),
    admin.id,
    { action: "propose", text: source, id: templateId, revision: 0 },
    at,
  );
  // Random identifiers can contain the same digits as the sample phone.
  // Check every retained field, including the exact reusable text.
  assert.deepEqual(pending, {
    revision: 1,
    templates: [{ id: templateId, at, by: admin.id, text: sentence }],
    comparisons: [],
  });
  const approval = {
    id: templateId,
    action: "approve",
    revision: 1,
    reviewed: true,
  };
  assert.throws(() => updateQuality(pending, admin.id, approval, at));
  assert.throws(() =>
    updateQuality(pending, reviewer.id, { ...approval, reviewed: false }, at),
  );
  const library = updateQuality(pending, reviewer.id, approval, at);
  assert.throws(() => updateQuality(library, reviewer.id, approval, at));
  const id = randomUUID();
  const report = { action: "open", id, kind: "support", summary: source };
  assert.throws(() => updateCases([], user, { ...report, attachment: {} }, at));
  const cases = updateCases([], user, report, at);
  const assigned = updateCases(
    cases,
    admin,
    { id, action: "claim", revision: 1, reason: "Inspect request" },
    at,
  );
  const answer = {
    id,
    action: "respond",
    response: sentence,
    templateId,
    revision: 2,
    reviewed: true,
  };
  assert.throws(() => updateCases(assigned, admin, answer, at, pending));
  assert.throws(() =>
    updateCases(assigned, admin, { ...answer, reviewed: false }, at, library),
  );
  const done = updateCases(assigned, admin, answer, at, library);
  assert.equal(visibleCases(done, user)[0].response, sentence);
  assert.equal(caseReport(done), "support · closed · No AI flag · 1");
});

test("flagged support responses require independent review and survive reassignment", () => {
  const id = randomUUID();
  const cases = updateCases(
    [],
    user,
    { id, action: "open", kind: "support", summary: "Check tutor response." },
    at,
  );
  const claim = {
    id,
    action: "claim",
    revision: 1,
    reason: "Inspect response",
  };
  const assigned = updateCases(cases, admin, claim, at);
  const flag = { id, action: "flag", revision: 2, reason: "Unsafe advice" };
  assert.throws(() => updateCases(assigned, reviewer, flag, at));
  const flagged = updateCases(assigned, admin, flag, at);
  const released = updateCases(
    flagged,
    admin,
    { ...claim, revision: 3, action: "release" },
    at,
  );
  const delegated = updateCases(
    released,
    reviewer,
    { ...claim, revision: 4 },
    at,
  );
  const review = updateCases(
    delegated,
    reviewer,
    {
      id,
      action: "respond",
      response: "Review the corrected formula.",
      revision: 5,
    },
    at,
  );
  assert.equal(review[0].aiFlag, "Unsafe advice");
  assert.equal(review[0].status, "review");
  assert.equal(visibleCases(review, user)[0].response, undefined);
  assert.equal(visibleCases(review, user)[0].aiFlag, undefined);
  assert.throws(() =>
    updateCases(
      review,
      reviewer,
      { ...claim, action: "approve", revision: 6 },
      at,
    ),
  );
});

test("private moderation keeps the feed closed and preserves suspension appeals after text expires", () => {
  const state = emptyChat();
  const postId = randomUUID();
  state.posts.push({
    id: postId,
    text: "Review message",
    author: user.id,
    at,
    status: "reported",
    reports: [],
  });
  const shift = changeChat(state, admin, { action: "review" }, "", at, true);
  assert.equal(shift.paused, true);
  assert.throws(() =>
    changeChat(shift, admin, { action: "resume" }, "", at, true),
  );
  assert.throws(() =>
    changeChat(shift, reviewer, { action: "suspend", postId }, "", at, true),
  );
  const suspended = changeChat(
    shift,
    admin,
    { action: "suspend", postId },
    "",
    at,
    true,
  );
  const later = Date.parse(at) + 31 * 86400000;
  const then = new Date(later).toISOString();
  retainChat(suspended, later, 30);
  assert.equal(suspended.posts[0].text, "");
  assert.throws(() =>
    changeChat(
      suspended,
      { ...user, id: randomUUID() },
      { action: "appeal", postId },
      "",
      then,
      true,
    ),
  );
  const appealed = changeChat(
    suspended,
    user,
    { action: "appeal", postId },
    "",
    then,
    true,
  );
  assert.throws(() =>
    changeChat(appealed, user, { action: "appeal", postId }, "", then, true),
  );
  assert.throws(() =>
    changeChat(appealed, admin, { action: "grant", postId }, "", then, true),
  );
  const assigned = changeChat(
    appealed,
    reviewer,
    { action: "review" },
    "",
    then,
    true,
  );
  const restored = changeChat(
    assigned,
    reviewer,
    { action: "grant", postId },
    "",
    then,
    true,
  );
  assert.equal(chatView(restored, user).suspended, false);
  assert.deepEqual(chatView(restored, user).posts, []);
});

test("comparison records reject unreviewed or incompatible samples and zero failed costs", () => {
  const state = emptyQuality();
  const left = {
    version: "math-v1",
    cost: 0.0003,
    text: "Subtract three from both sides.",
    correctness: "Correct",
    safe: "Safe",
  };
  const pair = {
    id: randomUUID(),
    action: "compare",
    revision: 0,
    topic: "Algebra",
    englishReviewed: true,
    left,
    right: { version: "math-v2", cost: 100, failure: "Provider outage" },
  };
  for (const override of [
    { englishReviewed: false },
    { left: { ...left, text: "شرح غير صالح" } },
    { left: { ...left, text: "Read at https://example.test" } },
    { left: { ...left, cost: -1 } },
    { left: { ...left, version: "math-v2" } },
  ])
    assert.throws(() =>
      updateQuality(state, admin.id, { ...pair, ...override }, at),
    );
  const next = updateQuality(state, admin.id, pair, at);
  assert.equal(next.comparisons[0].right.cost, 0);
  assert.equal(next.comparisons[0].left.cost, 0.0003);
  assert.throws(() =>
    updateQuality(next, admin.id, { ...pair, revision: 1 }, at),
  );
  assert.deepEqual(
    addOutcome(addOutcome({}, "coach", "quota"), "coach", "duplicate"),
    { coach: { quota: 1, duplicate: 1 } },
  );
});

test("marked and legacy private reports cannot be posted, including after appeal and reopening", () => {
  for (const marker of [false, true]) {
    const postId = marker ? randomUUID() : "a".repeat(64);
    const state = changeChat(emptyChat(), admin, { action: "resume" }, "", at);
    state.posts.push({
      id: postId,
      author: user.id,
      text: "Private partner interaction",
      at,
      status: "approved",
      reports: [],
      ...(marker ? { privateReport: true } : {}),
    });
    assert.deepEqual(chatView(state, reviewerAsStudent()).posts, []);
    assert.equal(chatView(state, admin).posts[0].privateReport, true);
    state.posts[0].status = "reported";
    assert.throws(() =>
      changeChat(state, admin, { action: "approve", postId }, "", at),
    );
    const dismissed = changeChat(
      structuredClone(state),
      admin,
      { action: "dismiss", postId },
      "",
      at,
    );
    assert.equal(dismissed.posts[0].sanction, undefined);
    assert.deepEqual(chatView(dismissed, user).cases, []);
    assert.deepEqual(chatView(dismissed, admin).posts, []);
    const suspended = changeChat(
      state,
      admin,
      { action: "suspend", postId },
      "",
      at,
    );
    const appealed = changeChat(
      suspended,
      user,
      { action: "appeal", postId },
      "",
      at,
    );
    const restored = changeChat(
      appealed,
      admin,
      { action: "grant", postId },
      "",
      at,
    );
    assert.equal(chatView(restored, user).suspended, false);
    assert.equal(chatView(restored, user).cases[0].appeal, "granted");
    assert.deepEqual(chatView(restored, admin).posts, []);
    assert.throws(() =>
      changeChat(restored, admin, { action: "approve", postId }, "", at),
    );
    assert.deepEqual(chatView(restored, reviewerAsStudent()).posts, []);
  }
  function reviewerAsStudent() {
    return { ...user, id: randomUUID() };
  }
});
