import assert from "node:assert/strict";
import { test } from "node:test";
import { replacePrivateEntry } from "../features/studio/onboarding/authHistory.ts";
import {
  clearDraft,
  invitationTag,
  publicDraftTag,
  readDraft,
  saveDraft,
  type RegistrationDraft,
} from "../features/studio/onboarding/registrationDraft.ts";

const draft: RegistrationDraft = {
  invitationTag: "v1:" + "a".repeat(64),
  role: "student",
  step: 3,
  name: "Sample Student",
  email: "student@example.test",
  academicProfile: { graduationYear: 2028, satExperience: "preparing" },
  profile: { focus: ["rw"] },
  target: "1490",
  date: "",
  days: [true, false, false, false, false, true, false],
  minutes: 45,
  baseline: { source: "Official SAT", rw: "650", math: "", date: "" },
  workspace: "dynamic",
  reading: "",
  math: "",
  method: "mixed",
  explanation: "steps",
  organization: "",
  specialty: "",
};

test("registration drafts preserve partial answers and exclude private credentials and invalid state", (t) => {
  let stored: string | null = null;
  const previous = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      setItem(_key: string, value: string) { stored = value; },
      getItem() { return stored; },
      removeItem() { stored = null; },
    },
  });
  t.after(() => {
    clearDraft();
    if (previous) Object.defineProperty(globalThis, "sessionStorage", previous);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  });
  const openDraft = { ...draft, invitationTag: publicDraftTag };
  assert.equal(saveDraft(openDraft), true);
  assert.deepEqual(readDraft(), openDraft);
  assert.equal(saveDraft(draft), true);
  assert.deepEqual(readDraft(), draft);
  const partial = { ...draft, step: 2, academicProfile: { graduationYear: 20 } };
  assert.equal(saveDraft(partial), true);
  assert.deepEqual(readDraft(), partial);
  clearDraft();
  for (const change of [
    { invitation: "private" },
    { invitationTag: "private" },
    { password: "private" },
    { roleReviewed: true },
    { profile: { approved: true } },
    { academicProfile: { photo: "private" } },
    { baseline: { ...draft.baseline, token: "private" } },
  ]) {
    const invalid = { ...draft, ...change };
    assert.equal(saveDraft(invalid as RegistrationDraft), false);
    assert.equal(stored, null);
  }
  for (const change of [
    { invitationTag: undefined },
    { role: "admin" },
    { profile: { approved: true } },
    { academicProfile: { graduationYear: 20 } },
    { academicProfile: { satExperience: "other" } },
    { baseline: { ...draft.baseline, source: "unrecognized" } },
    { method: "unknown" },
    { explanation: "unknown" },
    { workspace: "unknown" },
  ]) {
    stored = JSON.stringify({ draft: { ...draft, ...change }, expires: Date.now() + 60000 });
    assert.equal(readDraft(), null);
    assert.equal(stored, null);
  }
  stored = JSON.stringify({ draft, expires: Date.now() - 1 });
  assert.equal(readDraft(), null);
  assert.equal(stored, null);
});

test("registration draft identifiers cannot redeem or substitute an invitation", async () => {
  const token = "a".repeat(64);
  const tag = await invitationTag(token);
  assert.ok(tag && !tag.includes(token));
  assert.doesNotMatch(tag, /^[a-f0-9]{64}$/);
  assert.equal(tag, await invitationTag(token));
  assert.notEqual(tag, await invitationTag("b".repeat(64)));
  assert.equal(await invitationTag(""), undefined);
});

test("clearing an authentication link also clears the router's retained URL", (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "history");
  const navigation = {
    state: { tree: ["", { children: ["", {}, "/?entry=register#invite=private"] }] },
    path: "",
    replaceState(state: unknown, _title: string, path?: string) {
      // A router carries the old route metadata forward on URL replacement.
      if (state) this.state = state as typeof this.state;
      if (path) this.path = path;
    },
  };
  Object.defineProperty(globalThis, "history", { configurable: true, value: navigation });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "history", previous);
    else Reflect.deleteProperty(globalThis, "history");
  });
  for (const entry of ["register#invite", "verify#token", "reset#token", "reset&token"]) {
    navigation.state.tree = ["", { children: ["", {}, "/?entry=" + entry + "=private"] }];
    const destination = entry.startsWith("register") ? "/?entry=register" : "/";
    replacePrivateEntry(destination);
    assert.equal(navigation.path, destination);
    assert.deepEqual(navigation.state.tree, ["", { children: ["", {}, destination] }]);
  }
});
