import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const commercial = "/api/admin/commercial",
  planning = commercial + "/licensing",
  account = commercial + "/account";
const learner = "91111111-1111-4111-8111-111111111111";
const reason = "Private fixture revision";

export async function api({
  call,
  ids,
  values,
  storagePrefix,
  base,
  revokeDuring,
  paymobFixture: provider,
}) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  assert.equal(new URL(provider.origin).hostname, "127.0.0.1");
  const put = (path, body, status = 200) =>
    call("admin", path, body, status, "PUT");
  const seed = (key, value) =>
    values.set(storagePrefix + key, JSON.stringify(value));
  const plan = {
    id: "studio-pass",
    name: "Studio pass",
    description: "Isolated receipt test",
    amountCents: 8799,
    durationDays: 30,
    active: true,
    features: ["Detailed review"],
    entitlements: { tutor: 21, agent: 5, coach: 2 },
  };
  const path = "/api/admin/billing/plans";
  const save = { expectedRevision: 0, plan };
  await call("admin", path, save, 409, "POST", {
    "x-sat-account": ids.reviewer,
  });
  await revokeDuring("billing:v1:catalog", () =>
    call("reviewer", path, save, 403),
  );
  assert.equal((await call("admin", path)).revision, 0);
  const catalog = await call("admin", path, {
    expectedRevision: 0,
    plan,
  });
  assert.equal(catalog.configuration.mode, "test");
  const checkout = {
    catalogRevision: catalog.revision,
    planId: plan.id,
    requestKey: randomUUID(),
    billing: {
      firstName: "Fixture",
      lastName: "Learner",
      phoneNumber: "+201000000001",
    },
  };
  const { order } = await call("student", "/api/billing/checkout", checkout);
  const read = async () =>
    (await call("student", "/api/billing/orders/" + order.id)).order;
  await provider.callback(
    base,
    provider.transaction(order.id, { success: false }),
  );
  assert.equal((await read()).receipt, null);
  const tx = provider.transaction(order.id);
  await Promise.all([provider.callback(base, tx), provider.callback(base, tx)]);
  const paid = await read();
  await revokeDuring("billing:v1:recent-orders", () =>
    call("reviewer", "/api/admin/billing", undefined, 403),
  );
  assert.equal(paid.pass.active, false);
  assert.equal(paid.receipt.netCents, 8799);
  await provider.callback(base, { ...tx, pending: true, success: false });
  await call(
    "student",
    "/api/admin/billing/reconcile",
    { orderId: order.id },
    403,
  );
  const { order: verified } = await call(
    "admin",
    "/api/admin/billing/reconcile",
    { orderId: order.id, transactionId: String(tx.id) },
  );
  assert.deepEqual(verified.receipt, paid.receipt);
  assert.deepEqual(verified.pass, paid.pass);
  assert.equal(verified.transactions.length, 2);
  const partial = { ...tx, is_refunded: true, refunded_amount_cents: 999 };
  provider.transactions.set(String(tx.id), partial);
  await provider.callback(base, partial);
  assert.equal((await read()).receipt.netCents, 7800);

  // A separate beneficiary has a pre-existing family pass and a classroom seat.
  // No test order or provider event can create live access.
  const now = Date.now(),
    createdAt = new Date(now - 1e4).toISOString();
  const teacher = randomUUID(),
    room = randomUUID(),
    grant = randomUUID(),
    familyId = "sat_" + "c".repeat(40);
  const profile = {
    id: learner,
    name: "Covered student",
    role: "student",
    extendedPracticeTime: true,
    createdAt,
  };
  const coursework = { revision: 8, tasks: [{ title: "Classroom deadline" }] };
  seed("user:" + learner, profile);
  seed("workspace:" + learner, coursework);
  seed("user:" + teacher, {
    id: teacher,
    role: "instructor",
    name: "Instructor",
    createdAt,
  });
  seed("consent-links:v1:center:" + teacher, [
    { actorId: ids.center, status: "approved", requestedAt: createdAt },
  ]);
  seed("academy-room:" + room, {
    id: room,
    teacherId: teacher,
    centerManagement: {
      centerId: ids.center,
      status: "active",
      revision: grant,
      scopes: ["enrollment"],
    },
    members: [
      {
        id: learner,
        joinedAt: createdAt,
        centerConsent: {
          centerId: ids.center,
          version: 1,
          acknowledgedAt: createdAt,
        },
      },
    ],
  });
  seed("sponsor-centers:v1:" + learner, [ids.center]);
  const ledger = {
    revision: grant,
    budget: {
      until: now + 86400000,
      count: 1,
      limits: { tutor: 12, agent: 17, coach: 4 },
    },
    seats: [
      {
        learner,
        classroom: room,
        management: grant,
        consent: createdAt,
        joined: createdAt,
      },
    ],
    history: [],
  };
  const ledgerKey = "center-seats:v1:" + ids.center;
  seed(ledgerKey, ledger);
  seed("billing:v1:beneficiary:" + learner, [familyId]);
  seed("billing:v1:order:" + familyId, {
    version: 1,
    id: familyId,
    mode: "live",
    status: "paid",
    beneficiaryId: learner,
    buyerId: randomUUID(),
    createdAt,
    plan,
    pass: {
      state: "active",
      startsAt: createdAt,
      endsAt: new Date(now + 86400000).toISOString(),
    },
  });
  const accountView = () => call("admin", account + "?id=" + learner);
  const baseAccess = await accountView();
  assert.equal(baseAccess.access.activePlan, null);
  assert.deepEqual(baseAccess.study.features, {
    tutor: 21,
    agent: 17,
    coach: 4,
  });
  for (const [i, tier] of ["Free", "Plus", "Pro"].entries()) {
    await put(commercial, {
      expectedRevision: i,
      action: "publish-plan",
      tier,
      planId: "tier-" + i,
      name: tier + " license",
      durationDays: 30,
      roles: ["student"],
      benefits: {},
      active: true,
      description: "Fixture license",
      reason,
      allowances: { tutor: 12, agent: 4, coach: 6 + i },
    });
    const assigned = await put(account, {
      expectedRevision: i,
      action: "assign-plan",
      accountId: learner,
      planId: "tier-" + i,
      planVersion: 1,
      source: "manual",
      reason,
    });
    assert.equal(assigned.access.activePlan.tier, tier);
    assert.deepEqual(assigned.study.features, {
      tutor: 21,
      agent: 17,
      coach: i === 0 ? 4 : 6 + i,
    });
    assert.equal(assigned.history.length, i + 1);
  }
  seed(ledgerKey, { ...ledger, budget: { ...ledger.budget, until: now - 1 } });
  assert.deepEqual((await accountView()).study.features, {
    tutor: 21,
    agent: 5,
    coach: 8,
  });
  const personalId = "sat_" + "d".repeat(40);
  const personal = {
    ...JSON.parse(values.get(storagePrefix + "billing:v1:order:" + familyId)),
    id: personalId,
    buyerId: learner,
    plan: { ...plan, entitlements: { tutor: 22, agent: 8, coach: 2 } },
  };
  seed("billing:v1:order:" + personalId, personal);
  seed("billing:v1:beneficiary:" + learner, [familyId, personalId]);
  seed(ledgerKey, ledger);
  const covered = await accountView();
  assert.equal(covered.study.features.agent, 17);
  seed(ledgerKey, { ...ledger, budget: { ...ledger.budget, until: now - 1 } });
  const expired = await accountView();
  assert.deepEqual(expired.study.features, { tutor: 22, agent: 8, coach: 8 });
  assert.deepEqual(expired.study.coverage.map((p) => p.source).sort(), [
    "family",
    "personal",
  ]);
  assert.deepEqual(expired.history, covered.history);
  assert.deepEqual(expired.record, covered.record);
  seed("billing:v1:order:" + personalId, {
    ...personal,
    pass: { ...personal.pass, endsAt: new Date(now - 1).toISOString() },
  });
  seed(ledgerKey, ledger);
  for (const [key, original] of [
    ["workspace:" + learner, coursework],
    ["user:" + learner, profile],
  ])
    assert.deepEqual(JSON.parse(values.get(storagePrefix + key)), original);

  const publicBefore = await call("student", "/api/billing/plans");
  const compare = {
    expectedRevision: 0,
    reason,
    action: "compare",
    scenario: {
      start: "2027-01-01",
      members: [
        { personalUntil: "2027-01-15", sponsoredUntil: "2027-01-20" },
        {},
      ],
      offers: [
        { tier: "Plus", days: 30, firstCents: 8000, additionalCents: 500 },
        { tier: "Pro", days: 14, firstCents: 9100, additionalCents: 0 },
      ],
    },
  };
  const { comparisons } = await put(planning, compare);
  assert.equal(comparisons[0].overlapDays, 19);
  assert.equal(comparisons[0].totalCents, 8500);
  assert.equal(comparisons[1].fullyCovered, 1);
  assert.equal(comparisons[1].endsAt, "2027-01-15");
  const estimate = {
    expectedRevision: 1,
    reason,
    action: "estimate",
    centerId: ids.center,
    period: "2027-01",
    seats: 41,
  };
  await put(planning, { ...estimate, centerId: ids.student }, 400);
  const results = await Promise.all(
    [1, 2].map(() => put(planning, estimate, [200, 409])),
  );
  assert.equal(results.filter((row) => row.code === "conflict").length, 1);
  await put(planning, { ...estimate, expectedRevision: 2, seats: 42 });
  await put(planning, { ...estimate, expectedRevision: 3, period: "2027-02" });
  assert.deepEqual((await call("admin", planning)).periods, [
    { period: "2027-01", seats: 42, centers: 1 },
    { period: "2027-02", seats: 41, centers: 1 },
  ]);
  assert.deepEqual(await call("student", "/api/billing/plans"), publicBefore);
  assert.deepEqual(JSON.parse(values.get(storagePrefix + ledgerKey)), ledger);
  assert.equal(provider.intentions.size, 1);
  // Complete the refund after the keyboard check of the partial receipt.
  return async () => {
    const refund = { ...partial, refunded_amount_cents: order.amountCents };
    provider.transactions.set(String(tx.id), refund);
    await Promise.all([
      provider.callback(base, refund),
      provider.callback(base, refund),
    ]);
    const final = await read();
    assert.equal(final.receipt.netCents, 0);
    assert.equal(final.pass.state, "revoked");
    await provider.callback(base, tx);
    await provider.callback(base, partial);
    assert.deepEqual(await read(), final);
    const reconciled = (
      await call("admin", "/api/admin/billing/reconcile", {
        orderId: order.id,
        transactionId: String(tx.id),
      })
    ).order;
    assert.deepEqual(reconciled.receipt, final.receipt);
    assert.equal(reconciled.transactions.length, 2);
    assert.equal(
      reconciled.transactions.filter((r) => r.status === "refunded").length,
      1,
    );
  };
}

export async function browser({ open, checkLayout, ids }) {
  const page = await open("admin", "admin-billing");
  const planningPanel = page.getByRole("region", { name: "License planning" });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await planningPanel
    .getByText("Family pricing simulation", { exact: true })
    .press("Enter");
  await planningPanel
    .getByText(/41 new learner-days · 19 overlapping/)
    .waitFor();
  await planningPanel
    .getByLabel("Comparison reason")
    .fill("Review private drafts");
  await button("Compare and save drafts").press("Enter");
  await page
    .getByText("Comparison saved. Public prices are unchanged.")
    .waitFor();
  await checkLayout(page, "family-prices", button("Compare and save drafts"));
  await planningPanel
    .getByText("License demand by month", { exact: true })
    .press("Enter");
  await planningPanel.getByLabel("Center account ID").fill(ids.center);
  await planningPanel.getByLabel("Forecast month").fill("2027-01");
  await planningPanel.getByLabel("Expected seats").fill("38");
  await planningPanel.getByLabel("Estimate reason").fill("Updated demand");
  await button("Save estimate").press("Enter");
  await planningPanel.getByText(/2027-01 · 38 seats/).waitFor();
  await checkLayout(page, "demand", button("Save estimate"));
  await page.getByLabel("Account email or ID").fill(learner);
  await button("Open account").press("Enter");
  const coverage = page.getByRole("region", { name: "Current study coverage" });
  await coverage.getByText(/Current study coverage · Pro/).waitFor();
  await coverage.getByText(/family · Studio pass/).waitFor();
  await coverage.getByText(/sponsorship · Sponsored/).waitFor();
  await checkLayout(page, "licenses", page.getByLabel("Eligible plan"));
  await page.getByLabel("Eligible plan").selectOption("tier-1");
  await page
    .getByLabel("Reason for assignment or grant changes")
    .fill("Test downward tier transition");
  await button("Replace current plan").press("Enter");
  await coverage.getByText(/Current study coverage · Plus/).waitFor();
  await coverage
    .getByText(
      /Live AI Tutor 21 · AI Study Agent 17 · Interactive AI lessons 7/,
    )
    .waitFor();
  await page
    .getByLabel("Reason for assignment or grant changes")
    .fill("Verify fallback with overlapping grants");
  await button("End assignment").press("Enter");
  await coverage.getByText(/Current study coverage · Free/).waitFor();
  await coverage
    .getByText(
      /Live AI Tutor 21 · AI Study Agent 17 · Interactive AI lessons 4/,
    )
    .waitFor();
  const orders = page.getByRole("region", { name: "Platform payment orders" });
  await orders
    .locator("summary")
    .filter({ hasText: "Studio pass" })
    .press("Enter");
  await orders.getByText("Test receipt", { exact: true }).waitFor();
  const refreshed = page.waitForResponse((res) =>
    res.url().endsWith("/api/admin/billing/reconcile"),
  );
  await button("Refresh latest payment").press("Enter");
  assert.equal((await refreshed).status(), 200);
  await orders.getByText(/Net .*78\.00/).waitFor();
  await checkLayout(page, "receipt", button("Refresh latest payment"));
  await page.route(
    "**" + planning,
    (route) =>
      route.fulfill({
        status: 403,
        json: { error: "Your access has changed." },
      }),
    { times: 1 },
  );
  await button("Refresh saved drafts").press("Enter");
  await planningPanel
    .getByText("Your access has changed.", { exact: true })
    .waitFor();
  assert.equal(await planningPanel.locator("form").count(), 0);
  await button("Refresh saved drafts").press("Enter");
  await planningPanel
    .getByText("License demand by month", { exact: true })
    .press("Enter");
  await planningPanel.getByText(/2027-01 · 38 seats/).waitFor();
}
