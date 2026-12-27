import { createHash, randomUUID } from "node:crypto";
import { retryAtomicUpdate } from "../../domain/atomic-update.ts";
import {
  applyBillingTransaction,
  adminBillingOrder,
  isBillingOrderId,
  isActiveBillingPass,
  parseBillingCustomer,
  parseBillingPlan,
  publicBillingOrder,
  publicBillingPass,
  publicBillingPlan,
  type BillingCatalog,
  type BillingOrder,
  type BillingTransaction,
} from "../../domain/billing.ts";
import { resolveStudentEntitlements } from "../../domain/student-entitlements.ts";
import type { KeyValueStore } from "../storage/types.ts";
import { ApplicationError } from "../errors.ts";
import {
  billingTransaction,
  createPaymobClient,
  transactionMatchesOrder,
  verifyPaymobCallback,
  type PaymobClient,
  type PaymobConfig,
  type PaymobConfiguration,
  type PaymobTransaction,
} from "./paymob.ts";

export type BillingActor = {
  id: string;
  name: string;
  email: string;
  role?: string;
};
export type BillingRecipient = { id: string; name: string };
export type BillingDependencies = {
  store: KeyValueStore;
  configuration: () => PaymobConfiguration;
  currentAdmin?: (id: string) => Promise<boolean>;
  account: (id: string) => Promise<BillingActor | null>;
  approvedGift: (parentId: string, studentId: string) => Promise<boolean>;
  recipients: (parentId: string) => Promise<BillingRecipient[]>;
  client?: (config: PaymobConfig) => PaymobClient;
  now?: () => Date;
};

const CATALOG_KEY = "billing:v1:catalog";
const ADMIN_INDEX = "billing:v1:recent-orders";
const orderKey = (id: string) => "billing:v1:order:" + id;
const buyerIndex = (id: string) => "billing:v1:buyer:" + id;
const beneficiaryIndex = (id: string) => "billing:v1:beneficiary:" + id;
const providerIndex = (id: string) => "billing:v1:paymob-order:" + id;
const transactionIndex = (id: string) => "billing:v1:paymob-transaction:" + id;
const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
const sameValue = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Deterministic order identity makes retries safe without a separate reservation key. */
export function billingOrderId(buyerId: string, requestKey: string): string {
  return (
    "sat_" +
    createHash("sha256")
      .update(buyerId + ":" + requestKey.toLowerCase())
      .digest("hex")
      .slice(0, 40)
  );
}

function parsed<T>(parse: (value: unknown) => T, value: unknown): T {
  try {
    return parse(value);
  } catch (error) {
    if (error instanceof TypeError)
      throw new ApplicationError(error.message, 400);
    throw error;
  }
}

export function createBillingService(dependencies: BillingDependencies) {
  const { store } = dependencies;
  const now = () => (dependencies.now?.() ?? new Date()).toISOString();
  const client = dependencies.client ?? createPaymobClient;

  function configuration() {
    const state = dependencies.configuration();
    return {
      enabled: state.enabled,
      checkoutAvailable: state.checkoutAvailable,
      mode: state.mode,
      currency: state.currency,
      missing: state.missing,
    };
  }
  function configured(checkout = false): PaymobConfig {
    const state = dependencies.configuration();
    if (!state.config || (checkout && !state.checkoutAvailable))
      throw new ApplicationError(
        "Payments are not available yet. Please contact the platform administrator.",
        503,
      );
    return state.config;
  }
  function purchaser(actor: BillingActor) {
    if (actor.role !== "student" && actor.role !== "parent")
      throw new ApplicationError(
        "Plan purchases are available to students and parents.",
        403,
      );
  }
  function admin(actor: BillingActor) {
    if (actor.role !== "admin")
      throw new ApplicationError("Administrator access required.", 403);
  }
  async function confirmAdmin(actor: BillingActor) {
    const authorized = dependencies.currentAdmin
      ? await dependencies.currentAdmin(actor.id)
      : (await dependencies.account(actor.id))?.role === "admin";
    if (!authorized) throw new ApplicationError("Administrator access changed.", 403);
  }
  async function throttled(key: string, max: number, seconds: number) {
    if (await store.isRateLimited("billing:" + key, max, seconds))
      throw new ApplicationError(
        "Too many payment requests. Please wait before retrying.",
        429,
      );
  }

  /** Confirm an ambiguous response only against the exact value this request wrote. */
  async function conditionalWrite<T>(
    key: string,
    previous: T | null,
    next: T,
  ): Promise<boolean> {
    try {
      return previous === null
        ? await store.setIfAbsent(key, next)
        : await store.compareAndSet(key, previous, next);
    } catch (error) {
      try {
        if (sameValue(await store.get<T>(key), next)) return true;
      } catch {}
      throw error;
    }
  }
  async function update<T, R>(
    key: string,
    change: (snapshot: T | null) => { next?: T; result: R },
    beforeWrite?: () => Promise<void>,
  ): Promise<R> {
    return retryAtomicUpdate(
      () => store.get<T>(key),
      change,
      async (old, next) => {
        if (beforeWrite) await beforeWrite();
        return conditionalWrite(key, old, next);
      },
    );
  }
  async function catalog(): Promise<BillingCatalog> {
    return (
      (await store.get<BillingCatalog>(CATALOG_KEY)) ?? {
        revision: 0,
        plans: [],
      }
    );
  }
  async function readOrder(id: unknown): Promise<BillingOrder> {
    if (!isBillingOrderId(id))
      throw new ApplicationError("Choose a valid order.", 400);
    const order = await store.get<BillingOrder>(orderKey(id));
    if (!order || order.id !== id || order.version !== 1)
      throw new ApplicationError("Order not found.", 404);
    return order;
  }
  async function ownedOrder(
    actor: BillingActor,
    id: unknown,
  ): Promise<BillingOrder> {
    const order = await readOrder(id);
    if (order.buyerId !== actor.id)
      throw new ApplicationError("Order not found.", 404);
    return order;
  }
  async function appendIndex(key: string, id: string, recentOnly = false) {
    await update<string[], void>(key, (old) => {
      const ids = old ?? [];
      if (ids.includes(id)) return { result: undefined };
      // Never silently discard a buyer's history or a beneficiary's pass index.
      // This conservative limit fails before any provider request is made.
      if (!recentOnly && ids.length >= 1000)
        throw new ApplicationError(
          "This account's payment history needs administrator maintenance before another order can be created.",
          409,
        );
      return {
        result: undefined,
        next: recentOnly ? [...ids, id].slice(-200) : [...ids, id],
      };
    });
  }
  async function indexOrder(order: BillingOrder) {
    await appendIndex(buyerIndex(order.buyerId), order.id);
    await appendIndex(beneficiaryIndex(order.beneficiaryId), order.id);
    await appendIndex(ADMIN_INDEX, order.id, true);
  }
  async function bindIndex(key: string, orderId: string) {
    if (await conditionalWrite(key, null, orderId)) return;
    if ((await store.get<string>(key)) !== orderId)
      throw new ApplicationError(
        "This provider payment is already linked to another order. Administrator review is required.",
        409,
      );
  }
  async function bindProviderOrder(
    id: string,
    providerOrderId: string,
  ): Promise<BillingOrder> {
    const order = await update<BillingOrder, BillingOrder>(
      orderKey(id),
      (old) => {
        if (!old) throw new ApplicationError("Order not found.", 404);
        if (old.providerOrderId && old.providerOrderId !== providerOrderId)
          throw new ApplicationError(
            "The provider transaction does not match this order.",
            409,
          );
        if (old.providerOrderId) return { result: old };
        const next = { ...old, providerOrderId, updatedAt: now() };
        return { next, result: next };
      },
    );
    await bindIndex(providerIndex(providerOrderId), order.id);
    return order;
  }
  async function ordersAt(key: string): Promise<BillingOrder[]> {
    const ids = [...new Set((await store.get<string[]>(key)) ?? [])];
    const orders: BillingOrder[] = [];
    // Bound storage concurrency without truncating personal history or active passes.
    for (let offset = 0; offset < ids.length; offset += 25) {
      const records = await Promise.all(
        ids
          .slice(offset, offset + 25)
          .filter(isBillingOrderId)
          .map((id) => store.get<BillingOrder>(orderKey(id))),
      );
      orders.push(
        ...records.filter(
          (order): order is BillingOrder =>
            order !== null && order.version === 1,
        ),
      );
    }
    return orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async function beneficiary(
    actor: BillingActor,
    input: unknown,
  ): Promise<BillingActor> {
    purchaser(actor);
    if (actor.role === "student") {
      if (input !== undefined && input !== actor.id)
        throw new ApplicationError(
          "Students can purchase a plan for their own account.",
          403,
        );
      return actor;
    }
    if (!uuid(input) || !(await dependencies.approvedGift(actor.id, input)))
      throw new ApplicationError(
        "Choose a student with a currently approved parent connection.",
        403,
      );
    const student = await dependencies.account(input);
    if (!student || student.role !== "student")
      throw new ApplicationError(
        "Choose a student with a currently approved parent connection.",
        403,
      );
    return student;
  }
  async function checkoutResult(order: BillingOrder) {
    // Repair a missing provider index after an interrupted checkout write.
    if (order.providerOrderId)
      await bindIndex(providerIndex(order.providerOrderId), order.id);
    const settings = dependencies.configuration();
    const available =
      settings.checkoutAvailable &&
      settings.mode === order.mode &&
      order.checkoutState === "ready" &&
      order.checkoutUrl &&
      Date.parse(order.checkoutExpiresAt ?? "") > Date.parse(now()) &&
      (order.status === "pending" || order.status === "failed");
    return {
      order: publicBillingOrder(order, Date.parse(now())),
      checkoutUrl: available ? order.checkoutUrl! : null,
    };
  }
  async function recordTransaction(
    orderId: string,
    transaction: BillingTransaction,
    failedPaidInquiry = false,
  ) {
    // A transaction ID can never credit two internal orders, including concurrent callbacks.
    await bindIndex(transactionIndex(transaction.id), orderId);
    return update<BillingOrder, BillingOrder>(orderKey(orderId), (old) => {
      if (!old) throw new ApplicationError("Order not found.", 404);
      if (old.amountCents !== transaction.amountCents)
        throw new ApplicationError(
          "The payment amount does not match this order.",
          409,
        );
      // A concurrent duplicate inquiry can time out after another request
      // verified this charge. Never suspend it solely for that stale timeout.
      // Refund observations still require independent confirmation.
      if (failedPaidInquiry && old.transactions.some(t =>
        t.id === transaction.id && t.source === "inquiry" && ["paid","partially_refunded"].includes(t.status)
      )) return { result: old };
      const next = applyBillingTransaction(old, transaction, now());
      return { result: next, ...(next === old ? {} : { next }) };
    });
  }
  function matches(transaction: PaymobTransaction, order: BillingOrder) {
    if (!transactionMatchesOrder(transaction, order))
      throw new ApplicationError(
        "The provider transaction does not match this order.",
        409,
      );
  }
  async function reconcileOrder(
    order: BillingOrder,
    provider: PaymobClient,
    transactionId?: string,
  ): Promise<BillingOrder> {
    const result = await provider.inquire(order, transactionId);
    if (!result && transactionId)
      throw new ApplicationError(
        "This provider transaction could not be found. The saved order state has been retained.",
        404,
      );
    if (!result) return order; // No observed transaction is still pending, never a fabricated failure.
    if (transactionId && result.transaction.id !== transactionId)
      throw new ApplicationError(
        "The provider transaction does not match this inquiry.",
        409,
      );
    const candidate = order.providerOrderId
      ? order
      : { ...order, providerOrderId: result.transaction.orderId };
    matches(result.transaction, candidate);
    // An authenticated inquiry must verify the special_reference before this binding.
    const bound = await bindProviderOrder(order.id, result.transaction.orderId);
    return recordTransaction(
      bound.id,
      billingTransaction(result.transaction, now(), result),
    );
  }

  return {
    async plans() {
      const current = await catalog(),
        state = configuration();
      return {
        revision: current.revision,
        plans: current.plans
          .filter((plan) => plan.active)
          .map(publicBillingPlan),
        checkoutAvailable: state.checkoutAvailable,
        mode: state.mode,
        currency: state.currency,
      };
    },
    async adminPlans(actor: BillingActor) {
      admin(actor);
      const current = await catalog();
      await confirmAdmin(actor);
      return { ...current, configuration: configuration() };
    },
    async savePlan(
      actor: BillingActor,
      expectedRevision: unknown,
      input: unknown,
    ) {
      admin(actor);
      if (
        !Number.isSafeInteger(expectedRevision) ||
        Number(expectedRevision) < 0
      )
        throw new ApplicationError(
          "Reload the current plan catalog before saving.",
          400,
        );
      const plan = parsed(parseBillingPlan, input),
        timestamp = now();
      const next = await update<BillingCatalog, BillingCatalog>(
        CATALOG_KEY,
        (old) => {
          const current = old ?? { revision: 0, plans: [] };
          if (current.revision !== expectedRevision)
            throw new ApplicationError(
              "The plan catalog changed elsewhere. Reload it before saving.",
              409,
            );
          const previous = current.plans.find((item) => item.id === plan.id);
          if (!previous && current.plans.length >= 50)
            throw new ApplicationError(
              "The plan catalog supports up to 50 plans.",
              400,
            );
          const saved = {
            ...plan,
            ...(plan.entitlements === undefined && previous?.entitlements && { entitlements: previous.entitlements }),
            currency: "EGP" as const,
            createdAt: previous?.createdAt ?? timestamp,
            updatedAt: timestamp,
            updatedBy: actor.id,
          };
          const value = {
            revision: current.revision + 1,
            plans: previous
              ? current.plans.map((item) =>
                  item.id === saved.id ? saved : item,
                )
              : [...current.plans, saved],
          };
          return { next: value, result: value };
        },
        () => confirmAdmin(actor),
      );
      return { ...next, configuration: configuration() };
    },
    async studentPlanAccess(accountId: string) {
      const received = await ordersAt(beneficiaryIndex(accountId));
      const time = Date.parse(now());
      const active = received.filter(order =>
        order.beneficiaryId === accountId && isActiveBillingPass(order, time)
      );
      return {
        ...resolveStudentEntitlements(active.map(order => order.plan)),
        coverage: active.map(order => ({
          source: order.buyerId === accountId ? "personal" as const : "family" as const,
          name: order.plan.name, endsAt: order.pass!.endsAt, allowances: order.plan.entitlements,
        })),
      };
    },
    async summary(actor: BillingActor) {
      purchaser(actor);
      const [purchased, received] = await Promise.all([
        ordersAt(buyerIndex(actor.id)),
        ordersAt(beneficiaryIndex(actor.id)),
      ]);
      // Resolve live consent last, after the potentially slow order reads.
      const giftRecipients = actor.role === "parent" ? await dependencies.recipients(actor.id) : [];
      const time = Date.parse(now()),
        state = configuration();
      return {
        orders: purchased
          .filter((order) => order.buyerId === actor.id)
          .map((order) => publicBillingOrder(order, time)),
        passes: received
          .filter((order) => order.beneficiaryId === actor.id)
          .flatMap((order) => {
            const pass = publicBillingPass(order, time);
            return pass ? [pass] : [];
          }),
        giftRecipients,
        checkoutAvailable: state.checkoutAvailable,
        mode: state.mode,
        currency: state.currency,
      };
    },
    async order(actor: BillingActor, id: unknown) {
      return {
        order: publicBillingOrder(
          await ownedOrder(actor, id),
          Date.parse(now()),
        ),
      };
    },
    async resume(actor: BillingActor, id: unknown) {
      const order = await ownedOrder(actor, id);
      await beneficiary(actor, order.beneficiaryId);
      await throttled("resume:" + actor.id + ":" + order.id, 30, 900);
      return checkoutResult(order);
    },
    async checkout(actor: BillingActor, input: Record<string, unknown>) {
      const student = await beneficiary(actor, input.beneficiaryId);
      if (!uuid(input.requestKey))
        throw new ApplicationError(
          "Start a new checkout request before paying.",
          400,
        );
      if (typeof input.planId !== "string")
        throw new ApplicationError("Choose a plan.", 400);
      const customer = parsed(parseBillingCustomer, input.billing);
      const id = billingOrderId(actor.id, input.requestKey);
      const existing = await store.get<BillingOrder>(orderKey(id));
      if (existing) {
        if (
          existing.buyerId !== actor.id ||
          existing.beneficiaryId !== student.id ||
          existing.plan.id !== input.planId
        )
          throw new ApplicationError(
            "This checkout request was already used for a different purchase. Start a new checkout.",
            409,
          );
        return checkoutResult(existing);
      }
      const config = configured(true),
        current = await catalog();
      if (input.catalogRevision !== current.revision)
        throw new ApplicationError(
          "The plan catalog changed. Reload the current price before paying.",
          409,
        );
      const plan = current.plans.find(
        (item) => item.id === input.planId && item.active,
      );
      if (!plan)
        throw new ApplicationError(
          "This plan is not currently available.",
          400,
        );
      await throttled("checkout:" + actor.id, 10, 900);
      const timestamp = now();
      const candidate: BillingOrder = {
        version: 1,
        id,
        buyerId: actor.id,
        beneficiaryId: student.id,
        beneficiaryName: student.name,
        plan: structuredClone(plan),
        mode: config.mode,
        integrationIds: [...config.integrationIds],
        amountCents: plan.amountCents,
        currency: "EGP",
        status: "pending",
        checkoutState: "creating",
        createdAt: timestamp,
        updatedAt: timestamp,
        transactions: [],
        needsReview: false,
        creationNonce: randomUUID(),
      };
      // All discovery indexes exist before an external payment can be created. A failed
      // index write leaves no provider charge and the same request key can be retried.
      await indexOrder(candidate);
      if (!(await conditionalWrite(orderKey(id), null, candidate))) {
        const winner = await readOrder(id);
        if (
          winner.buyerId !== actor.id ||
          winner.beneficiaryId !== student.id ||
          winner.plan.id !== input.planId
        )
          throw new ApplicationError(
            "This checkout request was already used for a different purchase.",
            409,
          );
        return checkoutResult(winner);
      }
      let providerRequested = false;
      try {
        // Recheck an approved gift immediately before contacting the provider.
        if (
          actor.role === "parent" &&
          !(await dependencies.approvedGift(actor.id, student.id))
        )
          throw new ApplicationError(
            "The parent connection changed. Checkout was not started.",
            403,
          );
        providerRequested = true;
        const intention = await client(config).createIntention(
          candidate,
          customer,
          actor.email,
        );
        const ready = await update<BillingOrder, BillingOrder>(
          orderKey(id),
          (old) => {
            if (!old || old.creationNonce !== candidate.creationNonce)
              throw new ApplicationError(
                "The checkout could not be saved safely. Refresh the order before trying again.",
                503,
              );
            if (
              old.providerOrderId &&
              old.providerOrderId !== intention.providerOrderId
            )
              throw new ApplicationError(
                "The provider order changed unexpectedly. Administrator review is required.",
                409,
              );
            const next: BillingOrder = {
              ...old,
              ...intention,
              checkoutState: "ready",
              checkoutExpiresAt: new Date(
                Date.parse(timestamp) + 3600_000,
              ).toISOString(),
              updatedAt: now(),
            };
            return { next, result: next };
          },
        );
        await bindIndex(providerIndex(intention.providerOrderId), id);
        return checkoutResult(ready);
      } catch (error) {
        // A timeout can occur after Paymob accepted an intention. Never create a second
        // intention automatically for this request key; authenticated inquiry can recover it.
        try {
          await update<BillingOrder, void>(orderKey(id), (old) => {
            if (!old || old.checkoutState !== "creating")
              return { result: undefined };
            return {
              result: undefined,
              next: {
                ...old,
                checkoutState: "unavailable",
                ...(!providerRequested ? { status: "failed" as const } : {}),
                updatedAt: now(),
              },
            };
          });
        } catch {}
        throw error;
      }
    },
    async callback(payload: unknown, signature: unknown) {
      const config = configured(),
        incoming = verifyPaymobCallback(payload, signature, config.hmacSecret);
      const id = await store.get<string>(providerIndex(incoming.orderId));
      if (!id)
        throw new ApplicationError(
          "The payment order is still being linked. Retry this callback later.",
          503,
        );
      const order = await readOrder(id);
      matches(incoming, order);
      const signed = billingTransaction(incoming, now());
      const previous = order.transactions.find(
        (item) => item.id === incoming.id,
      );
      // Already verified payment retries do not need another network inquiry. Refund
      // callbacks still do, because their cumulative refund amount is not HMAC-signed.
      if (previous && ["refunded", "voided"].includes(previous.status))
        return order;
      if (
        previous?.source === "inquiry" &&
        ["paid", "partially_refunded"].includes(previous.status) &&
        ["paid", "pending", "failed"].includes(signed.status)
      )
        return order;
      if (signed.status !== "paid" && signed.status !== "review_required")
        return recordTransaction(id, signed);
      try {
        const result = await client(config).inquire(order, incoming.id);
        if (!result || result.transaction.id !== incoming.id)
          throw new ApplicationError(
            "The payment is waiting for provider confirmation.",
            503,
          );
        matches(result.transaction, order);
        const verified = billingTransaction(result.transaction, now(), result);
        if (
          ["pending", "failed"].includes(verified.status) &&
          signed.status === "paid"
        )
          throw new ApplicationError(
            "The payment is waiting for provider confirmation.",
            503,
          );
        if (incoming.isRefunded && !result.transaction.isRefunded)
          throw new ApplicationError(
            "The refund is waiting for provider confirmation.",
            503,
          );
        return recordTransaction(id, verified);
      } catch (error) {
        await recordTransaction(id, {
          ...signed,
          status: "review_required",
          refundedAmountCents: null,
        }, signed.status === "paid");
        throw error;
      }
    },
    async refresh(actor: BillingActor, id: unknown) {
      const order = await ownedOrder(actor, id);
      await throttled("refresh:" + actor.id + ":" + order.id, 15, 900);
      const result = await reconcileOrder(order, client(configured()));
      return { order: publicBillingOrder(result, Date.parse(now())) };
    },
    async adminOverview(actor: BillingActor) {
      admin(actor);
      const orders = await ordersAt(ADMIN_INDEX);
      await confirmAdmin(actor);
      return {
        orders: orders.map((order) =>
          adminBillingOrder(order, Date.parse(now())),
        ),
        configuration: configuration(),
      };
    },
    async adminReconcile(
      actor: BillingActor,
      id: unknown,
      transactionId?: unknown,
    ) {
      admin(actor);
      const order = await readOrder(id);
      if (
        transactionId !== undefined &&
        (typeof transactionId !== "string" ||
          !/^[1-9][0-9]{0,18}$/.test(transactionId))
      )
        throw new ApplicationError(
          "Enter a valid provider transaction ID.",
          400,
        );
      await throttled("admin-refresh:" + actor.id, 60, 900);
      const result = await reconcileOrder(
        order,
        client(configured()),
        transactionId as string | undefined,
      );
      // Authorized provider observations remain durable, even when the
      // initiating administrator can no longer receive the private receipt.
      await confirmAdmin(actor);
      return { order: adminBillingOrder(result, Date.parse(now())) };
    },
  };
}
