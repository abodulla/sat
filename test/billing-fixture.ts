import { createHmac } from "node:crypto";
import type { BillingOrder, BillingPlanInput } from "../lib/domain/billing.ts";
import {
  createBillingService,
  type BillingActor,
} from "../lib/server/billing/engine.ts";
import {
  createPaymobClient,
  type PaymobConfig,
} from "../lib/server/billing/paymob.ts";
import type { KeyValueStore } from "../lib/server/storage/types.ts";

export const student: BillingActor = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Fixture Student",
  email: "student@example.test",
  role: "student",
};
export const parent: BillingActor = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Fixture Parent",
  email: "parent@example.test",
  role: "parent",
};
export const administrator: BillingActor = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Fixture Admin",
  email: "admin@example.test",
  role: "admin",
};
export const anotherStudent: BillingActor = {
  id: "44444444-4444-4444-8444-444444444444",
  name: "Other Student",
  email: "other@example.test",
  role: "student",
};
export const plan: BillingPlanInput = {
  id: "fixture-pass",
  name: "Fixture pass",
  description: "Isolated test offering only.",
  amountCents: 4300,
  durationDays: 30,
  active: true,
  features: ["Configured service"],
};
export const requestKey = "55555555-5555-4555-8555-555555555555";
export const nextRequestKey = "66666666-6666-4666-8666-666666666666";
export const checkoutInput = (overrides: Record<string, unknown> = {}) => ({
  planId: plan.id,
  catalogRevision: 1,
  requestKey,
  billing: {
    firstName: "Fixture",
    lastName: "Payer",
    phoneNumber: "+201000000001",
  },
  ...overrides,
});

type Fault = {
  key: string;
  operation: "get" | "nx" | "cas";
  afterCommit?: boolean;
};
export class MemoryBillingStore implements KeyValueStore {
  values = new Map<string, unknown>();
  writes: string[] = [];
  faults: Fault[] = [];
  limited = false;
  fault(key: string, operation: Fault["operation"], afterCommit = false) {
    this.faults.push({ key, operation, afterCommit });
  }
  private take(key: string, operation: Fault["operation"]) {
    const index = this.faults.findIndex(
      (fault) => fault.key === key && fault.operation === operation,
    );
    return index < 0 ? undefined : this.faults.splice(index, 1)[0];
  }
  async get<T>(key: string): Promise<T | null> {
    if (this.take(key, "get")) throw new Error("Injected read failure.");
    return this.values.has(key)
      ? (structuredClone(this.values.get(key)) as T)
      : null;
  }
  async set(key: string, value: unknown) {
    this.writes.push(key);
    this.values.set(key, structuredClone(value));
  }
  async setIfAbsent(key: string, value: unknown) {
    this.writes.push(key);
    const fault = this.take(key, "nx");
    if (fault && !fault.afterCommit)
      throw new Error("Injected storage failure.");
    if (this.values.has(key)) return false;
    this.values.set(key, structuredClone(value));
    if (fault) throw new Error("Injected lost response.");
    return true;
  }
  async compareAndSet(key: string, previous: unknown, value: unknown) {
    this.writes.push(key);
    const fault = this.take(key, "cas");
    if (fault && !fault.afterCommit)
      throw new Error("Injected storage failure.");
    if (JSON.stringify(this.values.get(key)) !== JSON.stringify(previous))
      return false;
    this.values.set(key, structuredClone(value));
    if (fault) throw new Error("Injected lost response.");
    return true;
  }
  async delete(key: string) {
    this.writes.push(key);
    this.values.delete(key);
  }
  async isRateLimited() {
    return this.limited;
  }
}

export type RawTransaction = ReturnType<typeof rawTransaction>;
export function rawTransaction(overrides: Record<string, unknown> = {}) {
  return {
    id: 192036465,
    pending: false,
    amount_cents: 100000,
    success: true,
    is_auth: false,
    is_capture: false,
    is_standalone_payment: true,
    is_voided: false,
    is_refunded: false,
    is_3d_secure: true,
    integration_id: 4097558,
    has_parent_transaction: false,
    order: { id: 217503754, merchant_order_id: "fixture-reference" },
    created_at: "2024-06-13T11:33:44.592345",
    currency: "EGP",
    source_data: { pan: "2346", sub_type: "MasterCard", type: "card" },
    error_occured: false,
    owner: 302852,
    is_live: true,
    refunded_amount_cents: 0,
    ...overrides,
  };
}

/** Independent test encoder following the published Paymob POST HMAC field order. */
export function signature(raw: RawTransaction, secret = "fixture-hmac") {
  return createHmac("sha512", secret)
    .update(
      [
        raw.amount_cents,
        raw.created_at,
        raw.currency,
        raw.error_occured,
        raw.has_parent_transaction,
        raw.id,
        raw.integration_id,
        raw.is_3d_secure,
        raw.is_auth,
        raw.is_capture,
        raw.is_refunded,
        raw.is_standalone_payment,
        raw.is_voided,
        raw.order.id,
        raw.owner,
        raw.pending,
        raw.source_data.pan,
        raw.source_data.sub_type,
        raw.source_data.type,
        raw.success,
      ].join(""),
    )
    .digest("hex");
}

export function billingFixture(mode: "live" | "test" = "live") {
  const store = new MemoryBillingStore();
  const accounts = new Map(
    [student, parent, administrator, anotherStudent].map((account) => [
      account.id,
      account,
    ]),
  );
  const state = {
    time: "2026-12-05T10:00:00.000Z",
    approved: true,
    approvalChecks: 0,
    revokeOnCheck: 0,
    available: true,
    failCreateAfterAcceptance: false,
    failInquiry: false,
    intentionGate: undefined as Promise<void> | undefined,
  };
  const config: PaymobConfig = {
    enabled: true,
    mode,
    secretKey: "fixture-secret",
    publicKey: "fixture-public",
    apiKey: "fixture-api",
    hmacSecret: "fixture-hmac",
    integrationIds: [9001],
    publicOrigin: "https://sat.example.test",
  };
  const calls: {
    path: string;
    method: string;
    input: Record<string, unknown> | null;
    headers: Headers;
  }[] = [];
  const transactions = new Map<string, RawTransaction>();
  let intentionCount = 0;
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(url)).pathname;
    const input =
      typeof init?.body === "string"
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : null;
    calls.push({
      path,
      method: init?.method ?? "GET",
      input,
      headers: new Headers(init?.headers),
    });
    if (path === "/v1/intention/") {
      intentionCount += 1;
      const raw = rawTransaction({
        id: 10000 + intentionCount,
        order: {
          id: 1000 + intentionCount,
          merchant_order_id: input?.special_reference,
        },
        amount_cents: input?.amount,
        pending: true,
        success: false,
        integration_id: 9001,
        is_live: mode === "live",
        created_at: state.time,
      });
      transactions.set(String(raw.id), raw);
      await state.intentionGate;
      if (state.failCreateAfterAcceptance)
        throw new Error("Injected response loss after intention acceptance.");
      return Response.json(
        {
          id: "pi_fixture_" + intentionCount,
          intention_order_id: raw.order.id,
          client_secret: "fixture_client_" + intentionCount,
          special_reference: input?.special_reference,
        },
        { status: 201 },
      );
    }
    if (path === "/api/auth/tokens") {
      if (state.failInquiry) throw new Error("Injected inquiry outage.");
      return Response.json({ token: "fixture-token" });
    }
    let raw: RawTransaction | undefined;
    if (path.startsWith("/api/acceptance/transactions/"))
      raw = transactions.get(path.split("/").at(-1)!);
    else if (path === "/api/ecommerce/orders/transaction_inquiry") {
      raw = [...transactions.values()]
        .reverse()
        .find((transaction) =>
          input?.order_id
            ? String(transaction.order.id) === input.order_id
            : transaction.order.merchant_order_id === input?.merchant_order_id,
        );
    } else throw new Error("Unexpected provider fixture endpoint.");
    return raw
      ? Response.json(raw)
      : Response.json({ error: "No fixture transaction." }, { status: 404 });
  }) as typeof fetch;
  const service = createBillingService({
    store,
    configuration: () => ({
      enabled: config.enabled,
      checkoutAvailable: state.available && config.enabled,
      mode,
      currency: "EGP",
      missing: [],
      config,
    }),
    account: async (id) => accounts.get(id) ?? null,
    approvedGift: async (parentId, studentId) => {
      state.approvalChecks += 1;
      return (
        state.approved &&
        state.approvalChecks !== state.revokeOnCheck &&
        parentId === parent.id &&
        studentId === student.id
      );
    },
    recipients: async (id) =>
      state.approved && id === parent.id
        ? [{ id: student.id, name: student.name }]
        : [],
    client: (config) => createPaymobClient(config, fetcher),
    now: () => new Date(state.time),
  });
  return {
    service,
    store,
    accounts,
    state,
    config,
    calls,
    transactions,
    get intentionCount() {
      return intentionCount;
    },
    async setup() {
      await service.savePlan(administrator, 0, plan);
    },
    raw(orderId: string) {
      const transaction = [...transactions.values()].find(
        (item) => item.order.merchant_order_id === orderId,
      );
      if (!transaction) throw new Error("Missing fixture transaction.");
      return transaction;
    },
    paid(orderId: string) {
      const transaction = this.raw(orderId);
      Object.assign(transaction, { pending: false, success: true });
      return transaction;
    },
    callback(raw: RawTransaction) {
      return service.callback(
        { type: "TRANSACTION", obj: structuredClone(raw) },
        signature(raw),
      );
    },
    async stored(orderId: string) {
      return (await store.get<BillingOrder>("billing:v1:order:" + orderId))!;
    },
  };
}
