import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { parseBillingPlan, publicBillingPass } from "../lib/domain/billing.ts";
import { billingOrderId } from "../lib/server/billing/engine.ts";
import { ApplicationError } from "../lib/server/errors.ts";
import {
  verifyPaymobCallback,
  paymobConfiguration,
  createPaymobClient,
} from "../lib/server/billing/paymob.ts";
import {
  billingFixture,
  student,
  parent,
  administrator,
  anotherStudent,
  plan,
  requestKey,
  nextRequestKey,
  checkoutInput,
  rawTransaction,
  signature,
} from "./billing-fixture.ts";

const status = (code: number) => (error: unknown) =>
  error instanceof ApplicationError && error.status === code;

test("billing starts with no invented plans, prices or passes", async () => {
  const f = billingFixture();
  assert.deepEqual((await f.service.plans()).plans, []);
  assert.equal((await f.service.plans()).revision, 0);
  assert.deepEqual((await f.service.summary(student)).passes, []);
  f.state.available = false;
  await assert.rejects(
    () => f.service.checkout(student, checkoutInput()),
    status(503),
  );
  assert.equal(f.intentionCount, 0);
});

test("plan validation rejects missing, fractional and invalid prices and durations", () => {
  for (const amountCents of [undefined, null, 0, -1, 12.5, "4300", 100_000_001])
    assert.throws(() => parseBillingPlan({ ...plan, amountCents }), /price/);
  for (const durationDays of [0, 366, 2.5, "30"])
    assert.throws(
      () => parseBillingPlan({ ...plan, durationDays }),
      /duration/,
    );
  assert.throws(
    () => parseBillingPlan({ ...plan, id: "Unsafe ID" }),
    /Plan IDs/,
  );
  assert.throws(
    () => parseBillingPlan({ ...plan, active: "true" }),
    /available/,
  );
});

test("only admins edit plans and a stale catalog revision cannot overwrite a price", async () => {
  const f = billingFixture();
  await assert.rejects(() => f.service.savePlan(student, 0, plan), status(403));
  await f.setup();
  const updates = await Promise.allSettled([
    f.service.savePlan(administrator, 1, { ...plan, amountCents: 5500 }),
    f.service.savePlan(administrator, 1, { ...plan, amountCents: 6600 }),
  ]);
  assert.equal(updates.filter((item) => item.status === "fulfilled").length, 1);
  const catalog = await f.service.plans();
  assert.equal(catalog.revision, 2);
  assert.equal("updatedBy" in catalog.plans[0], false);
  assert.equal("createdAt" in catalog.plans[0], false);
  await assert.rejects(
    () => f.service.checkout(student, checkoutInput()),
    status(409),
  );
  assert.equal(f.intentionCount, 0);
});

test("an order freezes the server price, currency and duration despite later catalog edits", async () => {
  const f = billingFixture();
  await f.setup();
  const first = await f.service.checkout(
    student,
    checkoutInput({ amountCents: 1, currency: "USD", durationDays: 365 }),
  );
  await f.service.savePlan(administrator, 1, {
    ...plan,
    amountCents: 9000,
    durationDays: 60,
  });
  const retry = await f.service.checkout(student, checkoutInput());
  assert.equal(retry.order.id, first.order.id);
  assert.equal(retry.order.amountCents, plan.amountCents);
  assert.equal(retry.order.durationDays, plan.durationDays);
  assert.equal(retry.order.currency, "EGP");
  assert.equal(f.intentionCount, 1);
  const body = f.calls.find((call) => call.path === "/v1/intention/")!.input!;
  assert.equal(body.amount, plan.amountCents);
  assert.equal(body.currency, "EGP");
});

test("student self-purchase and approved parent gifts are the only checkout roles", async () => {
  const f = billingFixture();
  await f.setup();
  for (const role of ["admin", "instructor", "center", undefined])
    await assert.rejects(
      () => f.service.checkout({ ...student, role }, checkoutInput()),
      status(403),
    );
  await assert.rejects(
    () =>
      f.service.checkout(
        student,
        checkoutInput({ beneficiaryId: anotherStudent.id }),
      ),
    status(403),
  );
  f.state.approved = false;
  await assert.rejects(
    () =>
      f.service.checkout(parent, checkoutInput({ beneficiaryId: student.id })),
    status(403),
  );
  await assert.rejects(
    () => f.service.checkout(parent, checkoutInput()),
    status(403),
  );
  assert.equal(f.intentionCount, 0);
});

test("gift consent is rechecked immediately before creating the provider intention", async () => {
  const f = billingFixture();
  await f.setup();
  f.state.revokeOnCheck = 2;
  await assert.rejects(
    () =>
      f.service.checkout(parent, checkoutInput({ beneficiaryId: student.id })),
    status(403),
  );
  assert.equal(f.intentionCount, 0);
  assert.equal((await f.service.summary(student)).passes.length, 0);
  assert.equal(
    (await f.stored(billingOrderId(parent.id, requestKey))).status,
    "failed",
  );
});

test("resuming a stored checkout creates no intention and rechecks buyer and parent consent", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(
    parent,
    checkoutInput({ beneficiaryId: student.id }),
  );
  const resumed = await f.service.resume(parent, result.order.id);
  assert.equal(resumed.checkoutUrl, result.checkoutUrl);
  assert.equal(f.intentionCount, 1);
  await assert.rejects(
    () => f.service.resume(student, result.order.id),
    status(404),
  );
  f.state.approved = false;
  await assert.rejects(
    () => f.service.resume(parent, result.order.id),
    status(403),
  );
  f.state.approved = true;
  f.state.time = "2026-12-05T12:00:00.000Z";
  assert.equal(
    (await f.service.resume(parent, result.order.id)).checkoutUrl,
    null,
  );
  assert.equal(f.intentionCount, 1);
});

test("a beneficiary receives only the pass, while payer billing records remain private", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(
    parent,
    checkoutInput({ beneficiaryId: student.id }),
  );
  await f.callback(f.paid(result.order.id));
  const received = await f.service.summary(student);
  assert.equal(received.passes.length, 1);
  assert.equal(received.passes[0].active, true);
  assert.deepEqual(received.orders, []);
  assert.equal("buyerId" in received.passes[0], false);
  await assert.rejects(
    () => f.service.order(student, result.order.id),
    status(404),
  );
  await assert.rejects(
    () => f.service.refresh(anotherStudent, result.order.id),
    status(404),
  );
  f.state.approved = false;
  assert.deepEqual((await f.service.summary(parent)).giftRecipients, []);
  assert.equal((await f.service.summary(parent)).orders.length, 1);
  assert.equal((await f.service.summary(student)).passes.length, 1);
  await assert.rejects(
    () =>
      f.service.checkout(parent, checkoutInput({ beneficiaryId: student.id })),
    status(403),
  );
});

test("concurrent checkout retries create exactly one provider intention", async () => {
  const f = billingFixture();
  await f.setup();
  let release!: () => void;
  f.state.intentionGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const first = f.service.checkout(student, checkoutInput());
  // A real asynchronous barrier: wait until the fixture received the create request.
  while (f.intentionCount === 0)
    await new Promise((resolve) => setImmediate(resolve));
  const second = await f.service.checkout(student, checkoutInput());
  assert.equal(second.checkoutUrl, null);
  assert.equal(second.order.status, "pending");
  assert.equal(second.order.checkoutState, "creating");
  release();
  const ready = await first;
  assert.match(ready.checkoutUrl!, /^https:\/\/eg\.checkout\.paymob\.com\//);
  assert.equal(f.intentionCount, 1);
  assert.equal(
    (await f.service.checkout(student, checkoutInput())).checkoutUrl,
    ready.checkoutUrl,
  );
  await assert.rejects(
    () =>
      f.service.checkout(student, checkoutInput({ planId: "different-plan" })),
    status(409),
  );
});

test("failed account indexes prevent external payment creation and remain retryable", async () => {
  const f = billingFixture();
  await f.setup();
  f.store.fault("billing:v1:beneficiary:" + student.id, "nx");
  await assert.rejects(
    () => f.service.checkout(student, checkoutInput()),
    /storage failure/,
  );
  assert.equal(f.intentionCount, 0);
  const result = await f.service.checkout(student, checkoutInput());
  assert.equal(f.intentionCount, 1);
  for (const key of ["billing:v1:buyer:", "billing:v1:beneficiary:"])
    assert.deepEqual(f.store.values.get(key + student.id), [result.order.id]);
});

test("an account's retained history is never silently truncated to accept another payment", async () => {
  const f = billingFixture();
  await f.setup();
  f.store.values.set(
    "billing:v1:beneficiary:" + student.id,
    Array.from({ length: 1000 }, (_, index) => "retained-" + index),
  );
  await assert.rejects(
    () => f.service.checkout(student, checkoutInput()),
    status(409),
  );
  assert.equal(f.intentionCount, 0);
  assert.equal(
    (f.store.values.get("billing:v1:beneficiary:" + student.id) as string[])
      .length,
    1000,
  );
});

test("initial order writes recover before-commit and lost-response failures without duplicate intentions", async () => {
  for (const afterCommit of [false, true]) {
    const f = billingFixture();
    await f.setup();
    const id = billingOrderId(student.id, requestKey);
    f.store.fault("billing:v1:order:" + id, "nx", afterCommit);
    if (!afterCommit) {
      await assert.rejects(
        () => f.service.checkout(student, checkoutInput()),
        /storage failure/,
      );
      assert.equal(f.intentionCount, 0);
    }
    const result = await f.service.checkout(student, checkoutInput());
    assert.equal(result.order.id, id);
    assert.equal(f.intentionCount, 1);
    assert.ok(result.checkoutUrl);
  }
});

test("a committed checkout update with a lost response is confirmed safely", async () => {
  const f = billingFixture();
  await f.setup();
  const id = billingOrderId(student.id, requestKey);
  f.store.fault("billing:v1:order:" + id, "cas", true);
  const result = await f.service.checkout(student, checkoutInput());
  assert.equal(result.order.checkoutState, "ready");
  assert.ok(result.checkoutUrl);
  assert.equal(f.intentionCount, 1);
});

test("a failed provider index is repaired on retry without creating a second intention", async () => {
  const f = billingFixture();
  await f.setup();
  f.store.fault("billing:v1:paymob-order:1001", "nx");
  await assert.rejects(
    () => f.service.checkout(student, checkoutInput()),
    /storage failure/,
  );
  const retried = await f.service.checkout(student, checkoutInput());
  assert.ok(retried.checkoutUrl);
  assert.equal(
    f.store.values.get("billing:v1:paymob-order:1001"),
    retried.order.id,
  );
  assert.equal(f.intentionCount, 1);
});

test("ambiguous creation remains pending and authenticated reference inquiry recovers it", async () => {
  const f = billingFixture();
  await f.setup();
  f.state.failCreateAfterAcceptance = true;
  await assert.rejects(
    () => f.service.checkout(student, checkoutInput()),
    status(503),
  );
  const retry = await f.service.checkout(student, checkoutInput());
  assert.equal(retry.checkoutUrl, null);
  assert.equal(retry.order.status, "pending");
  assert.equal(retry.order.checkoutState, "unavailable");
  assert.equal(f.intentionCount, 1);
  f.paid(retry.order.id);
  const recovered = await f.service.refresh(student, retry.order.id);
  assert.equal(recovered.order.status, "paid");
  assert.equal(recovered.order.pass?.active, true);
  assert.equal(
    f.store.values.get("billing:v1:paymob-order:1001"),
    retry.order.id,
  );
  assert.equal(f.intentionCount, 1);
  assert.equal(
    f.calls.find(
      (call) => call.path === "/api/ecommerce/orders/transaction_inquiry",
    )?.input?.merchant_order_id,
    retry.order.id,
  );
});

test("the documented HMAC canonical string verifies with the documented field order", () => {
  const canonical =
    "1000002024-06-13T11:33:44.592345EGPfalsefalse1920364654097558truefalsefalsefalsetruefalse217503754302852false2346MasterCardcardtrue";
  const expected = createHmac("sha512", "fixture-hmac")
    .update(canonical)
    .digest("hex");
  const raw = rawTransaction();
  assert.equal(signature(raw), expected);
  const transaction = verifyPaymobCallback(
    { type: "TRANSACTION", obj: raw },
    expected,
    "fixture-hmac",
  );
  assert.equal(transaction.id, "192036465");
  assert.equal(transaction.orderId, "217503754");
  for (const key of [
    "amount_cents",
    "currency",
    "id",
    "success",
    "is_refunded",
    "integration_id",
    "owner",
  ] as const) {
    const value = raw[key];
    const altered = {
      ...raw,
      [key]:
        typeof value === "number"
          ? value + 1
          : typeof value === "boolean"
            ? !value
            : "USD",
    };
    assert.throws(
      () =>
        verifyPaymobCallback(
          { type: "TRANSACTION", obj: altered },
          expected,
          "fixture-hmac",
        ),
      status(403),
    );
  }
  assert.throws(
    () =>
      verifyPaymobCallback(
        { type: "TRANSACTION", obj: { ...raw, success: "true" } },
        expected,
        "fixture-hmac",
      ),
    status(400),
  );
  assert.throws(
    () =>
      verifyPaymobCallback(
        { type: "TRANSACTION", obj: raw },
        "bad",
        "fixture-hmac",
      ),
    status(403),
  );
});

test("an invalid signature cannot write payment state or trigger a provider inquiry", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  const writes = f.store.writes.length,
    calls = f.calls.length;
  await assert.rejects(
    () =>
      f.service.callback(
        { type: "TRANSACTION", obj: f.paid(result.order.id) },
        "0".repeat(128),
      ),
    status(403),
  );
  assert.equal(f.store.writes.length, writes);
  assert.equal(f.calls.length, calls);
  assert.equal((await f.stored(result.order.id)).status, "pending");
});

test("signed callbacks must match the persisted amount, currency and payment integration", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  const raw = f.paid(result.order.id);
  for (const change of [
    { amount_cents: plan.amountCents + 1 },
    { currency: "USD" },
    { integration_id: 123 },
  ]) {
    const altered = { ...raw, ...change };
    await assert.rejects(() => f.callback(altered), status(409));
  }
  assert.equal((await f.stored(result.order.id)).pass, undefined);
  assert.equal(
    f.calls.filter((call) => call.path === "/api/auth/tokens").length,
    0,
  );
});

test("unsigned merchant references cannot redirect a signed transaction to another order", async () => {
  const f = billingFixture();
  await f.setup();
  const first = await f.service.checkout(student, checkoutInput());
  const second = await f.service.checkout(anotherStudent, checkoutInput());
  const raw = structuredClone(f.paid(first.order.id));
  raw.order.merchant_order_id = second.order.id;
  await f.callback(raw);
  assert.equal((await f.stored(first.order.id)).status, "paid");
  assert.equal((await f.stored(second.order.id)).status, "pending");
});

test("concurrent duplicate callbacks grant once and do not extend the fixed term", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  const raw = f.paid(result.order.id);
  await Promise.all([f.callback(raw), f.callback(raw), f.callback(raw)]);
  const first = await f.stored(result.order.id);
  assert.equal(first.status, "paid");
  assert.equal(first.transactions.length, 1);
  assert.equal(first.transactions[0].source, "inquiry");
  assert.equal(first.pass?.startsAt, "2026-12-05T10:00:00.000Z");
  assert.equal(first.pass?.endsAt, "2027-01-04T10:00:00.000Z");
  f.state.time = "2026-12-10T10:00:00.000Z";
  await f.callback(raw);
  assert.deepEqual((await f.stored(result.order.id)).pass, first.pass);
  assert.equal((await f.service.summary(student)).passes.length, 1);
});

test("a lost response after atomic payment-and-pass commit does not duplicate entitlement", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  f.store.fault("billing:v1:order:" + result.order.id, "cas", true);
  await f.callback(f.paid(result.order.id));
  await f.callback(f.raw(result.order.id));
  const saved = await f.stored(result.order.id);
  assert.equal(saved.transactions.length, 1);
  assert.equal(saved.status, "paid");
  assert.equal((await f.service.summary(student)).passes.length, 1);
});

test("failed and delayed pending callbacks cannot undo a confirmed payment", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  const raw = f.raw(result.order.id);
  raw.pending = false;
  await f.callback(raw);
  assert.equal((await f.stored(result.order.id)).status, "failed");
  await f.callback(f.paid(result.order.id));
  for (const flags of [
    { pending: true, success: false },
    { pending: false, success: false },
  ])
    await f.callback({ ...raw, ...flags });
  assert.equal((await f.stored(result.order.id)).status, "paid");
  assert.equal(
    (await f.service.order(student, result.order.id)).order.pass?.active,
    true,
  );
});

test("checkout expiry does not fabricate payment failure or an entitlement", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  f.state.time = "2026-12-05T12:00:00.000Z";
  const retry = await f.service.checkout(student, checkoutInput());
  assert.equal(retry.order.status, "pending");
  assert.equal(retry.checkoutUrl, null);
  assert.equal(retry.order.pass, null);
  assert.equal(
    (await f.service.refresh(student, result.order.id)).order.status,
    "pending",
  );
});

test("test payments never produce live active passes and live grants require verified provider mode", async () => {
  const f = billingFixture("test");
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  await f.callback(f.paid(result.order.id));
  const order = (await f.service.order(student, result.order.id)).order;
  assert.equal(order.status, "paid");
  assert.equal(order.mode, "test");
  assert.equal(order.pass?.active, false);
  assert.equal((await f.service.summary(student)).passes[0].active, false);

  const live = billingFixture("live");
  await live.setup();
  const liveOrder = await live.service.checkout(student, checkoutInput());
  const raw = live.paid(liveOrder.order.id);
  raw.is_live = false;
  const spoofed = { ...raw, is_live: true }; // Callback is_live is unsigned and deliberately ignored.
  await assert.rejects(() => live.callback(spoofed), status(409));
  assert.equal(
    (await live.stored(liveOrder.order.id)).status,
    "review_required",
  );
  assert.equal((await live.stored(liveOrder.order.id)).pass, undefined);
});

test("a provider inquiry outage withholds an unverified payment and retry safely resolves it", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  const raw = f.paid(result.order.id);
  f.state.failInquiry = true;
  await assert.rejects(() => f.callback(raw), status(503));
  assert.equal((await f.stored(result.order.id)).status, "review_required");
  assert.equal((await f.stored(result.order.id)).pass, undefined);
  f.state.failInquiry = false;
  await f.callback(raw);
  assert.equal((await f.stored(result.order.id)).status, "paid");
  assert.equal((await f.service.summary(student)).passes.length, 1);
});

test("refund amounts come from authenticated inquiry, with partial and full refunds applied once", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  const raw = f.paid(result.order.id);
  await f.callback(raw);
  const original = (await f.stored(result.order.id)).pass!;
  raw.is_refunded = true;
  raw.refunded_amount_cents = 1000;
  await f.callback({ ...raw, refunded_amount_cents: plan.amountCents });
  let saved = (await f.service.order(student, result.order.id)).order;
  assert.equal(saved.status, "partially_refunded");
  assert.equal(saved.refundedAmountCents, 1000);
  assert.equal(saved.pass?.active, true);
  assert.equal(saved.pass?.endsAt, original.endsAt);
  raw.refunded_amount_cents = plan.amountCents;
  await f.callback(raw);
  saved = (await f.service.order(student, result.order.id)).order;
  assert.equal(saved.status, "refunded");
  assert.equal(saved.refundedAmountCents, plan.amountCents);
  assert.equal(saved.pass?.state, "revoked");
  assert.equal(saved.pass?.active, false);
  await f.callback({ ...raw, is_refunded: false, refunded_amount_cents: 0 });
  assert.equal((await f.stored(result.order.id)).status, "refunded");
});

test("an unconfirmed later refund suspends an existing partial-refund pass without losing the known lower bound", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  const raw = f.paid(result.order.id);
  await f.callback(raw);
  raw.is_refunded = true;
  raw.refunded_amount_cents = 1000;
  await f.callback(raw);
  f.state.failInquiry = true;
  await assert.rejects(() => f.callback(raw), status(503));
  let saved = await f.stored(result.order.id);
  assert.equal(saved.status, "review_required");
  assert.equal(saved.pass?.state, "suspended");
  assert.equal(saved.transactions[0].refundedAmountCents, 1000);
  assert.equal(
    (await f.service.order(student, result.order.id)).order.refundedAmountCents,
    null,
  );
  f.state.failInquiry = false;
  raw.is_refunded = false;
  raw.refunded_amount_cents = 0;
  await f.service.refresh(student, result.order.id);
  assert.equal((await f.stored(result.order.id)).status, "review_required");
  raw.is_refunded = true;
  raw.refunded_amount_cents = plan.amountCents;
  await f.service.refresh(student, result.order.id);
  saved = await f.stored(result.order.id);
  assert.equal(saved.status, "refunded");
  assert.equal(saved.pass?.state, "revoked");
});

test("authorization-only or capture-child transactions require review and grant no pass", async () => {
  for (const flags of [
    { is_auth: true },
    { is_capture: true },
    { has_parent_transaction: true },
    { is_standalone_payment: false },
  ]) {
    const f = billingFixture();
    await f.setup();
    const result = await f.service.checkout(student, checkoutInput());
    const raw = f.paid(result.order.id);
    Object.assign(raw, flags);
    await f.callback(raw);
    const saved = await f.stored(result.order.id);
    assert.equal(saved.status, "review_required");
    assert.equal(saved.pass, undefined);
  }
});

test("inconsistent refund totals and unsupported refunded authorizations cannot grant a pass", async () => {
  for (const flags of [
    { is_refunded: false, refunded_amount_cents: 1000 },
    { is_refunded: true, refunded_amount_cents: 1000, is_auth: true },
    { is_refunded: true, refunded_amount_cents: 1000, success: false },
  ]) {
    const f = billingFixture();
    await f.setup();
    const result = await f.service.checkout(student, checkoutInput());
    const raw = f.paid(result.order.id);
    Object.assign(raw, flags);
    await f.callback(raw);
    assert.equal((await f.stored(result.order.id)).status, "review_required");
    assert.equal((await f.stored(result.order.id)).pass, undefined);
  }
});

test("a duplicate successful attempt does not add a second pass and is flagged for review", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  const raw = f.paid(result.order.id);
  await f.callback(raw);
  const originalPass = (await f.stored(result.order.id)).pass;
  const additional = { ...raw, id: raw.id + 100 };
  f.transactions.set(String(additional.id), additional);
  await f.callback(additional);
  const saved = await f.stored(result.order.id);
  assert.equal(saved.transactions.length, 2);
  assert.equal(saved.needsReview, true);
  assert.deepEqual(saved.pass, originalPass);
  assert.equal((await f.service.summary(student)).passes.length, 1);
});

test("a provider transaction ID cannot credit two separately indexed orders", async () => {
  const f = billingFixture();
  await f.setup();
  const first = await f.service.checkout(student, checkoutInput());
  const second = await f.service.checkout(anotherStudent, checkoutInput());
  const original = f.paid(first.order.id);
  await f.callback(original);
  const conflicting = { ...f.paid(second.order.id), id: original.id };
  f.transactions.set(String(conflicting.id), conflicting);
  await assert.rejects(() => f.callback(conflicting), status(409));
  assert.equal((await f.stored(second.order.id)).status, "pending");
  assert.equal((await f.stored(second.order.id)).pass, undefined);
  assert.equal((await f.stored(first.order.id)).status, "paid");
});

test("an unknown signed provider order is retried instead of trusting its unsigned reference", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  const raw = structuredClone(f.paid(result.order.id));
  raw.order.id = 999999;
  const calls = f.calls.length;
  await assert.rejects(() => f.callback(raw), status(503));
  assert.equal(f.calls.length, calls);
  assert.equal((await f.stored(result.order.id)).pass, undefined);
});

test("a signed void revokes the original pass and a stale payment cannot reactivate it", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  const raw = f.paid(result.order.id);
  await f.callback(raw);
  await f.callback({ ...raw, is_voided: true });
  let saved = (await f.service.order(student, result.order.id)).order;
  assert.equal(saved.status, "voided");
  assert.equal(saved.pass?.state, "revoked");
  assert.equal(saved.pass?.active, false);
  await f.callback(raw);
  saved = (await f.service.order(student, result.order.id)).order;
  assert.equal(saved.status, "voided");
  assert.equal(saved.pass?.active, false);
});

test("admin reconciliation can inspect an older exact transaction instead of only the latest attempt", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  const first = f.paid(result.order.id);
  await f.callback(first);
  const latest = { ...first, id: first.id + 1, success: false };
  f.transactions.set(String(latest.id), latest);
  await f.callback(latest);
  first.is_refunded = true;
  first.refunded_amount_cents = plan.amountCents;
  const byOrder = await f.service.adminReconcile(
    administrator,
    result.order.id,
  );
  assert.equal(byOrder.order.status, "paid");
  const byTransaction = await f.service.adminReconcile(
    administrator,
    result.order.id,
    String(first.id),
  );
  assert.equal(byTransaction.order.status, "refunded");
  assert.equal(byTransaction.order.pass?.state, "revoked");
  assert.ok(
    f.calls.some(
      (call) => call.path === "/api/acceptance/transactions/" + first.id,
    ),
  );
  await assert.rejects(
    () =>
      f.service.adminReconcile(
        administrator,
        result.order.id,
        "../auth/tokens",
      ),
    status(400),
  );
  f.transactions.delete(String(first.id));
  await assert.rejects(
    () =>
      f.service.adminReconcile(
        administrator,
        result.order.id,
        String(first.id),
      ),
    status(404),
  );
  assert.equal((await f.stored(result.order.id)).status, "refunded");
});

test("authenticated inquiry must prove the merchant reference before binding an ambiguous order", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  const order = {
    ...(await f.stored(result.order.id)),
    providerOrderId: undefined,
  };
  const unrelated = {
    ...f.paid(result.order.id),
    order: { id: 1001, merchant_order_id: "different-order-reference" },
  };
  const provider = createPaymobClient(f.config, (async (url) =>
    String(url).endsWith("/api/auth/tokens")
      ? Response.json({ token: "fixture-token" })
      : Response.json(unrelated)) as typeof fetch);
  await assert.rejects(
    () => provider.inquire(order, String(unrelated.id)),
    status(409),
  );
  assert.equal((await f.stored(result.order.id)).pass, undefined);
});

test("separate purchases have independent non-renewing terms and expiry is computed from time", async () => {
  const f = billingFixture();
  await f.setup();
  const first = await f.service.checkout(student, checkoutInput());
  await f.callback(f.paid(first.order.id));
  f.state.time = "2026-12-10T10:00:00.000Z";
  const second = await f.service.checkout(
    student,
    checkoutInput({ requestKey: nextRequestKey }),
  );
  await f.callback(f.paid(second.order.id));
  assert.equal(
    (await f.stored(first.order.id)).pass?.endsAt,
    "2027-01-04T10:00:00.000Z",
  );
  assert.equal(
    (await f.stored(second.order.id)).pass?.endsAt,
    "2027-01-09T10:00:00.000Z",
  );
  assert.equal(
    publicBillingPass(
      await f.stored(first.order.id),
      Date.parse("2027-01-05T00:00:00Z"),
    )?.active,
    false,
  );
  assert.equal(
    publicBillingPass(
      await f.stored(second.order.id),
      Date.parse("2027-01-05T00:00:00Z"),
    )?.active,
    true,
  );
});

test("disabled new checkout still processes existing payments and never modifies legacy account/workspace records", async () => {
  const f = billingFixture();
  await f.setup();
  const legacy = {
    name: "Legacy learner",
    scores: [1100, 1200],
    role: undefined,
  };
  const workspace = {
    revision: 9,
    tasks: [{ title: "Retain me", done: false }],
  };
  f.store.values.set("user:" + student.id, structuredClone(legacy));
  f.store.values.set("workspace:" + student.id, structuredClone(workspace));
  const result = await f.service.checkout(student, checkoutInput());
  f.config.enabled = false;
  await f.callback(f.paid(result.order.id));
  assert.equal((await f.stored(result.order.id)).status, "paid");
  await assert.rejects(
    () =>
      f.service.checkout(
        student,
        checkoutInput({ requestKey: nextRequestKey }),
      ),
    status(503),
  );
  assert.deepEqual(f.store.values.get("user:" + student.id), legacy);
  assert.deepEqual(f.store.values.get("workspace:" + student.id), workspace);
  assert.ok(f.store.writes.every((key) => key.startsWith("billing:v1:")));
  const stored = JSON.stringify(await f.stored(result.order.id));
  for (const field of [
    "source_data",
    "pan",
    "phone_number",
    "passwordHash",
    "hmacSecret",
    "apiKey",
  ])
    assert.equal(stored.includes('"' + field + '"'), false);
});

test("admin order inspection exposes useful transaction evidence without provider credentials", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  await f.callback(f.paid(result.order.id));
  await assert.rejects(() => f.service.adminOverview(parent), status(403));
  await assert.rejects(
    () => f.service.adminReconcile(student, result.order.id),
    status(403),
  );
  const overview = await f.service.adminOverview(administrator);
  assert.equal(overview.orders[0].buyerId, student.id);
  assert.equal(overview.orders[0].providerOrderId, "1001");
  assert.equal(overview.orders[0].transactions[0].source, "inquiry");
  assert.equal(overview.orders[0].transactions[0].status, "paid");
  const serialized = JSON.stringify(overview);
  for (const secret of [
    f.config.secretKey,
    f.config.hmacSecret,
    "fixture_client_1",
    "fixture-token",
  ])
    assert.equal(serialized.includes(secret), false);
});

test("checkout and reconciliation throttles fail before provider work", async () => {
  const f = billingFixture();
  await f.setup();
  f.store.limited = true;
  await assert.rejects(
    () => f.service.checkout(student, checkoutInput()),
    status(429),
  );
  assert.equal(f.calls.length, 0);
  f.store.limited = false;
  const result = await f.service.checkout(student, checkoutInput());
  f.store.limited = true;
  const before = f.calls.length;
  await assert.rejects(
    () => f.service.refresh(student, result.order.id),
    status(429),
  );
  assert.equal(f.calls.length, before);
});

test("Paymob configuration is explicit and HTTPS-only outside isolated loopback fixtures", () => {
  const empty = paymobConfiguration({});
  assert.equal(empty.checkoutAvailable, false);
  assert.equal(empty.config, null);
  assert.ok(empty.missing.includes("PAYMOB_SECRET_KEY"));
  const env = {
    PAYMOB_ENABLED: "1",
    PAYMOB_MODE: "test",
    PAYMOB_SECRET_KEY: "egy_sk_test_fixture",
    PAYMOB_PUBLIC_KEY: "egy_pk_test_fixture",
    PAYMOB_API_KEY: "fixture-api",
    PAYMOB_HMAC_SECRET: "fixture-hmac",
    PAYMOB_INTEGRATION_IDS: "9001,9002",
    SAT_PUBLIC_BASE_URL: "https://sat.example.test",
  };
  assert.equal(paymobConfiguration(env).checkoutAvailable, true);
  assert.equal(
    paymobConfiguration({ ...env, PAYMOB_MODE: "live" }).checkoutAvailable,
    false,
  );
  for (const SAT_PUBLIC_BASE_URL of [
    "http://sat.example.test",
    "http://127.0.0.1:3000",
    "https://user:password@sat.example.test",
    "https://sat.example.test/path",
  ])
    assert.equal(
      paymobConfiguration({ ...env, SAT_PUBLIC_BASE_URL }).checkoutAvailable,
      false,
    );
  for (const PAYMOB_INTEGRATION_IDS of ["", "0", "1.5", "bad", "1,-2"])
    assert.equal(
      paymobConfiguration({ ...env, PAYMOB_INTEGRATION_IDS }).checkoutAvailable,
      false,
    );
});

test("staging rejects live Paymob configuration and keeps its webhook credential out of the buyer return", async () => {
  const live = {
    PAYMOB_ENABLED: "1",
    PAYMOB_MODE: "live",
    PAYMOB_SECRET_KEY: "egy_sk_live_fixture",
    PAYMOB_PUBLIC_KEY: "egy_pk_live_fixture",
    PAYMOB_API_KEY: "fixture-api",
    PAYMOB_HMAC_SECRET: "fixture-hmac",
    PAYMOB_INTEGRATION_IDS: "9001",
    SAT_PUBLIC_BASE_URL: "https://stage.example.test",
  };
  assert.equal(paymobConfiguration(live).checkoutAvailable, true);

  const staging = { ...live, SAT_STAGING: "1" };
  const blocked = paymobConfiguration(staging);
  assert.equal(blocked.checkoutAvailable, false);
  assert.equal(blocked.config, null);
  assert.deepEqual(blocked.missing, ["PAYMOB_MODE_MUST_BE_TEST_ON_STAGING"]);

  const sandbox = {
    ...staging,
    PAYMOB_MODE: "test",
    PAYMOB_SECRET_KEY: "egy_sk_test_fixture",
    PAYMOB_PUBLIC_KEY: "egy_pk_test_fixture",
    PAYMOB_STAGING_WEBHOOK_BYPASS: "fixture-webhook-bypass",
  };
  const sandboxSettings = paymobConfiguration(sandbox);
  assert.equal(sandboxSettings.checkoutAvailable, true);
  assert.equal(
    paymobConfiguration({ ...sandbox, SAT_STAGING: "0" }).config
      ?.stagingWebhookBypass,
    undefined,
  );
  const paused = paymobConfiguration({ ...sandbox, PAYMOB_ENABLED: "0" });
  assert.equal(paused.checkoutAvailable, false);
  assert.equal(paused.config?.mode, "test");

  const fixture = billingFixture();
  await fixture.setup();
  const result = await fixture.service.checkout(student, checkoutInput());
  const order = await fixture.stored(result.order.id);
  const provider = createPaymobClient(
    sandboxSettings.config!,
    (async (_url, init) => {
      const payload = JSON.parse(String(init?.body));
      const callback = new URL(payload.notification_url);
      const returnUrl = new URL(payload.redirection_url);
      assert.equal(callback.origin, sandbox.SAT_PUBLIC_BASE_URL);
      assert.equal(callback.pathname, "/api/billing/paymob/callback");
      assert.equal(
        callback.searchParams.get("x-vercel-protection-bypass"),
        "fixture-webhook-bypass",
      );
      assert.equal(returnUrl.searchParams.has("x-vercel-protection-bypass"), false);
      return Response.json({
        id: "pi_staging_fixture",
        intention_order_id: 900,
        client_secret: "fixture-client",
      });
    }) as typeof fetch,
  );
  const intention = await provider.createIntention(
    order,
    checkoutInput().billing,
    student.email,
  );
  assert.equal(
    new URL(intention.checkoutUrl).searchParams.has("x-vercel-protection-bypass"),
    false,
  );
});

test("isolated provider fixture is restricted to loopback/test and replaces all real keys", async () => {
  const env = {
    SAT_PAYMOB_TEST_MODE: "isolated-http-fixture",
    SAT_PAYMOB_FIXTURE_URL: "http://127.0.0.1:4321",
    PAYMOB_ENABLED: "1",
    PAYMOB_MODE: "test",
    PAYMOB_INTEGRATION_IDS: "9001",
    SAT_PUBLIC_BASE_URL: "http://127.0.0.1:3000",
    PAYMOB_SECRET_KEY: "never-send-secret",
    PAYMOB_PUBLIC_KEY: "never-send-public",
    PAYMOB_API_KEY: "never-send-api",
    PAYMOB_HMAC_SECRET: "never-use-hmac",
  };
  const settings = paymobConfiguration(env);
  assert.equal(settings.checkoutAvailable, true);
  assert.equal(settings.config?.secretKey, "isolated-paymob-fixture-secret");
  assert.equal(settings.config?.apiKey, "isolated-paymob-fixture-api");
  assert.equal(settings.config?.hmacSecret, "isolated-paymob-fixture-hmac");
  for (const SAT_PAYMOB_FIXTURE_URL of [
    "http://localhost:4321",
    "http://example.test:4321",
    "https://127.0.0.1:4321",
    "http://127.0.0.1:4321/path",
    "http://127.0.0.1:4321/?leak=1",
  ])
    assert.equal(
      paymobConfiguration({ ...env, SAT_PAYMOB_FIXTURE_URL }).checkoutAvailable,
      false,
    );
  assert.equal(
    paymobConfiguration({ ...env, VERCEL: "1" }).checkoutAvailable,
    false,
  );
  assert.equal(
    paymobConfiguration({ ...env, PAYMOB_MODE: "live" }).checkoutAvailable,
    false,
  );
  const f = billingFixture();
  await f.setup();
  const order = await f.service.checkout(student, checkoutInput());
  let endpoint = "",
    authorization = "";
  const provider = createPaymobClient(settings.config!, (async (url, init) => {
    endpoint = String(url);
    authorization = new Headers(init?.headers).get("Authorization") ?? "";
    return Response.json({
      id: "pi_fixture",
      intention_order_id: 900,
      client_secret: "fixture-client",
    });
  }) as typeof fetch);
  const intention = await provider.createIntention(
    await f.stored(order.order.id),
    checkoutInput().billing,
    student.email,
  );
  assert.equal(endpoint, "http://127.0.0.1:4321/v1/intention/");
  assert.equal(authorization, "Token isolated-paymob-fixture-secret");
  assert.match(
    intention.checkoutUrl,
    /^http:\/\/127\.0\.0\.1:4321\/checkout\?/,
  );
});

test("provider rejection diagnostics never echo provider bodies or customer data", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  const logs: unknown[][] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => {
    logs.push(args);
  };
  try {
    const provider = createPaymobClient(
      f.config,
      (async () =>
        new Response(
          "SECRET provider body student@example.test fixture-token",
          { status: 422 },
        )) as typeof fetch,
    );
    await assert.rejects(
      () =>
        provider.createIntention(
          awaitableOrder(),
          checkoutInput().billing,
          student.email,
        ),
      (error) => {
        assert.ok(error instanceof ApplicationError);
        assert.equal(error.status, 503);
        assert.equal(error.message.includes("SECRET"), false);
        return true;
      },
    );
    function awaitableOrder() {
      return structuredClone(
        f.store.values.get("billing:v1:order:" + result.order.id),
      ) as Awaited<ReturnType<typeof f.stored>>;
    }
    assert.deepEqual(logs, [["Paymob request rejected.", { status: 422 }]]);
  } finally {
    console.warn = original;
  }
});

test("malformed provider data is a retryable dependency error, not a caller input rejection", async () => {
  const f = billingFixture();
  await f.setup();
  const result = await f.service.checkout(student, checkoutInput());
  const order = await f.stored(result.order.id);
  const malformedIntention = createPaymobClient(f.config, (async () =>
    Response.json({
      id: "pi_fixture",
      intention_order_id: "invalid",
      client_secret: "fixture-only",
    })) as typeof fetch);
  await assert.rejects(
    () =>
      malformedIntention.createIntention(
        order,
        checkoutInput().billing,
        student.email,
      ),
    status(503),
  );
  const malformedInquiry = createPaymobClient(f.config, (async (url) =>
    String(url).endsWith("/api/auth/tokens")
      ? Response.json({ token: "fixture-token" })
      : Response.json({
          ...f.raw(result.order.id),
          success: "true",
        })) as typeof fetch);
  await assert.rejects(() => malformedInquiry.inquire(order), status(503));
});
