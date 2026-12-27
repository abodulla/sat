import test from "node:test";
import { isolatedGiftRuntime } from "../lib/server/family-gift-runtime.ts";
import assert from "node:assert/strict";
import {
  changeGift,
  giftView,
  giftActive,
  type GiftContext,
  type Gift,
} from "../lib/domain/family-gifts.ts";
import { isActiveBillingPass } from "../lib/domain/billing.ts";
import { resolveStudentEntitlements } from "../lib/domain/student-entitlements.ts";
import { retryAtomicUpdate } from "../lib/domain/atomic-update.ts";

const day = 86_400_000;
function fixture() {
  const context: GiftContext = {
    buyerId: "parent",
    recipient: { id: "learner", name: "Selected learner" },
    connection: "connection-a",
    now: Date.UTC(2030, 0, 1),
    plans: [
      {
        id: "practice",
        name: "Practice",
        active: true,
        durationDays: 30,
        amountCents: 10000,
        currency: "EGP",
        description: "Isolated plan",
        features: ["Tutoring"],
        entitlements: { tutor: 12, agent: 8, coach: 10 },
      },
    ],
  };
  const gifts: Gift[] = [];
  let revision = 0;
  const act = (
    action: string,
    params: Record<string, unknown> = {},
    id = "a",
  ) =>
    changeGift(gifts, context, { action, ...params }, id, String(++revision));
  const preview = (id = "a") => act("preview", { planId: "practice" }, id);
  const view = () => giftView(gifts, context);
  const at = (offset: number) => new Date(context.now + offset).toISOString();
  return { context, gifts, act, preview, view, at };
}

test("preview and callback bind to current recipient, consent, plan and buyer", () => {
  const { context, gifts, act, preview, view } = fixture();
  assert.equal(preview(), true);
  assert.equal(preview(), false);
  assert.equal(view().gifts.length, 1);
  assert.equal(gifts[0].order.pass, undefined);
  for (const overrides of [
    { buyerId: "another" },
    { recipient: { id: "sibling", name: "Not selected" } },
    { connection: "new approval" },
  ]) {
    const other = { ...context, ...overrides };
    assert.deepEqual(giftView(gifts, other).gifts, []);
    assert.throws(
      () => changeGift(gifts, other, { action: "callback" }, "a", "rev"),
      /unavailable/,
    );
  }
  context.plans[0].durationDays = 31;
  assert.throws(() => act("callback"), /expired/);
  context.plans[0].durationDays = 30;
  context.now += 15 * 60_000;
  assert.throws(() => act("callback"), /expired/);
  assert.equal(view().gifts.length, 0);
  assert.equal(gifts[0].order.transactions.length, 0);
});

test("overlaps retain independent expiry and the strongest remaining allowance, never live access", () => {
  const { context, gifts, act, preview, view, at } = fixture();
  preview();
  const end = at(30 * day);
  act("callback", { mode: "live", amountCents: 1, beneficiaryId: "other" });
  assert.equal(gifts[0].order.transactions[0].amountCents, 10000);
  assert.equal(isActiveBillingPass(gifts[0].order, context.now), false);
  context.now += day;
  context.plans[0].entitlements = { tutor: 8, agent: 10, coach: 0 };
  preview("b");
  assert.equal(view().gifts[0].overlap, true);
  assert.deepEqual(view().gifts[0].hourly, { tutor: 12, agent: 10, coach: 10 });
  act("callback", {}, "b");
  const allowances = () =>
    resolveStudentEntitlements(
      gifts.filter((g) => giftActive(g, context.now)).map((g) => g.order.plan),
    ).features;
  assert.deepEqual(allowances(), { tutor: 12, agent: 10, coach: 10 });
  context.now = Date.parse(end);
  assert.deepEqual(allowances(), { tutor: 8, agent: 10, coach: 0 });
  assert.deepEqual(view().gifts[0].hourly, allowances());
  assert.equal(view().gifts[1].hourly, null);
  assert.equal(act("callback"), false);
  assert.equal(view().gifts[1].endsAt, end);
  assert.equal(view().gifts[1].active, false);
  assert.throws(
    () => act("schedule", { revision: null, sendAt: at(1000) }),
    /active gift/,
  );
  context.now += day;
  assert.deepEqual(allowances(), { tutor: 5, agent: 3, coach: 0 });
});

test("editing, cancellation, due time and expiry protect a single optional message", () => {
  const { context, gifts, act, preview, at } = fixture();
  preview();
  assert.throws(
    () => act("schedule", { revision: null, sendAt: at(1000) }),
    /active gift/,
  );
  act("callback");
  for (const sendAt of ["today", at(-1), at(0), at(30 * day)]) {
    assert.throws(
      () => act("schedule", { revision: null, sendAt }),
      /future time/,
    );
  }
  const initial = { revision: null, sendAt: at(100) };
  assert.throws(
    () => act("schedule", { ...initial, text: "x".repeat(401) }),
    /400/,
  );
  act("schedule", initial);
  assert.equal(act("schedule", initial), false);
  const message = () => gifts[0].message!;
  assert.equal(message().text, "");
  const previous = message().revision;
  act("schedule", {
    revision: previous,
    sendAt: at(200),
    text: "You can do this!",
  });
  assert.throws(() => act("cancel", { revision: previous }), /changed/);
  context.now += 100;
  assert.throws(() => act("deliver"), /not due/);
  const cancellation = { revision: message().revision };
  act("cancel", cancellation);
  assert.equal(act("cancel", cancellation), false);
  assert.equal(message().text, "");
  context.now += 100;
  assert.throws(() => act("deliver"), /not due/);
  act("schedule", { revision: message().revision, sendAt: at(500) });
  context.now += 30 * day;
  assert.throws(() => act("deliver"), /active gift/);
});

test("racing callbacks and simulated delivery retries commit one transaction and one receipt", async () => {
  const { context, gifts, act, preview, at } = fixture();
  preview();
  let saved = structuredClone(gifts);
  const race = async (action: string) => {
    const changed = await Promise.all(
      ["r1", "r2", "r3"].map((rev) =>
        retryAtomicUpdate<Gift[], boolean>(
          async () => saved,
          (old) => {
            const applied = changeGift(old!, context, { action }, "a", rev);
            return { result: applied, next: applied ? old! : undefined };
          },
          async (old, next) => {
            if (old !== saved) return false;
            saved = next;
            return true;
          },
        ),
      ),
    );
    assert.equal(changed.filter(Boolean).length, 1);
    gifts[0] = saved[0];
  };
  await race("callback");
  assert.equal(saved[0].order.transactions.length, 1);
  act("schedule", { sendAt: at(500), revision: null, text: "Good luck" });
  context.now += 500;
  await race("deliver");
  const receipt = structuredClone(saved[0].message);
  assert.equal(receipt?.deliveredAt, at(0));
  context.now += 1000;
  assert.equal(act("deliver"), false);
  assert.throws(
    () => act("cancel", { revision: receipt?.revision }),
    /changed/,
  );
  assert.deepEqual(saved[0].message, receipt);
});

test("gift simulations stay closed for live, staging, hosted and remote storage", () => {
  const env = {
    PAYMOB_MODE: "test",
    PAYMOB_INTEGRATION_IDS: "9001",
    SAT_PAYMOB_TEST_MODE: "isolated-http-fixture",
    SAT_PAYMOB_FIXTURE_URL: "http://127.0.0.1:5179",
    SAT_PUBLIC_BASE_URL: "http://127.0.0.1:3000",
    UPSTASH_REDIS_REST_URL: "http://127.0.0.1:5178",
  };
  assert.equal(isolatedGiftRuntime(env, "redis"), true);
  assert.equal(isolatedGiftRuntime(env, "private-blob"), false);
  for (const override of [
    { VERCEL: "1" },
    { SAT_STAGING: "1" },
    { PAYMOB_MODE: "live" },
    { SAT_PAYMOB_FIXTURE_URL: "https://merchant.example.test" },
    { UPSTASH_REDIS_REST_URL: "https://database.example.test" },
    { SAT_PUBLIC_BASE_URL: "https://public.example.test" },
  ]) {
    assert.equal(isolatedGiftRuntime({ ...env, ...override }, "redis"), false);
  }
  const dev = { NODE_ENV: "development" };
  assert.equal(isolatedGiftRuntime(dev, "local-file-dev"), true);
  assert.equal(
    isolatedGiftRuntime({ ...dev, PAYMOB_MODE: "live" }, "local-file-dev"),
    false,
  );
  assert.equal(
    isolatedGiftRuntime(
      { ...dev, UPSTASH_REDIS_REST_TOKEN: "configured" },
      "local-file-dev",
    ),
    false,
  );
});
