import test from "node:test";
import assert from "node:assert/strict";
import {
  beginBillingCheckoutAttempt,
  readBillingCheckoutAttempt,
  rejectBillingCheckoutAttempt,
  clearBillingCheckoutAttempt,
  type CheckoutStorage,
  type CheckoutSelection,
} from "../lib/domain/billing-checkout.ts";
import { billingOrderId } from "../lib/server/billing/engine.ts";

const account = "11111111-1111-4111-8111-111111111111";
const requestKey = "55555555-5555-4555-8555-555555555555";
const nextRequestKey = "66666666-6666-4666-8666-666666666666";
const chosen = { planId: "fixture-pass", catalogRevision: 3 };
function fixture() {
  const values = new Map<string, string>();
  const storage: CheckoutStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
  return { values, storage };
}

test("a reload reuses the same checkout UUID and derived server order identity", async () => {
  const f = fixture();
  const first = await beginBillingCheckoutAttempt(
    f.storage,
    account,
    chosen,
    () => requestKey,
  );
  assert.equal(first.orderId, billingOrderId(account, requestKey));
  assert.deepEqual(readBillingCheckoutAttempt(f.storage, account), first);
  const afterReload = await beginBillingCheckoutAttempt(
    f.storage,
    account,
    chosen,
    () => {
      throw new Error("A reload must not create a new UUID.");
    },
  );
  assert.deepEqual(afterReload, first);
});

test("saved attempts contain no payer details or checkout provider credentials", async () => {
  const f = fixture();
  const supplied = {
    ...chosen,
    firstName: "Private",
    lastName: "Payer",
    phoneNumber: "+201000000001",
    email: "private@example.test",
    checkoutUrl: "https://example.test/?clientSecret=private",
  };
  await beginBillingCheckoutAttempt(
    f.storage,
    account,
    supplied as CheckoutSelection,
    () => requestKey,
  );
  const saved = [...f.values.values()][0];
  assert.deepEqual(Object.keys(JSON.parse(saved)).sort(), [
    "catalogRevision",
    "orderId",
    "planId",
    "rejectedBeforeCheckout",
    "requestKey",
    "version",
  ]);
  assert.doesNotMatch(
    saved,
    /Private|Payer|phone|email|clientSecret|checkoutUrl/,
  );
});

test("changing a selection cannot silently replace an unresolved checkout", async () => {
  const f = fixture();
  const first = await beginBillingCheckoutAttempt(
    f.storage,
    account,
    chosen,
    () => requestKey,
  );
  await assert.rejects(
    () =>
      beginBillingCheckoutAttempt(
        f.storage,
        account,
        { ...chosen, planId: "another-pass" },
        () => nextRequestKey,
      ),
    /already saved/,
  );
  for (const status of ["pending", "review_required"] as const)
    assert.throws(
      () =>
        clearBillingCheckoutAttempt(f.storage, account, {
          id: first.orderId,
          status,
        }),
      /unresolved/,
    );
  assert.deepEqual(readBillingCheckoutAttempt(f.storage, account), first);
});

test("another purchase requires an explicit clear after a matching terminal order", async () => {
  const f = fixture();
  const first = await beginBillingCheckoutAttempt(
    f.storage,
    account,
    chosen,
    () => requestKey,
  );
  assert.throws(
    () =>
      clearBillingCheckoutAttempt(f.storage, account, {
        id: billingOrderId(account, nextRequestKey),
        status: "paid",
      }),
    /unresolved/,
  );
  clearBillingCheckoutAttempt(f.storage, account, {
    id: first.orderId,
    status: "paid",
  });
  assert.equal(readBillingCheckoutAttempt(f.storage, account), null);
  const next = await beginBillingCheckoutAttempt(
    f.storage,
    account,
    chosen,
    () => nextRequestKey,
  );
  assert.notEqual(next.orderId, first.orderId);
});

test("a definite pre-check rejection can be explicitly cleared, while a retry reserves it again", async () => {
  const f = fixture();
  await beginBillingCheckoutAttempt(
    f.storage,
    account,
    chosen,
    () => requestKey,
  );
  rejectBillingCheckoutAttempt(f.storage, account, requestKey);
  assert.equal(
    readBillingCheckoutAttempt(f.storage, account)?.rejectedBeforeCheckout,
    true,
  );
  assert.throws(
    () =>
      clearBillingCheckoutAttempt(f.storage, account, {
        id: billingOrderId(account, requestKey),
        status: "pending",
      }),
    /unresolved/,
    "A subsequently discovered pending order overrides an earlier rejection hint.",
  );
  await beginBillingCheckoutAttempt(f.storage, account, chosen);
  assert.equal(
    readBillingCheckoutAttempt(f.storage, account)?.rejectedBeforeCheckout,
    false,
  );
  assert.throws(
    () => clearBillingCheckoutAttempt(f.storage, account),
    /unresolved/,
  );
  rejectBillingCheckoutAttempt(f.storage, account, requestKey);
  clearBillingCheckoutAttempt(f.storage, account);
  assert.equal(f.values.size, 0);
});

test("failed storage writes stop checkout and an exact lost-response read-back can recover", async () => {
  const before = fixture();
  before.storage.setItem = () => {
    throw new Error("Injected quota failure.");
  };
  await assert.rejects(
    () =>
      beginBillingCheckoutAttempt(
        before.storage,
        account,
        chosen,
        () => requestKey,
      ),
    /could not retain/,
  );
  assert.equal(before.values.size, 0);
  const after = fixture();
  after.storage.setItem = (key, value) => {
    after.values.set(key, value);
    throw new Error("Injected response failure.");
  };
  const saved = await beginBillingCheckoutAttempt(
    after.storage,
    account,
    chosen,
    () => requestKey,
  );
  assert.equal(
    readBillingCheckoutAttempt(after.storage, account)?.requestKey,
    saved.requestKey,
  );
});

test("corrupt saved attempts are retained for review instead of overwritten with a new payment", async () => {
  const f = fixture();
  f.values.set("sat-studio:billing-attempt:v1:" + account, "{corrupt");
  await assert.rejects(
    () =>
      beginBillingCheckoutAttempt(f.storage, account, chosen, () => requestKey),
    /could not be read/,
  );
  assert.equal([...f.values.values()][0], "{corrupt");
});

test("concurrent views reserve one attempt and separate accounts use separate entries", async () => {
  const f = fixture();
  const attempts = await Promise.all([
    beginBillingCheckoutAttempt(f.storage, account, chosen, () => requestKey),
    beginBillingCheckoutAttempt(
      f.storage,
      account,
      chosen,
      () => nextRequestKey,
    ),
  ]);
  assert.equal(attempts[0].requestKey, attempts[1].requestKey);
  await beginBillingCheckoutAttempt(
    f.storage,
    "other-account",
    chosen,
    () => nextRequestKey,
  );
  assert.equal(f.values.size, 2);
});
