import { createHmac, timingSafeEqual } from "node:crypto";
import type {
  BillingCustomer,
  BillingMode,
  BillingOrder,
  BillingTransaction,
} from "../../domain/billing.ts";
import { ApplicationError } from "../errors.ts";

const API_ORIGIN = "https://accept.paymob.com";
const CHECKOUT_ORIGIN = "https://eg.checkout.paymob.com/";
export type PaymobConfig = {
  enabled: boolean;
  mode: BillingMode;
  secretKey: string;
  publicKey: string;
  apiKey: string;
  hmacSecret: string;
  integrationIds: number[];
  publicOrigin: string;
  stagingWebhookBypass?: string;
  /** Explicit, loopback-only HTTP fixture. Never enabled on Vercel or in live mode. */
  fixtureOrigin?: string;
};
export type PaymobConfiguration = {
  enabled: boolean;
  checkoutAvailable: boolean;
  mode: BillingMode;
  currency: "EGP";
  missing: string[];
  config: PaymobConfig | null;
};

export function paymobConfiguration(
  env: Record<string, string | undefined>,
): PaymobConfiguration {
  const missing: string[] = [];
  const mode = env.PAYMOB_MODE === "live" ? "live" : "test";
  const staging = env.SAT_STAGING === "1";
  if (env.PAYMOB_MODE !== "test" && env.PAYMOB_MODE !== "live")
    missing.push("PAYMOB_MODE");
  if (staging && mode === "live")
    missing.push("PAYMOB_MODE_MUST_BE_TEST_ON_STAGING");
  const read = (name: string) => {
    const value = env[name]?.trim() ?? "";
    if (!value || value.length > 4096) missing.push(name);
    return value;
  };
  let fixtureOrigin: string | undefined;
  if (env.SAT_PAYMOB_TEST_MODE === "isolated-http-fixture") {
    try {
      const fixture = new URL(env.SAT_PAYMOB_FIXTURE_URL ?? "");
      if (
        env.VERCEL ||
        mode !== "test" ||
        fixture.protocol !== "http:" ||
        fixture.hostname !== "127.0.0.1" ||
        !fixture.port ||
        fixture.username ||
        fixture.password ||
        fixture.search ||
        fixture.hash ||
        fixture.pathname !== "/"
      )
        throw new Error("Invalid fixture");
      fixtureOrigin = fixture.origin;
    } catch {
      missing.push("SAT_PAYMOB_FIXTURE_URL");
    }
  }
  // Real credentials are never sent to a test fixture, even when present in the environment.
  const secretKey = fixtureOrigin
    ? "isolated-paymob-fixture-secret"
    : read("PAYMOB_SECRET_KEY");
  const publicKey = fixtureOrigin
    ? "isolated-paymob-fixture-public"
    : read("PAYMOB_PUBLIC_KEY");
  const apiKey = fixtureOrigin
    ? "isolated-paymob-fixture-api"
    : read("PAYMOB_API_KEY");
  const hmacSecret = fixtureOrigin
    ? "isolated-paymob-fixture-hmac"
    : read("PAYMOB_HMAC_SECRET");
  for (const [name, key] of [
    ["PAYMOB_SECRET_KEY", secretKey],
    ["PAYMOB_PUBLIC_KEY", publicKey],
  ]) {
    if (
      (mode === "live" && /_test_/i.test(key)) ||
      (mode === "test" && /_live_/i.test(key))
    )
      missing.push(name + "_MODE_MISMATCH");
  }
  const rawIds =
    env.PAYMOB_INTEGRATION_IDS?.trim()
      .split(",")
      .map((value) => value.trim()) ?? [];
  const integrationIds = [...new Set(rawIds.map(Number))];
  if (
    !rawIds.length ||
    rawIds.some((value) => !/^[1-9][0-9]*$/.test(value)) ||
    integrationIds.some((value) => !Number.isSafeInteger(value) || value < 1) ||
    integrationIds.length > 10
  )
    missing.push("PAYMOB_INTEGRATION_IDS");
  let publicOrigin = "";
  try {
    const url = new URL(env.SAT_PUBLIC_BASE_URL ?? "");
    const localFixture =
      fixtureOrigin &&
      url.protocol === "http:" &&
      url.hostname === "127.0.0.1" &&
      url.port;
    if (
      (url.protocol !== "https:" && !localFixture) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      (url.pathname !== "/" && url.pathname !== "")
    )
      throw new Error("Invalid origin");
    publicOrigin = url.origin;
  } catch {
    missing.push("SAT_PUBLIC_BASE_URL");
  }
  const stagingWebhookBypass =
    staging && mode === "test" && !fixtureOrigin
      ? env.PAYMOB_STAGING_WEBHOOK_BYPASS?.trim()
      : undefined;
  if (stagingWebhookBypass && stagingWebhookBypass.length > 256)
    missing.push("PAYMOB_STAGING_WEBHOOK_BYPASS");
  const enabled = env.PAYMOB_ENABLED === "1";
  return {
    enabled,
    checkoutAvailable: enabled && missing.length === 0,
    mode,
    currency: "EGP",
    missing,
    config: missing.length
      ? null
      : {
          enabled,
          mode,
          secretKey,
          publicKey,
          apiKey,
          hmacSecret,
          integrationIds,
          publicOrigin,
          ...(stagingWebhookBypass ? { stagingWebhookBypass } : {}),
          ...(fixtureOrigin ? { fixtureOrigin } : {}),
        },
  };
}

const record = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new ApplicationError("Invalid payment callback.", 400);
  return value as Record<string, unknown>;
};
const identifier = (value: unknown): string => {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0)
    return String(value);
  if (typeof value === "string" && /^[1-9][0-9]{0,18}$/.test(value))
    return value;
  throw new ApplicationError("Invalid payment identifier.", 400);
};
const amount = (value: unknown): number => {
  if (!Number.isSafeInteger(value) || Number(value) < 0)
    throw new ApplicationError("Invalid payment amount.", 400);
  return Number(value);
};
const bool = (value: unknown): boolean => {
  if (typeof value !== "boolean")
    throw new ApplicationError("Invalid payment state.", 400);
  return value;
};
const signedText = (value: unknown, nullable = false): string => {
  if (value === null && nullable) return "";
  if (typeof value !== "string" || value.length > 200)
    throw new ApplicationError("Invalid payment signature data.", 400);
  return value;
};
const providerValue = <T>(read: () => T): T => {
  try {
    return read();
  } catch (error) {
    // Invalid upstream data is a provider outage, not malformed caller input.
    if (error instanceof ApplicationError && error.status === 400)
      throw new ApplicationError(
        "The payment provider returned an unsupported response. Retry the saved order later.",
        503,
      );
    throw error;
  }
};

export type PaymobTransaction = {
  id: string;
  orderId: string;
  owner: string;
  integrationId: number;
  amountCents: number;
  currency: string;
  createdAt: string;
  pending: boolean;
  success: boolean;
  errorOccured: boolean;
  hasParent: boolean;
  isAuth: boolean;
  isCapture: boolean;
  isRefunded: boolean;
  isVoided: boolean;
  isStandalone: boolean;
};

function transactionData(obj: Record<string, unknown>) {
  const order = record(obj.order),
    source = record(obj.source_data);
  const tx: PaymobTransaction = {
    id: identifier(obj.id),
    orderId: identifier(order.id),
    owner: identifier(obj.owner),
    integrationId: Number(identifier(obj.integration_id)),
    amountCents: amount(obj.amount_cents),
    currency: signedText(obj.currency),
    createdAt: signedText(obj.created_at),
    pending: bool(obj.pending),
    success: bool(obj.success),
    errorOccured: bool(obj.error_occured),
    hasParent: bool(obj.has_parent_transaction),
    isAuth: bool(obj.is_auth),
    isCapture: bool(obj.is_capture),
    isRefunded: bool(obj.is_refunded),
    isVoided: bool(obj.is_voided),
    isStandalone: bool(obj.is_standalone_payment),
  };
  if (
    !Number.isSafeInteger(tx.integrationId) ||
    !Number.isFinite(Date.parse(tx.createdAt))
  )
    throw new ApplicationError("Invalid payment callback.", 400);
  // Exact field order from Paymob's HMAC Transaction Callback documentation.
  // Only these signed fields can affect callback authorization or financial state.
  const signatureInput = [
    tx.amountCents,
    tx.createdAt,
    tx.currency,
    tx.errorOccured,
    tx.hasParent,
    tx.id,
    tx.integrationId,
    bool(obj.is_3d_secure),
    tx.isAuth,
    tx.isCapture,
    tx.isRefunded,
    tx.isStandalone,
    tx.isVoided,
    tx.orderId,
    tx.owner,
    tx.pending,
    signedText(source.pan, true),
    signedText(source.sub_type, true),
    signedText(source.type, true),
    tx.success,
  ].join("");
  return { tx, signatureInput };
}

export function verifyPaymobCallback(
  payload: unknown,
  hmac: unknown,
  secret: string,
): PaymobTransaction {
  const body = record(payload);
  if (body.type !== "TRANSACTION")
    throw new ApplicationError("Unsupported payment callback.", 400);
  if (!secret || typeof hmac !== "string" || !/^[a-fA-F0-9]{128}$/.test(hmac))
    throw new ApplicationError("Payment callback verification failed.", 403);
  const { tx, signatureInput } = transactionData(record(body.obj));
  const expected = createHmac("sha512", secret).update(signatureInput).digest();
  if (!timingSafeEqual(expected, Buffer.from(hmac, "hex")))
    throw new ApplicationError("Payment callback verification failed.", 403);
  return tx;
}

export function transactionMatchesOrder(
  transaction: PaymobTransaction,
  order: BillingOrder,
): boolean {
  return (
    transaction.orderId === order.providerOrderId &&
    transaction.currency === order.currency &&
    transaction.amountCents === order.amountCents &&
    order.integrationIds.includes(transaction.integrationId)
  );
}

export function billingTransaction(
  transaction: PaymobTransaction,
  now: string,
  inquiry?: { refundedAmountCents: number },
): BillingTransaction {
  const refund =
    inquiry?.refundedAmountCents ?? (transaction.isRefunded ? null : 0);
  const unsupported =
    transaction.isAuth ||
    transaction.isCapture ||
    transaction.hasParent ||
    !transaction.isStandalone;
  let status: BillingTransaction["status"];
  if (transaction.isVoided) status = "voided";
  else if (inquiry && !transaction.isRefunded && refund !== null && refund > 0)
    status = "review_required";
  else if (transaction.isRefunded)
    status =
      refund === null ||
      refund <= 0 ||
      refund > transaction.amountCents ||
      transaction.pending ||
      !transaction.success ||
      transaction.errorOccured ||
      unsupported
        ? "review_required"
        : refund === transaction.amountCents
          ? "refunded"
          : "partially_refunded";
  else if (transaction.pending) status = "pending";
  else if (!transaction.success || transaction.errorOccured) status = "failed";
  else if (unsupported) status = "review_required";
  else status = "paid";
  return {
    id: transaction.id,
    status,
    amountCents: transaction.amountCents,
    refundedAmountCents: refund,
    source: inquiry ? "inquiry" : "callback",
    observedAt: now,
  };
}

export function createPaymobClient(
  config: PaymobConfig,
  fetcher: typeof fetch = fetch,
) {
  async function request(
    path: string,
    init: RequestInit,
    allowNotFound = false,
  ): Promise<unknown> {
    let response: Response;
    try {
      response = await fetcher((config.fixtureOrigin ?? API_ORIGIN) + path, {
        ...init,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(12000),
      });
    } catch {
      throw new ApplicationError(
        "The payment provider could not be reached. Your order has not been marked as paid.",
        503,
      );
    }
    if (allowNotFound && response.status === 404) return null;
    if (!response.ok) {
      console.warn("Paymob request rejected.", { status: response.status });
      throw new ApplicationError(
        "The payment provider could not complete this request. Please retry later.",
        503,
      );
    }
    try {
      return await response.json();
    } catch {
      throw new ApplicationError(
        "The payment provider returned an unreadable response.",
        503,
      );
    }
  }
  async function authToken(): Promise<string> {
    const raw = await request("/api/auth/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: config.apiKey }),
    });
    const result = providerValue(() => record(raw));
    if (
      typeof result.token !== "string" ||
      !result.token ||
      result.token.length > 8192
    )
      throw new ApplicationError(
        "Payment reconciliation is temporarily unavailable.",
        503,
      );
    return result.token;
  }
  return {
    async createIntention(
      order: BillingOrder,
      customer: BillingCustomer,
      email: string,
    ) {
      const returnUrl = new URL("/", config.publicOrigin);
      returnUrl.searchParams.set("billingOrder", order.id);
      const notificationUrl = new URL(
        "/api/billing/paymob/callback",
        config.publicOrigin,
      );
      // The sandbox provider needs to reach the guarded preview without a browser session.
      if (config.stagingWebhookBypass)
        notificationUrl.searchParams.set(
          "x-vercel-protection-bypass",
          config.stagingWebhookBypass,
        );
      const raw = await request("/v1/intention/", {
        method: "POST",
        headers: {
          Authorization: "Token " + config.secretKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: order.amountCents,
          currency: "EGP",
          payment_methods: config.integrationIds,
          items: [
            {
              name: order.plan.name,
              amount: order.amountCents,
              quantity: 1,
              description: order.plan.description,
            },
          ],
          billing_data: {
            first_name: customer.firstName,
            last_name: customer.lastName,
            phone_number: customer.phoneNumber,
            email,
          },
          special_reference: order.id,
          expiration: 3600,
          notification_url: notificationUrl.toString(),
          redirection_url: returnUrl.toString(),
        }),
      });
      const result = providerValue(() => record(raw));
      const providerOrderId = providerValue(() =>
        identifier(result.intention_order_id),
      );
      if (
        typeof result.id !== "string" ||
        !result.id ||
        result.id.length > 200 ||
        typeof result.client_secret !== "string" ||
        !result.client_secret ||
        result.client_secret.length > 1024 ||
        (result.special_reference !== undefined &&
          result.special_reference !== order.id)
      )
        throw new ApplicationError(
          "The payment provider response could not be linked safely to your order.",
          503,
        );
      const checkout = new URL(
        config.fixtureOrigin
          ? config.fixtureOrigin + "/checkout"
          : CHECKOUT_ORIGIN,
      );
      checkout.searchParams.set("publicKey", config.publicKey);
      checkout.searchParams.set("clientSecret", result.client_secret);
      return {
        providerOrderId,
        intentionId: result.id,
        checkoutUrl: checkout.toString(),
      };
    },
    async inquire(order: BillingOrder, transactionId?: string) {
      const token = await authToken();
      const result = transactionId
        ? await request(
            "/api/acceptance/transactions/" + identifier(transactionId),
            { headers: { Authorization: "Bearer " + token } },
            true,
          )
        : await request(
            "/api/ecommerce/orders/transaction_inquiry",
            {
              method: "POST",
              headers: {
                Authorization: "Bearer " + token,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                auth_token: token,
                ...(order.providerOrderId
                  ? { order_id: order.providerOrderId }
                  : { merchant_order_id: order.id }),
              }),
            },
            true,
          );
      if (result === null) return null;
      return providerValue(() => {
        const obj = record(result),
          { tx } = transactionData(obj);
        if (bool(obj.is_live) !== (order.mode === "live"))
          throw new ApplicationError(
            "Payment environment does not match this order.",
            409,
          );
        const reference = record(obj.order).merchant_order_id;
        if (!order.providerOrderId && reference !== order.id)
          throw new ApplicationError(
            "The provider transaction does not match this order.",
            409,
          );
        const refundedAmountCents =
          obj.refunded_amount_cents === null
            ? 0
            : amount(obj.refunded_amount_cents);
        return { transaction: tx, refundedAmountCents };
      });
    },
  };
}

export type PaymobClient = ReturnType<typeof createPaymobClient>;
