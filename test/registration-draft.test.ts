import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clearDraft,
  readDraft,
  saveDraft,
  type RegistrationDraft,
} from "../features/studio/onboarding/registrationDraft.ts";

const draft: RegistrationDraft = {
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
  assert.equal(saveDraft(draft), true);
  assert.deepEqual(readDraft(), draft);
  const partial = { ...draft, step: 2, academicProfile: { graduationYear: 20 } };
  assert.equal(saveDraft(partial), true);
  assert.deepEqual(readDraft(), partial);
  clearDraft();
  for (const change of [
    { invitation: "private" },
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
