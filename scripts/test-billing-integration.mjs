import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function testBillingIntegration({
  request,
  registerAccount,
  paymob,
  base,
}) {
  const learner = await registerAccount("billing-student", {
    name: "Billing Fixture Learner",
    email: "billing-student@example.test",
    password: "billing-fixture-password",
    role: "student",
    preferredExam: "sat",
  });
  const parent = await registerAccount("billing-parent", {
    name: "Billing Fixture Parent",
    email: "billing-parent@example.test",
    password: "billing-parent-password",
    role: "parent",
    preferredExam: "sat",
  });
  const user = "billing-student";
  await request("/api/billing", { user: "guest", status: 401 });
  await request("/api/billing", { user: "teacher", status: 403 });
  for (const role of ["student", "parent", "center", "teacher"]) {
    await request("/api/admin/billing", { user: role, status: 403 });
    await request("/api/admin/billing/plans", { user: role, status: 403 });
    await request("/api/admin/billing/reconcile", {
      method: "POST",
      user: role,
      body: {},
      status: 403,
    });
  }
  const empty = await request("/api/admin/billing/plans", { user: "admin" });
  assert.deepEqual(
    empty.plans,
    [],
    "Production catalog is never seeded with invented prices.",
  );
  assert.equal(empty.configuration.mode, "test");
  assert.equal(empty.configuration.checkoutAvailable, true);
  const plan = {
    id: "fixture-learning-pass",
    name: "Fixture Learning Pass",
    description: "Isolated integration fixture only",
    amountCents: 10001,
    durationDays: 30,
    active: true,
    features: ["Fixture benefit"],
    entitlements: { tutor: 10, agent: 7, coach: 16 },
  };
  await request("/api/admin/billing/plans", {
    method: "POST",
    user: "admin",
    requestOrigin: "https://attacker.example",
    status: 403,
    body: { expectedRevision: 0, plan },
  });
  await request("/api/admin/billing/plans", {
    method: "POST", user: "admin", status: 400,
    body: { expectedRevision: 0, plan: { ...plan, entitlements: { ...plan.entitlements, coach: -1 } } },
  });
  let catalog = await request("/api/admin/billing/plans", {
    method: "POST",
    user: "admin",
    body: { expectedRevision: 0, plan },
  });
  await request("/api/admin/billing/plans", {
    method: "POST",
    user: "admin",
    status: 409,
    body: { expectedRevision: 0, plan: { ...plan, amountCents: 1 } },
  });
  const publicPlans = await request("/api/billing/plans", { user });
  assert.equal(publicPlans.currency, "EGP");
  assert.equal(publicPlans.plans[0].amountCents, 10001);
  assert.deepEqual(publicPlans.plans[0].entitlements, plan.entitlements);
  assert.equal("updatedBy" in publicPlans.plans[0], false);
  const billing = {
    firstName: "Fixture",
    lastName: "Payer",
    phoneNumber: "+201000000001",
  };
  const body = {
    catalogRevision: catalog.revision,
    planId: plan.id,
    requestKey: randomUUID(),
    billing,
  };
  await request("/api/billing/checkout", {
    method: "POST",
    user,
    status: 403,
    requestOrigin: "https://attacker.example",
    body,
  });
  await request("/api/billing/checkout", {
    method: "POST",
    user,
    status: 403,
    body: { ...body, beneficiaryId: parent.user.id },
  });
  await request("/api/billing/checkout", {
    method: "POST",
    user,
    status: 409,
    body: { ...body, catalogRevision: 0 },
  });
  const [checkout, retry] = await Promise.all(
    [0, 1].map(() =>
      request("/api/billing/checkout", { method: "POST", user, body }),
    ),
  );
  assert.equal(checkout.order.id, retry.order.id);
  assert.equal(
    paymob.intentions.size,
    1,
    "Concurrent retries create one external checkout.",
  );
  const orderId = checkout.order.id;
  assert.equal(checkout.order.status, "pending");
  assert.equal(checkout.order.pass, null);
  const ready = await request("/api/billing/checkout", {
    method: "POST",
    user,
    body,
  });
  assert.ok(ready.checkoutUrl.startsWith(paymob.origin + "/checkout?"));
  await request(`/api/billing/orders/${orderId}/resume`, {
    method: "POST",
    user: "guest",
    body: {},
    status: 401,
  });
  await request(`/api/billing/orders/${orderId}/resume`, {
    method: "POST",
    user: "billing-parent",
    body: {},
    status: 404,
  });
  await request(`/api/billing/orders/${orderId}/resume`, {
    method: "POST",
    user,
    body: {},
    requestOrigin: "https://attacker.example",
    status: 403,
  });
  const resumed = await request(`/api/billing/orders/${orderId}/resume`, {
    method: "POST",
    user,
    body: {},
  });
  assert.equal(resumed.checkoutUrl, ready.checkoutUrl);
  assert.equal(
    paymob.intentions.size,
    1,
    "Resuming a saved checkout never creates another provider intention.",
  );
  await request(`/api/billing/orders/${orderId}`, {
    user: "billing-parent",
    status: 404,
  });
  await request(`/api/billing/orders/${orderId}/refresh`, {
    method: "POST",
    user: "billing-parent",
    body: {},
    status: 404,
  });
  assert.equal(
    (
      await request(
        `/api/billing/orders/${orderId}?success=true&is_live=true`,
        { user },
      )
    ).order.status,
    "pending",
    "Redirect query flags cannot fulfill an order.",
  );
  const declined = paymob.transaction(orderId, { success: false });
  await paymob.callback(base, declined);
  const failed = (
    await request(`/api/billing/orders/${orderId}?success=true`, { user })
  ).order;
  assert.equal(failed.status, "failed");
  assert.equal(
    failed.pass,
    null,
    "A declined transaction never grants a pass.",
  );

  const tx = paymob.transaction(orderId);
  await paymob.callback(base, tx, {
    signature: "0".repeat(128),
    expectedStatus: 403,
  });
  assert.equal(
    (await request(`/api/billing/orders/${orderId}`, { user })).order.pass,
    null,
  );
  await paymob.callback(
    base,
    { ...tx, amount_cents: tx.amount_cents + 1 },
    { expectedStatus: 409 },
  );
  await paymob.callback(base, tx);
  const paid = (await request(`/api/billing/orders/${orderId}`, { user }))
    .order;
  assert.equal(paid.status, "paid");
  assert.equal(
    paid.pass.active,
    false,
    "A test payment never creates live access.",
  );
  assert.equal(paid.amountCents, 10001);
  assert.deepEqual((await request("/api/account/study-access", { user })).features,
    { tutor: 5, agent: 3, coach: 0 }, "A verified test purchase cannot grant AI allowances.");
  assert.equal(
    Date.parse(paid.pass.endsAt) - Date.parse(paid.pass.startsAt),
    30 * 86400000,
  );
  await Promise.all([paymob.callback(base, tx), paymob.callback(base, tx)]);
  const duplicate = (await request(`/api/billing/orders/${orderId}`, { user }))
    .order;
  assert.deepEqual(
    duplicate.pass,
    paid.pass,
    "Duplicate callbacks cannot extend or duplicate a pass.",
  );
  await paymob.callback(base, { ...tx, pending: true, success: false });
  assert.equal(
    (await request(`/api/billing/orders/${orderId}`, { user })).order.status,
    "paid",
  );

  catalog = await request("/api/admin/billing/plans", {
    method: "POST",
    user: "admin",
    body: {
      expectedRevision: catalog.revision,
      plan: { ...plan, amountCents: 12550 },
    },
  });
  assert.equal(
    (await request(`/api/billing/orders/${orderId}`, { user })).order
      .amountCents,
    10001,
    "Catalog edits preserve accepted order prices.",
  );
  const partial = { ...tx, is_refunded: true, refunded_amount_cents: 2500 };
  paymob.transactions.set(String(tx.id), partial);
  await paymob.callback(base, {
    ...partial,
    refunded_amount_cents: tx.amount_cents,
  });
  const partlyRefunded = (
    await request(`/api/billing/orders/${orderId}`, { user })
  ).order;
  assert.equal(partlyRefunded.status, "partially_refunded");
  assert.equal(
    partlyRefunded.refundedAmountCents,
    2500,
    "Unsigned callback refund totals cannot replace the authenticated inquiry.",
  );
  const full = { ...partial, refunded_amount_cents: tx.amount_cents };
  paymob.transactions.set(String(tx.id), full);
  await paymob.callback(base, full);
  const refunded = (await request(`/api/billing/orders/${orderId}`, { user }))
    .order;
  assert.equal(refunded.status, "refunded");
  assert.equal(refunded.pass.state, "revoked");
  await paymob.callback(base, tx);
  assert.equal(
    (await request(`/api/billing/orders/${orderId}`, { user })).order.status,
    "refunded",
  );

  const nextBody = {
    ...body,
    catalogRevision: catalog.revision,
    requestKey: randomUUID(),
  };
  const mismatch = await request("/api/billing/checkout", {
    method: "POST",
    user,
    body: nextBody,
  });
  const wrongMode = paymob.transaction(mismatch.order.id, { is_live: true });
  await paymob.callback(base, wrongMode, { expectedStatus: 409 });
  const underReview = (
    await request(`/api/billing/orders/${mismatch.order.id}`, { user })
  ).order;
  assert.equal(underReview.status, "review_required");
  assert.equal(underReview.pass, null);
  paymob.transactions.set(String(wrongMode.id), {
    ...wrongMode,
    is_live: false,
  });
  const reconciled = await request("/api/admin/billing/reconcile", {
    method: "POST",
    user: "admin",
    body: { orderId: mismatch.order.id },
  });
  assert.equal(reconciled.order.status, "paid");

  paymob.state.failNextIntentionResponse = true;
  const uncertainBody = {
    ...body,
    catalogRevision: catalog.revision,
    requestKey: randomUUID(),
  };
  await request("/api/billing/checkout", {
    method: "POST",
    user,
    body: uncertainBody,
    status: 503,
  });
  const uncertain = await request("/api/billing/checkout", {
    method: "POST",
    user,
    body: uncertainBody,
  });
  assert.equal(uncertain.checkoutUrl, null);
  assert.equal(uncertain.order.status, "pending");
  paymob.transaction(uncertain.order.id);
  const recovered = await request(
    `/api/billing/orders/${uncertain.order.id}/refresh`,
    { method: "POST", user, body: {} },
  );
  assert.equal(
    recovered.order.status,
    "paid",
    "Authenticated order inquiry recovers an ambiguous provider response.",
  );

  const giftBody = {
    ...nextBody,
    beneficiaryId: learner.user.id,
    requestKey: randomUUID(),
  };
  await request("/api/billing/checkout", {
    method: "POST",
    user: "billing-parent",
    body: giftBody,
    status: 403,
  });
  await request("/api/consent-links", {
    method: "POST",
    user: "billing-parent",
    body: {
      kind: "parent",
      action: "request",
      email: "billing-student@example.test",
    },
  });
  await request("/api/billing/checkout", {
    method: "POST",
    user: "billing-parent",
    body: giftBody,
    status: 403,
  });
  await request("/api/consent-links", {
    method: "POST",
    user,
    body: { kind: "parent", action: "approve", requesterId: parent.user.id },
  });
  assert.deepEqual(
    (await request("/api/billing", { user: "billing-parent" })).giftRecipients,
    [{ id: learner.user.id, name: learner.user.name }],
  );
  const gift = await request("/api/billing/checkout", {
    method: "POST",
    user: "billing-parent",
    body: giftBody,
  });
  await paymob.callback(base, paymob.transaction(gift.order.id));
  const received = await request("/api/billing", { user });
  assert.ok(received.passes.some((pass) => pass.orderId === gift.order.id));
  assert.equal(
    received.orders.some((order) => order.id === gift.order.id),
    false,
    "A gift does not expose the parent's private order history.",
  );
  await request("/api/consent-links", {
    method: "POST",
    user,
    body: { kind: "parent", action: "revoke", requesterId: parent.user.id },
  });
  assert.deepEqual(
    (await request("/api/billing", { user: "billing-parent" })).giftRecipients,
    [],
  );
  await request("/api/billing/checkout", {
    method: "POST",
    user: "billing-parent",
    body: { ...giftBody, requestKey: randomUUID() },
    status: 403,
  });
  assert.ok(
    (await request("/api/billing", { user })).passes.some(
      (pass) => pass.orderId === gift.order.id,
    ),
    "Revoking progress sharing does not erase an already purchased gift.",
  );
  const admin = await request("/api/admin/billing", { user: "admin" });
  assert.ok(
    admin.orders.some(
      (order) => order.id === orderId && order.status === "refunded",
    ),
  );
  assert.ok(
    admin.orders.every(
      (order) => !("checkoutUrl" in order) && !("billing" in order),
    ),
  );
  assert.doesNotMatch(
    JSON.stringify(admin),
    /isolated-paymob-fixture-(?:secret|hmac|api)/,
  );
  console.log(
    "PASS: EGP billing, role isolation, price revisions, idempotent checkout, verified callbacks, refunds, recovery, test/live isolation and approved-parent gifts.",
  );
  return { learner, parent, planId: plan.id };
}
