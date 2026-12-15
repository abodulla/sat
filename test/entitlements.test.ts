import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import {
  appearanceFeature,
  appearanceFromPreferences,
  appearancePreferencePatch,
  type AppearanceControls,
} from "../lib/domain/appearance-preferences.ts";
import { PLAN_ROLES } from "../lib/domain/entitlements.ts";
import { createEntitlementService } from "../lib/server/entitlements/engine.ts";
import { LocalFileStore } from "../lib/server/storage/local-file.ts";
import type { AccountRole } from "../lib/roles.ts";

const admin = { id: "admin-id", role: "admin" } as const;
const student = { id: "student-id", role: "student" } as const;
const parent = { id: "parent-id", role: "parent" } as const;

async function fixture(context: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "sat-commercial-test-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const store = new LocalFileStore(directory);
  let time = Date.UTC(2026, 0, 31, 23, 59);
  const roles = new Map<string, AccountRole>([
    [admin.id, "admin"],
    [student.id, "student"],
    [parent.id, "parent"],
  ]);
  const lookup = async (id: string) => {
    const role = roles.get(id);
    return role ? { id, role } : null;
  };
  const service = createEntitlementService(store, lookup, () => time);
  const another = createEntitlementService(
    new LocalFileStore(directory),
    lookup,
    () => time,
  );
  return {
    service,
    store,
    roles,
    another,
    setTime: (value: number) => {
      time = value;
    },
  };
}

const standardPlan = {
  action: "publish-plan",
  expectedRevision: 0,
  planId: "student-pass",
  name: "Test student pass",
  description: "Isolated entitlement fixture",
  active: true,
  durationDays: 3,
  roles: ["student"],
  benefits: {
    "workspace.dynamic": { enabled: false },
    "ai.tutoring": { enabled: true, limit: { count: 2, window: "assignment" } },
    "personalization.colors": { enabled: true },
    "personalization.shapes": { enabled: false },
    "personalization.animations": { enabled: false },
    "personalization.dashboard": { enabled: false },
  },
  reason: "Fixture configuration",
};

function assign(
  expectedRevision = 0,
  planVersion = 1,
  accountId: string = student.id,
) {
  return {
    accountId,
    expectedRevision,
    planVersion,
    action: "assign-plan",
    planId: standardPlan.planId,
    source: "manual",
    reason: "Fixture assignment",
  };
}

test("empty migration preserves existing features for each authorized role", async (context) => {
  const { service, store } = await fixture(context);
  for (const role of [...PLAN_ROLES, "admin"] as const) {
    const actor = { id: role, role };
    const snapshot = await service.snapshot(actor);
    assert.equal(snapshot.workspaces.ai, role === "student");
    assert.equal(snapshot.workspaces.dynamic, role === "student");
    assert.equal(
      snapshot.features["ai.tutoring"].allowed,
      ["student", "instructor"].includes(role),
    );
    assert.equal(
      snapshot.features["reports.detailed"].allowed,
      role !== "admin",
    );
    assert.equal(
      snapshot.features["personalization.colors"].allowed,
      role === "student",
    );
    assert.equal(snapshot.activePlan, null);
  }
  assert.equal(await store.get("commercial:v1:catalog"), null);
  assert.equal(await store.get("commercial:v1:account:student"), null);
});

test("role and scope checks precede commercial access, with revision and input validation", async (context) => {
  const { service, roles } = await fixture(context);
  await assert.rejects(service.saveCatalog(student, standardPlan), {
    status: 403,
    code: "role_forbidden",
  });
  await assert.rejects(
    service.saveCatalog(admin, { ...standardPlan, roles: ["admin"] }),
    { status: 400 },
  );
  await assert.rejects(
    service.saveCatalog(admin, {
      ...standardPlan,
      benefits: { "unknown.feature": { enabled: true } },
    }),
    { status: 400 },
  );
  await assert.rejects(
    service.saveCatalog(admin, {
      ...standardPlan,
      benefits: {
        "workspace.ai": { enabled: true, limit: { count: 1, window: "day" } },
      },
    }),
    { status: 400 },
  );
  await service.saveCatalog(admin, standardPlan);
  await assert.rejects(service.saveCatalog(admin, standardPlan), {
    status: 409,
  });
  await assert.rejects(service.updateAccount(admin, assign(0, 1, parent.id)), {
    status: 400,
  });
  await assert.rejects(service.updateAccount(student, assign()), {
    status: 403,
  });
  await assert.rejects(
    service.require(parent, "reports.detailed", { scopeAllowed: false }),
    { status: 403, code: "scope_forbidden" },
  );
  await service.updateAccount(admin, assign());
  roles.set(student.id, "parent");
  const switched = { ...student, role: "parent" } as const;
  assert.equal((await service.snapshot(switched)).activePlan, null);
  await assert.rejects(service.require(switched, "ai.tutoring"), {
    status: 403,
    code: "role_forbidden",
  });
});

test("concurrent reservations spend at most the allowance across storage instances", async (context) => {
  const { service, another } = await fixture(context);
  await service.saveCatalog(admin, standardPlan);
  const saved = await service.updateAccount(admin, assign());
  assert.equal(saved.record.revision, 1);
  assert.equal(saved.history[0].status, "active");
  assert.equal(saved.access.activePlan?.planVersion, 1);
  const results = await Promise.allSettled(
    Array.from({ length: 12 }, (_, index) =>
      (index % 2 ? service : another).require(student, "ai.tutoring", {
        consume: true,
      }),
    ),
  );
  assert.equal(
    results.filter((result) => result.status === "fulfilled").length,
    2,
  );
  for (const result of results) {
    if (result.status === "rejected")
      assert.equal(result.reason.code, "usage_limit");
  }
  const { features } = await another.snapshot(student);
  assert.equal(features["ai.tutoring"].usage?.remaining, 0);
  assert.equal(
    (await another.snapshot({ ...student, id: "student-other" })).features[
      "ai.tutoring"
    ].usage,
    null,
  );
});

test("daily and monthly allowances reset at UTC boundaries", async (context) => {
  const { service, setTime } = await fixture(context);
  await service.saveCatalog(admin, {
    action: "set-baseline",
    expectedRevision: 0,
    reason: "Limit fixture",
    role: "student",
    benefits: {
      "ai.tutoring": { enabled: true, limit: { count: 1, window: "day" } },
      "ai.explanations": {
        enabled: true,
        limit: { count: 1, window: "month" },
      },
    },
  });
  await service.require(student, "ai.tutoring", { consume: true });
  await service.require(student, "ai.explanations", { consume: true });
  assert.equal(
    (await service.snapshot(student)).features["ai.explanations"].usage
      ?.resetsAt,
    "2026-02-01T00:00:00.000Z",
  );
  await assert.rejects(service.require(student, "ai.tutoring"), {
    status: 429,
  });
  setTime(Date.UTC(2026, 1, 1));
  assert.equal(
    (await service.snapshot(student)).features["ai.tutoring"].usage?.remaining,
    1,
  );
  assert.equal(
    (await service.snapshot(student)).features["ai.explanations"].usage
      ?.remaining,
    1,
  );
});

test("passing between versions preserves history, learning data and hidden preferences", async (context) => {
  const { service, another, store, setTime } = await fixture(context);
  await store.set("workspace:student-id", {
    scores: [1250],
    attempts: ["prior-attempt"],
  });
  await service.saveCatalog(admin, {
    expectedRevision: 0,
    action: "set-baseline",
    role: "student",
    benefits: { "personalization.colors": { enabled: false } },
    reason: "Restrict baseline color access",
  });
  await assert.rejects(
    service.savePreferences(student, {
      expectedRevision: 0,
      preferences: { accentColor: "#FFFFFF" },
    }),
    { status: 403 },
  );
  await service.saveCatalog(admin, { ...standardPlan, expectedRevision: 1 });
  await service.updateAccount(admin, assign());
  await service.savePreferences(student, {
    expectedRevision: 0,
    preferences: { accentColor: "#ABCDEF" },
  });
  await assert.rejects(
    another.savePreferences(student, {
      expectedRevision: 0,
      preferences: { accentColor: "#000000" },
    }),
    { status: 409 },
  );
  await service.saveCatalog(admin, {
    ...standardPlan,
    expectedRevision: 2,
    benefits: { "personalization.colors": { enabled: false } },
  });
  assert.equal((await service.snapshot(student)).activePlan?.planVersion, 1);
  assert.equal(
    (await service.snapshot(student)).preferences.values.accentColor,
    "#abcdef",
  );
  await service.updateAccount(admin, assign(1, 2));
  const view = await service.plan(student);
  assert.deepEqual(
    view.history.map(({ status }) => status),
    ["active", "ended"],
  );
  assert.equal(view.access.preferences.values.accentColor, undefined);
  const expiry = Date.parse(view.access.activePlan!.endsAt);
  setTime(expiry);
  const expired = await service.plan(student);
  assert.equal(expired.access.activePlan, null);
  assert.equal(expired.history[0].status, "expired");
  assert.deepEqual(expired.access.workspaces, { ai: true, dynamic: true });
  assert.deepEqual(await store.get("workspace:student-id"), {
    scores: [1250],
    attempts: ["prior-attempt"],
  });
  await service.updateAccount(admin, {
    accountId: student.id,
    expectedRevision: 2,
    action: "grant-feature",
    feature: "personalization.colors",
    durationDays: 1,
    reason: "Owner approved fixture",
  });
  assert.equal(
    (await another.snapshot(student)).preferences.values.accentColor,
    "#abcdef",
  );
  const adminView = await service.adminAccount(admin, student.id);
  assert.equal(Object.hasOwn(adminView.access, "preferences"), false);
  assert.equal(Object.hasOwn(adminView.record, "preferences"), false);
  const grantId = adminView.record.grants[0].id;
  await service.updateAccount(admin, {
    accountId: student.id,
    expectedRevision: 3,
    action: "revoke-grant",
    grantId,
    reason: "Fixture revoked",
  });
  assert.equal(
    (await service.snapshot(student)).preferences.values.accentColor,
    undefined,
  );
  assert.equal(
    (await service.adminAccount(admin, student.id)).record.audit.length,
    4,
  );
});

test("deactivating a plan blocks future assignments and keeps previously issued benefits", async (context) => {
  const { service } = await fixture(context);
  await service.saveCatalog(admin, standardPlan);
  await service.updateAccount(admin, assign());
  await service.saveCatalog(admin, {
    action: "set-availability",
    expectedRevision: 1,
    reason: "Paused",
    planId: standardPlan.planId,
    active: false,
  });
  const view = await service.plan(student);
  assert.equal(view.access.activePlan?.planVersion, 1);
  assert.deepEqual(view.plans, []);
  await assert.rejects(service.updateAccount(admin, assign(1)), {
    status: 400,
  });
});

test("platform suspension takes precedence over plans and grants and preserves their history", async (context) => {
  const { service } = await fixture(context);
  await service.saveCatalog(admin, standardPlan);
  await service.updateAccount(admin, assign());
  await service.updateAccount(admin, {
    accountId: student.id,
    expectedRevision: 1,
    action: "grant-feature",
    feature: "workspace.dynamic",
    durationDays: 2,
    reason: "Approved fixture grant",
  });
  assert.equal(
    (await service.snapshot(student)).features["workspace.dynamic"].source,
    "grant",
  );
  const suspension = {
    action: "set-feature-availability",
    feature: "workspace.dynamic",
    expectedRevision: 1,
    enabled: false,
    reason: "Fixture suspension",
  };
  await service.saveCatalog(admin, suspension);
  await assert.rejects(service.require(student, "workspace.dynamic"), {
    status: 403,
    code: "feature_unavailable",
  });
  await service.saveCatalog(admin, {
    ...suspension,
    expectedRevision: 2,
    enabled: true,
  });
  assert.equal(
    (await service.snapshot(student)).features["workspace.dynamic"].source,
    "grant",
  );
  assert.equal(
    (await service.adminAccount(admin, student.id)).record.grants.length,
    1,
  );
});

const defaults: AppearanceControls = {
  accent: "default",
  customColor: "#4055df",
  motion: "default",
  speed: "default",
  cards: "default",
  buttons: "default",
  radius: null,
  shadows: "default",
  effects: "default",
  dashboard: "default",
  sidebar: "default",
  chartPalette: "default",
  chartStyle: "default",
};

test("appearance controls round trip through a single revision and preserve hidden settings through a downgrade", async (context) => {
  const { service, another } = await fixture(context);
  await service.saveCatalog(admin, {
    ...standardPlan,
    benefits: {
      "personalization.colors": { enabled: true },
      "personalization.shapes": { enabled: true },
      "personalization.animations": { enabled: true },
      "personalization.dashboard": { enabled: true },
    },
  });
  await service.updateAccount(admin, assign());
  const draft: AppearanceControls = {
    accent: "custom",
    customColor: "#abcdef",
    motion: "off",
    speed: "slow",
    cards: "square",
    buttons: "pill",
    radius: 0,
    shadows: "raised",
    effects: "plain",
    dashboard: "study",
    sidebar: "collapsed",
    chartPalette: "high-contrast",
    chartStyle: "points",
  };
  const saved = await service.savePreferences(student, {
    expectedRevision: 0,
    preferences: appearancePreferencePatch(defaults, draft),
  });
  assert.equal(saved.revision, 1);
  assert.deepEqual(appearanceFromPreferences(saved.values, defaults), draft);
  assert.deepEqual(appearancePreferencePatch(draft, draft), {});
  await service.saveCatalog(admin, { ...standardPlan, expectedRevision: 1 });
  await service.updateAccount(admin, assign(1, 2));
  const limited = (await another.snapshot(student)).preferences;
  const visible = appearanceFromPreferences(limited.values, defaults);
  assert.deepEqual(visible, {
    ...defaults,
    accent: "custom",
    customColor: "#abcdef",
    chartPalette: "high-contrast",
  });
  for (const key of Object.keys(draft) as (keyof AppearanceControls)[]) {
    assert.equal(
      visible[key] === draft[key],
      appearanceFeature(key) === "personalization.colors",
    );
  }
  const reset = appearancePreferencePatch(visible, defaults);
  assert.deepEqual(reset, {
    accent: null,
    accentColor: null,
    chartPalette: null,
  });
  await another.savePreferences(student, {
    expectedRevision: limited.revision,
    preferences: reset,
  });
  await service.saveCatalog(admin, {
    ...standardPlan,
    expectedRevision: 2,
    benefits: {
      ...standardPlan.benefits,
      "personalization.shapes": { enabled: true },
      "personalization.animations": { enabled: true },
      "personalization.dashboard": { enabled: true },
    },
  });
  await service.updateAccount(admin, assign(2, 3));
  const restored = (await service.snapshot(student)).preferences;
  assert.equal(restored.revision, 2);
  assert.deepEqual(appearanceFromPreferences(restored.values, defaults), {
    ...draft,
    accent: "default",
    customColor: defaults.customColor,
    chartPalette: "default",
  });
});

test("invalid, unauthorized or mixed appearance patches cannot partially update preferences", async (context) => {
  const { service } = await fixture(context);
  await service.saveCatalog(admin, standardPlan);
  await service.updateAccount(admin, assign());
  for (const invalid of [
    { radius: -1 },
    { radius: 33 },
    { radius: 0.5 },
    { radius: "5" },
    { buttons: "circle" },
    { motion: ["off"] },
    { effects: "default" },
    { chartPalette: "custom" },
    { unregistered: null },
  ]) {
    await assert.rejects(
      service.savePreferences(student, {
        expectedRevision: 0,
        preferences: { accent: "forest", ...invalid },
      }),
      { status: 400 },
    );
  }
  for (const restricted of [
    { radius: 32 },
    { motion: "off" },
    { sidebar: "collapsed" },
  ])
    await assert.rejects(
      service.savePreferences(student, {
        expectedRevision: 0,
        preferences: { accent: "forest", ...restricted },
      }),
      { status: 403 },
    );
  assert.deepEqual((await service.snapshot(student)).preferences, {
    revision: 0,
    values: {},
  });
});

test("an existing Phase 3 appearance revision is adopted once and cannot reappear after reset", async (context) => {
  const { store, service, another } = await fixture(context);
  const original = {
    workspaceAppearance: {
      revision: 7,
      appearance: {
        ...defaults,
        radius: 24,
        buttons: "pill",
        accent: "custom",
        customColor: "#345678",
      },
    },
  };
  await store.set("user:" + student.id, original);
  const access = await service.snapshot(student);
  assert.equal(access.preferences.revision, 7);
  assert.deepEqual(
    appearanceFromPreferences(access.preferences.values, defaults),
    original.workspaceAppearance.appearance,
  );
  await service.saveCatalog(admin, standardPlan);
  await service.updateAccount(admin, assign());
  const reduced = (await service.snapshot(student)).preferences;
  assert.equal(reduced.values.radius, undefined);
  assert.equal(reduced.values.accentColor, "#345678");
  await assert.rejects(
    service.savePreferences(student, {
      expectedRevision: 0,
      preferences: { accent: "rose" },
    }),
    { status: 409 },
  );
  await service.savePreferences(student, {
    expectedRevision: 7,
    preferences: { accent: null, accentColor: null },
  });
  const next = (await another.snapshot(student)).preferences;
  assert.equal(next.revision, 8);
  assert.deepEqual(next.values, {});
  assert.deepEqual(await store.get("user:" + student.id), original);
});
