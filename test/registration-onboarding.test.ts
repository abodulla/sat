import test from "node:test";
import assert from "node:assert/strict";
import { studentOnboardingWorkspace } from "../lib/domain/registration-onboarding.ts";
import { normalizeStudentProfile } from "../lib/domain/account-profile.ts";
import { parseImport } from "../lib/domain/backups.ts";
import { parseReportedSatBaseline } from "../lib/domain/reported-sat-baseline.ts";
import { proposeStudyPlan } from "../lib/domain/study-planning.ts";
import { totalsByCategory } from "../lib/domain/analytics.ts";
import { persistRegistration } from "../lib/server/auth/registration.ts";
import type { Account } from "../lib/server/auth/accounts.ts";

const input = { target: 1350, targetDate: "2090-03-10", weekdayMinutes: [0,45,45,45,45,45,45] };
test("valid onboarding creates genuine preferences without fabricated performance", () => {
  const workspace = studentOnboardingWorkspace(input, "Learner");
  assert.ok(workspace);
  assert.equal(workspace.name, "Learner");
  assert.equal(workspace.target, 1350);
  assert.deepEqual(workspace.studyPreferences, { weekdayMinutes: input.weekdayMinutes, targetDate: input.targetDate });
  assert.deepEqual(workspace.tests, []);
  assert.deepEqual(workspace.practices, []);
  assert.deepEqual(workspace.tasks, []);
  assert.notEqual(workspace.studyPreferences?.weekdayMinutes, input.weekdayMinutes);
  assert.ok(studentOnboardingWorkspace({ target: 1500, weekdayMinutes: [15,0,0,0,0,0,0] }, "Learner"));
});
test("onboarding rejects arbitrary workspace data and malformed preferences", () => {
  for (const value of [null, [], {}, {...input, target: "1350"}, {...input, target: 1355}, {...input, target: 1610}, {...input, target: 390}, {...input, weekdayMinutes: [0,30]}, {...input, weekdayMinutes: [0,0,0,0,0,0,0]}, {...input, weekdayMinutes: [181,0,0,0,0,0,0]}, {...input, weekdayMinutes: [30.5,0,0,0,0,0,0]}, {...input, targetDate: "2001-01-01"}, {...input, targetDate: "2090-02-30"}, {...input, targetDate: "invalid"}, {...input, tests: [{ score: 1600 }]}, {...input, role: "admin"}]) {
    assert.equal(studentOnboardingWorkspace(value, "Learner"), null);
  }
});
test("initial workspace is persisted before email claim and never replaces an existing workspace", async () => {
  const values = new Map<string, unknown>();
  const writes: string[] = [];
  const store = {
    async get<T>(key: string) { return (values.get(key) as T | undefined) ?? null; },
    async setIfAbsent(key: string, value: unknown) {
      if (values.has(key)) return false;
      writes.push(key);
      values.set(key, value);
      return true;
    },
  };
  const account: Account = { id: "new-account", name: "Learner", email: "learner@example.test", passwordHash: "test-hash", createdAt: "2026-01-01T00:00:00Z", role: "student", emailVerificationRequired: true };
  const workspace = studentOnboardingWorkspace(input, account.name)!;
  assert.equal(await persistRegistration(store, "email:test", account, workspace), true);
  assert.deepEqual(writes, ["user:new-account","workspace:new-account","email:test"]);
  assert.deepEqual(values.get("workspace:new-account"), workspace);
  assert.equal(await persistRegistration(store, "email:test", {...account, id: "other"}, {...workspace, target: 1600}), false);
  assert.equal(values.has("workspace:other"), false);
  assert.equal((values.get("workspace:new-account") as typeof workspace).target, 1350);
});

test("optional academic background is preserved by registration and workspace normalization", () => {
  const workspace = studentOnboardingWorkspace({
    ...input, graduationYear: 2028, satExperience: "previously-tested",
  }, "Learner");
  assert.ok(workspace);
  assert.deepEqual(workspace.studentProfile, {
    graduationYear: 2028, satExperience: "previously-tested",
  });
  assert.deepEqual(parseImport(workspace).studentProfile, workspace.studentProfile);
  assert.deepEqual(workspace.tests, []);
  assert.deepEqual(workspace.practices, []);
  assert.equal(studentOnboardingWorkspace(input, "Learner")?.studentProfile, undefined);
  for (const experience of ["new", "preparing", "previously-tested"]) {
    assert.equal(studentOnboardingWorkspace({ ...input, satExperience: experience }, "Learner")?.studentProfile?.satExperience, experience);
  }
});

test("registration rejects invalid academic values and never accepts an injected profile", () => {
  for (const extra of [
    { graduationYear: "2028" }, { graduationYear: 2028.5 },
    { graduationYear: 1999 }, { graduationYear: 2101 },
    { satExperience: "admin" }, { satExperience: null },
    { studentProfile: { location: "Injected" } },
  ]) {
    assert.equal(studentOnboardingWorkspace({ ...input, ...extra }, "Learner"), null);
  }
  assert.deepEqual(normalizeStudentProfile({
    location: " Cairo ", graduationYear: 2028, satExperience: "new",
  }), { studentProfile: { location: "Cairo", graduationYear: 2028, satExperience: "new" } });
  assert.deepEqual(normalizeStudentProfile({
    graduationYear: "2028", satExperience: "unknown",
  }), {});
});

const baseline = { date: "2025-06-07", rw: 540, math: 620, source: "Bluebook practice" } as const;
test("onboarding records only an explicitly supplied SAT baseline and uses it in plan preview", () => {
  const workspace = studentOnboardingWorkspace({ ...input, reportedBaseline: baseline }, "Learner");
  assert.ok(workspace);
  assert.equal(workspace.tests.length, 1);
  const result = workspace.tests[0];
  assert.equal(result.rw, 540);
  assert.equal(result.math, 620);
  assert.equal(result.source, "Self-reported: Bluebook practice");
  assert.match(result.notes, /not independently verified/);
  assert.deepEqual(workspace.practices, []);
  assert.deepEqual(workspace.tasks, []);
  assert.deepEqual(parseImport(workspace).tests, workspace.tests);
  assert.ok(Object.values(totalsByCategory(workspace)).every(stat => stat.wrong === 0 && stat.seen === 0));
  const proposal = proposeStudyPlan(workspace, [], "2025-06-08");
  assert.equal(proposal.recordedScore, 1160);
  assert.equal(proposal.scoreGap, 190);
  assert.ok(proposal.tasks.length > 0);
  assert.deepEqual(workspace.tasks, [], "Preview must not apply a schedule.");
});

test("reported SAT baseline rejects malformed scores, dates, sources and arbitrary history", () => {
  assert.deepEqual(parseReportedSatBaseline(baseline, "2025-06-08"), baseline);
  for (const value of [
    { ...baseline, rw: "540" }, { ...baseline, math: 625 }, { ...baseline, math: 810 },
    { ...baseline, date: "2025-02-30" }, { ...baseline, date: "2025-06-09" },
    { ...baseline, date: "1999-12-31" }, { ...baseline, source: "Verified by SAT Studio" },
    { ...baseline, mistakes: { Algebra: 20 } }, { ...baseline, id: "injected" },
    null, [], {},
  ]) assert.equal(parseReportedSatBaseline(value, "2025-06-08"), null);
  assert.equal(studentOnboardingWorkspace({ ...input, reportedBaseline: { ...baseline, rw: 1000 } }, "Learner"), null);
  assert.equal(studentOnboardingWorkspace({ ...input, reportedBaseline: null }, "Learner"), null);
  assert.deepEqual(studentOnboardingWorkspace(input, "Learner")?.tests, []);
});

test("student onboarding permits only profile-sized JPEG data URLs", () => {
  const photo = "data:image/jpeg;base64,/9j/AAAA";
  assert.equal(studentOnboardingWorkspace({...input,photo},"Learner")?.studentProfile?.photo,photo);
  for(const invalid of [null,"https://example.test/photo.jpg","data:image/svg+xml,<svg/>",photo+"A".repeat(28_000)]){
    assert.equal(studentOnboardingWorkspace({...input,photo:invalid},"Learner"),null);
  }
});
