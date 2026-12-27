import test from "node:test";
import assert from "node:assert/strict";
import { licensePlanning } from "../lib/server/entitlements/licensing.ts";
import { createEntitlementService } from "../lib/server/entitlements/engine.ts";
import {
  billingFixture,
  student,
  plan,
  administrator,
  checkoutInput,
  MemoryBillingStore,
} from "./billing-fixture.ts";

const admin = { id: administrator.id, role: "admin" } as const;
const learner = { id: student.id, role: "student" } as const;
const allowed = async () => true;
const reason = "Fixture verification";

test("AD14 immutable tiers expire at the exclusive boundary without removing grants, accommodations or coursework", async () => {
  const store = new MemoryBillingStore();
  let now = Date.UTC(2027, 1, 28);
  const service = createEntitlementService(
    store,
    async (id) => (id === admin.id ? admin : learner),
    () => now,
  );
  const profile = { extendedPracticeTime: true },
    course = { id: "active-exam", responses: [2, 1] };
  await store.set("user:" + learner.id, profile);
  await store.set("workspace:" + learner.id, course);
  const benefits = {
    action: "publish-plan",
    reason,
    planId: "practice",
    name: "Practice",
    description: "Tier exercise",
    active: true,
    roles: ["student"],
    durationDays: 1,
    benefits: {},
    expectedRevision: 0,
  };
  const allowances = { tutor: 9, agent: 11, coach: 3 };
  await assert.rejects(
    service.saveCatalog(admin, {
      ...benefits,
      tier: "Pro",
      allowances: { ...allowances, coach: -5 },
    }),
    { status: 400 },
  );
  await service.saveCatalog(admin, { ...benefits, tier: "Plus", allowances });
  const assignment = {
    accountId: learner.id,
    expectedRevision: 0,
    reason,
    action: "assign-plan",
    source: "manual",
    planId: "practice",
    planVersion: 1,
  };
  const view = await service.updateAccount(admin, assignment);
  assert.equal(view.access.activePlan?.tier, "Plus");
  await service.saveCatalog(admin, {
    ...benefits,
    expectedRevision: 1,
    tier: "Pro",
    allowances: { ...allowances, coach: 21 },
  });
  await service.updateAccount(admin, {
    accountId: learner.id,
    expectedRevision: 1,
    reason,
    action: "grant-feature",
    feature: "ai.explanations",
    durationDays: 2,
  });
  now += 86400000 - 1;
  assert.deepEqual(
    (await service.snapshot(learner)).activePlan?.allowances,
    allowances,
  );
  now++;
  const expired = await service.adminAccount(admin, learner.id);
  assert.equal(expired.access.activePlan, null);
  assert.equal(expired.history[0].status, "expired");
  assert.equal(expired.access.features["ai.explanations"].source, "grant");
  assert.deepEqual(await store.get("user:" + learner.id), profile);
  assert.deepEqual(await store.get("workspace:" + learner.id), course);
});

test("AD15 duplicate and delayed callbacks preserve one matched receipt and payment period, including refunds", async () => {
  const fixture = billingFixture();
  await fixture.setup();
  const { order } = await fixture.service.checkout(student, checkoutInput());
  const read = async () =>
    (await fixture.service.order(student, order.id)).order;
  assert.equal((await read()).receipt, null);
  const paid = fixture.paid(order.id);
  await Promise.all([fixture.callback(paid), fixture.callback(paid)]);
  const first = await read();
  assert.equal(first.receipt?.grossCents, order.amountCents);
  await fixture.callback({ ...paid, success: false });
  const { orders } = await fixture.service.adminOverview(administrator);
  assert.deepEqual(orders[0].receipt, first.receipt);
  assert.deepEqual(orders[0].pass, first.pass);
  Object.assign(paid, { is_refunded: true, refunded_amount_cents: 500 });
  await fixture.callback(paid);
  assert.equal((await read()).receipt?.netCents, order.amountCents - 500);
  Object.assign(paid, { refunded_amount_cents: order.amountCents });
  await fixture.callback(paid);
  assert.equal((await read()).receipt?.netCents, 0);
  assert.equal((await read()).pass?.state, "revoked");
});

test("X11 private offers use the union of existing coverage through leap day and never change pricing", async () => {
  const store = new MemoryBillingStore();
  const offer = {
    tier: "Plus",
    days: 7,
    firstCents: 5000,
    additionalCents: 50,
  };
  const scenario = {
    start: "2028-02-28",
    members: [
      { personalUntil: "2028-02-29", sponsoredUntil: "2028-03-01" },
      { personalUntil: "2028-02-25" },
    ],
    offers: [offer, { ...offer, tier: "Pro", days: 1 }],
  };
  const input = { action: "compare", expectedRevision: 0, reason, scenario };
  const save = (data: Record<string, unknown>) =>
    licensePlanning(store, admin, allowed, allowed, data);
  await assert.rejects(
    save({ ...input, scenario: { ...scenario, start: "2027-02-29" } }),
    { status: 400 },
  );
  const {
    comparisons: [a, b],
  } = await save(input);
  assert.deepEqual(
    [a.overlapDays, a.newDays, a.totalCents, a.endsAt],
    [2, 12, 5050, "2028-03-06"],
  );
  assert.deepEqual([b.fullyCovered, b.newDays], [1, 1]);
  assert.deepEqual(store.writes, ["commercial:v1:planning"]);
});

test("X12 monthly center estimates replace prior counts and cannot purchase or allocate on retries or loss of authority", async () => {
  const store = new MemoryBillingStore();
  const first = {
    action: "estimate",
    expectedRevision: 0,
    reason,
    centerId: learner.id,
    period: "2027-04",
    seats: 10,
  };
  const save = (data: Record<string, unknown>) =>
    licensePlanning(store, admin, allowed, allowed, data);
  await assert.rejects(
    licensePlanning(store, admin, allowed, async () => false, first),
    { status: 403 },
  );
  await assert.rejects(
    licensePlanning(store, learner, allowed, allowed, first),
    { status: 403 },
  );
  await assert.rejects(
    licensePlanning(store, admin, async () => false, allowed, first),
    { status: 400 },
  );
  const race = await Promise.allSettled([save(first), save(first)]);
  assert.equal(race.filter((row) => row.status === "fulfilled").length, 1);
  await save({ ...first, expectedRevision: 1, seats: 5 });
  await save({ ...first, expectedRevision: 2, centerId: admin.id });
  await save({ ...first, expectedRevision: 3, period: "2027-05", seats: 1 });
  assert.deepEqual(
    (await licensePlanning(store, admin, allowed, allowed)).periods,
    [
      { period: "2027-04", centers: 2, seats: 15 },
      { period: "2027-05", centers: 1, seats: 1 },
    ],
  );
  assert.ok(store.writes.every((key) => key === "commercial:v1:planning"));
});

test("AD15 a delayed failed inquiry cannot suspend a concurrent verified payment", async () => {
  const fixture = billingFixture();
  await fixture.setup();
  const { order } = await fixture.service.checkout(student, checkoutInput());
  const paid = fixture.paid(order.id);
  const original = fixture.store.setIfAbsent.bind(fixture.store);
  let release = () => {},
    ready = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const attempted = new Promise<void>((resolve) => {
    ready = resolve;
  });
  let blocked = false;
  fixture.store.setIfAbsent = async (key, value) => {
    if (!blocked && key.endsWith("paymob-transaction:" + paid.id)) {
      blocked = true;
      ready();
      await gate;
    }
    return original(key, value);
  };
  fixture.state.failInquiry = true;
  const failed = assert.rejects(fixture.callback(paid), { status: 503 });
  await attempted;
  fixture.state.failInquiry = false;
  const confirmed = await fixture.callback(paid);
  release();
  await failed;
  assert.deepEqual(await fixture.stored(order.id), confirmed);
});

test("Q09 a lost grant during a conditional-write retry cannot change the account", async () => {
  const store = new MemoryBillingStore();
  let authorized = true;
  const service = createEntitlementService(
    store,
    async (id) => (id === admin.id ? (authorized ? admin : null) : learner),
  );
  const action = {
    action: "grant-feature",
    feature: "ai.tutoring",
    accountId: learner.id,
    expectedRevision: 0,
    durationDays: 1,
    reason,
  };
  const issued = await service.updateAccount(admin, action);
  let attempts = 0;
  store.compareAndSet = async () => {
    attempts++;
    authorized = false;
    return false;
  };
  await assert.rejects(
    service.updateAccount(admin, {
      ...action,
      action: "revoke-grant",
      expectedRevision: 1,
      grantId: issued.record.grants[0].id,
    }),
    { status: 403, code: "role_forbidden" },
  );
  assert.equal(attempts, 1);
  authorized = true;
  const after = await service.adminAccount(admin, learner.id);
  assert.deepEqual(after.record, issued.record);
});

test("Q09 stale billing authority cannot publish edits or read private orders", async () => {
  const { accounts, service, setup } = billingFixture();
  await setup();
  const before = await service.adminPlans(administrator);
  accounts.delete(administrator.id);
  await assert.rejects(
    service.savePlan(administrator, before.revision, { ...plan, active: false }),
    { status: 403 },
  );
  await assert.rejects(service.adminPlans(administrator), { status: 403 });
  await assert.rejects(service.adminOverview(administrator), { status: 403 });
  accounts.set(administrator.id, administrator);
  assert.deepEqual(await service.adminPlans(administrator), before);
});
