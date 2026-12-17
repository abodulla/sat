import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  claimInvitation,
  issueInvitation,
} from "../lib/server/auth/invitations.ts";
import { LocalFileStore } from "../lib/server/storage/local-file.ts";
import { emptyChat, changeChat, chatView } from "../lib/domain/student-chat.ts";
import {
  guardianPermissions,
  privatePermissions,
  type ConsentRecord,
} from "../lib/domain/consent-links.ts";
import { parseImport } from "../lib/domain/backups.ts";
import { emptyData } from "../lib/domain/workspace.ts";
import { mergeRestoredWorkspaceKeepingActiveExam } from "../lib/domain/workspace-backups.ts";
import { completedMistakes } from "../lib/domain/completed-mistakes.ts";
import { gradePractice } from "../lib/scoring.ts";
import type { Question } from "../lib/domain/types.ts";

test("one of two simultaneous claims wins, with a conditional release for failed account creation", async () => {
  const directory = await mkdtemp(join(tmpdir(), "sat-test-invites-"));
  try {
    const store = new LocalFileStore(directory);
    const { token } = await issueInvitation(
      store,
      "test@example.test",
      "student",
      "admin",
    );
    const claim = (id: string) =>
      claimInvitation(store, token, "test@example.test", "student", id);
    const [left, right] = await Promise.all([claim("one"), claim("two")]);
    assert.notEqual(Boolean(left), Boolean(right));
    const release = left ?? right;
    assert.ok(release);
    assert.equal(await claim("three"), null);
    assert.equal(await release(), true);
    assert.ok(await claim("four"));
    assert.equal(await release(), false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("revocation and malformed grants fail closed, legacy grants do not add attendance", () => {
  const record: ConsentRecord = {
    actorId: "parent",
    requestedAt: "",
    updatedAt: "",
    status: "approved",
  };
  assert.equal(guardianPermissions(record).attendance, false);
  assert.equal(guardianPermissions(record).scores, true);
  assert.deepEqual(
    guardianPermissions({
      ...record,
      permissions: { scores: true } as typeof privatePermissions,
    }),
    privatePermissions,
  );
  assert.deepEqual(
    guardianPermissions({
      ...record,
      shareAssignments: true,
      status: "revoked",
    }),
    privatePermissions,
  );
});

test("draft restore keeps current work, completed attempts do not resurrect, guesses remain separate from bookmarks", () => {
  const id = crypto.randomUUID();
  const question: Question = JSON.parse(
    readFileSync("lib/content/sat-questions.json", "utf8"),
  )[0];
  const activePractice = {
    id,
    section: question.section,
    category: question.category,
    difficulty: "all" as const,
    questionIds: [question.id],
    answers: { [question.id]: question.correct },
    guesses: [question.id],
    index: 0,
    start: Date.now(),
    timerMinutes: 0,
  };
  const current = { ...emptyData(), activePractice };
  assert.deepEqual(
    mergeRestoredWorkspaceKeepingActiveExam(emptyData(), current)
      .activePractice,
    activePractice,
  );
  assert.throws(() =>
    parseImport({
      ...current,
      activePractice: { ...activePractice, index: 1 },
    }),
  );
  const grade = gradePractice(
    [question],
    [{ id: question.id, answer: question.correct, guessed: true }],
  );
  const saved = parseImport({
    ...current,
    practices: [
      { ...activePractice, ...grade, seconds: 30, date: "2026-01-01" },
    ],
  });
  assert.equal(saved.activePractice, undefined);
  assert.equal(completedMistakes(saved)[0].review.guessed, true);
  assert.equal(saved.bookmarks?.length ?? 0, 0);
  assert.equal(completedMistakes({ ...saved, practices: [] }).length, 0);
});

test("student chat requires verification, mutual blocking, moderation and a separate pause gate", () => {
  const at = new Date().toISOString();
  const student = { id: "student", role: "student", emailVerifiedAt: at };
  const peer = { ...student, id: "peer" };
  const admin = { id: "admin", role: "admin" };
  const state = emptyChat();
  assert.throws(() =>
    chatView(state, { ...student, emailVerifiedAt: undefined }),
  );
  assert.throws(() =>
    chatView(state, { ...student, requestedAccessRole: "instructor" }),
  );
  assert.throws(() =>
    changeChat(state, admin, { action: "send", text: "Hi" }, "a", at),
  );
  const open = changeChat(state, admin, { action: "resume" }, "a", at);
  for (const user of [student, peer]) {
    changeChat(
      open,
      user,
      { action: "send", text: "Review algebra" },
      user.id,
      at,
    );
    changeChat(open, admin, { action: "approve", postId: user.id }, "b", at);
  }
  changeChat(open, student, { action: "block", postId: "peer" }, "block", at);
  for (const user of [student, peer])
    assert.deepEqual(
      chatView(open, user).posts.map((p) => p.id),
      [user.id],
    );
  assert.deepEqual(
    chatView(changeChat(open, admin, { action: "pause" }, "c", at), peer).posts,
    [],
  );
});

test("public pages and previews never advertise unapproved prices", () => {
  for (const path of [
    "docs/PHASE-6-OPERATIONS.md",
    "docs/PHASE-10-LAUNCH.md",
    "features/marketing/publicContent.ts",
    "features/marketing/launchContent.ts",
    "features/marketing/publicVisualContent.ts",
    "components/molecules/PlatinumPublicPreview.tsx",
  ])
    assert.doesNotMatch(
      readFileSync(path, "utf8"),
      /(?:EGP\s*)?\b(?:499|1,?299)(?:00)?\b/i,
    );
});

import {retainChat} from "../lib/domain/student-chat.ts";
test("staff applicants cannot post and blocked or reported content cannot bypass retention",()=>{
  const at="2026-11-01T00:00:00Z";
  const past=(days:number)=>Date.parse(at)+days*86400000;
  const student={id:"learner",role:"student",emailVerifiedAt:at};
  const admin={id:"admin",role:"admin"};
  const other={...student,id:"second"};
  const board=changeChat(emptyChat(),admin,{action:"resume"},"r",at);
  assert.throws(()=>changeChat(board,{...student,staffRequest:{status:"pending"}},{action:"send",text:"Test"},"a",at));
  changeChat(board,student,{action:"send",text:"Can I ask about slope?"},"one",at);
  changeChat(board,student,{action:"send",text:"Can I ask about slope?"},"retry",at);
  assert.equal(board.posts.length,1);
  changeChat(board,admin,{action:"approve",postId:"one"},"approve",at);
  changeChat(board,other,{action:"report",postId:"one",reason:"unsafe content"},"report",at);
  assert.equal(chatView(board,admin).posts[0].status,"escalated");
  assert.deepEqual(chatView(board,student).posts,[]);
  changeChat(board,other,{action:"send",text:"Question two"},"two",at);
  retainChat(board,past(8),7);
  assert.deepEqual(board.posts.map(p=>p.id),["one"]);
  retainChat(board,past(91),7);
  assert.deepEqual(board.posts,[]);
  assert.throws(()=>retainChat(board,past(91),0));
});
