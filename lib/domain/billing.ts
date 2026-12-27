import { parseStudentEntitlements, type StudentEntitlements } from "./student-entitlements.ts";

export type BillingMode = "test" | "live";
export type BillingStatus =
  | "pending"
  | "paid"
  | "failed"
  | "partially_refunded"
  | "refunded"
  | "voided"
  | "review_required";

export type BillingPlan = {
  id: string;
  name: string;
  description: string;
  amountCents: number;
  currency: "EGP";
  durationDays: number;
  active: boolean;
  features: string[];
  entitlements?: StudentEntitlements;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
};
export type BillingCatalog = { revision: number; plans: BillingPlan[] };
export type PublicBillingPlan = Omit<
  BillingPlan,
  "createdAt" | "updatedAt" | "updatedBy"
>;
export type BillingPlanInput = Pick<
  BillingPlan,
  | "id"
  | "name"
  | "description"
  | "amountCents"
  | "durationDays"
  | "active"
  | "features"
  | "entitlements"
>;
export type BillingCustomer = {
  firstName: string;
  lastName: string;
  phoneNumber: string;
};
export type BillingTransaction = {
  id: string;
  status: BillingStatus;
  amountCents: number;
  refundedAmountCents: number | null;
  source: "callback" | "inquiry";
  observedAt: string;
};
export type BillingPass = {
  startsAt: string;
  endsAt: string;
  state: "active" | "suspended" | "revoked";
};
export type BillingOrder = {
  version: 1;
  id: string;
  buyerId: string;
  beneficiaryId: string;
  beneficiaryName: string;
  plan: BillingPlan;
  mode: BillingMode;
  integrationIds: number[];
  amountCents: number;
  currency: "EGP";
  status: BillingStatus;
  checkoutState: "creating" | "ready" | "unavailable";
  checkoutUrl?: string;
  checkoutExpiresAt?: string;
  providerOrderId?: string;
  intentionId?: string;
  createdAt: string;
  updatedAt: string;
  transactions: BillingTransaction[];
  pass?: BillingPass;
  needsReview: boolean;
  /** Unique claim proves which request may create the one provider intention. */
  creationNonce: string;
};
export type PublicBillingOrder = {
  receipt?: {
    reference: string;
    grossCents: number;
    refundedCents: number;
    netCents: number;
    issuedAt: string;
  } | null;
  id: string;
  beneficiaryId: string;
  beneficiaryName: string;
  planId: string;
  planName: string;
  durationDays: number;
  features: string[];
  amountCents: number;
  currency: "EGP";
  mode: BillingMode;
  refundedAmountCents: number | null;
  status: BillingStatus;
  checkoutState: BillingOrder["checkoutState"];
  checkoutExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  needsReview: boolean;
  pass: (BillingPass & { active: boolean }) | null;
};
export type PublicBillingPass = {
  orderId: string;
  planId: string;
  planName: string;
  features: string[];
  startsAt: string;
  endsAt: string;
  state: BillingPass["state"];
  mode: BillingMode;
  active: boolean;
};
export type AdminBillingOrder = PublicBillingOrder & {
  buyerId: string;
  providerOrderId: string | null;
  transactions: BillingTransaction[];
};

const text = (value: unknown, label: string, min: number, max: number) => {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.trim().length > max
  )
    throw new TypeError(`${label} must contain ${min}–${max} characters.`);
  return value.trim();
};
export function parseBillingPlan(input: unknown): BillingPlanInput {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new TypeError("Enter a valid plan.");
  const p = input as Record<string, unknown>;
  const id = text(p.id, "Plan ID", 3, 64);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id))
    throw new TypeError("Plan IDs use lowercase letters, numbers and hyphens.");
  if (
    !Number.isSafeInteger(p.amountCents) ||
    Number(p.amountCents) < 1 ||
    Number(p.amountCents) > 100_000_000
  )
    throw new TypeError("Enter a price between 1 and 100,000,000 piastres.");
  if (
    !Number.isSafeInteger(p.durationDays) ||
    Number(p.durationDays) < 1 ||
    Number(p.durationDays) > 365
  )
    throw new TypeError("Plan duration must be 1–365 days.");
  if (typeof p.active !== "boolean")
    throw new TypeError("Choose whether the plan is available.");
  if (!Array.isArray(p.features) || p.features.length > 12)
    throw new TypeError("Add up to 12 plan benefits.");
  return {
    id,
    name: text(p.name, "Plan name", 2, 80),
    description: text(p.description, "Plan description", 1, 500),
    amountCents: Number(p.amountCents),
    durationDays: Number(p.durationDays),
    active: p.active,
    ...(p.entitlements === undefined ? {} : { entitlements: parseStudentEntitlements(p.entitlements) }),
    features: [
      ...new Set(
        p.features.map((value) => text(value, "Plan benefit", 1, 120)),
      ),
    ],
  };
}

export function parseBillingCustomer(input: unknown): BillingCustomer {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new TypeError("Enter the payer's billing details.");
  const c = input as Record<string, unknown>;
  const phoneNumber = text(c.phoneNumber, "Phone number", 8, 24).replace(
    /[ ()-]/g,
    "",
  );
  if (!/^\+?[0-9]{8,15}$/.test(phoneNumber))
    throw new TypeError(
      "Enter a valid phone number, including its country code.",
    );
  return {
    firstName: text(c.firstName, "First name", 1, 80),
    lastName: text(c.lastName, "Last name", 1, 80),
    phoneNumber,
  };
}

export function isBillingOrderId(value: unknown): value is string {
  return typeof value === "string" && /^sat_[a-f0-9]{40}$/.test(value);
}

export function publicBillingPlan(plan: BillingPlan): PublicBillingPlan {
  const {
    createdAt: _created,
    updatedAt: _updated,
    updatedBy: _actor,
    ...publicPlan
  } = plan;
  return publicPlan;
}

function mergeTransaction(
  old: BillingTransaction | undefined,
  next: BillingTransaction,
): BillingTransaction {
  if (!old) return next;
  // Keep the last authenticated refund total as a lower bound while a new
  // refund callback awaits inquiry. The public view remains unknown in review.
  if (
    next.status === "review_required" &&
    next.refundedAmountCents === null &&
    old.refundedAmountCents !== null
  )
    next = { ...next, refundedAmountCents: old.refundedAmountCents };
  // Delayed pending/failed callbacks must not undo a confirmed payment.
  if (
    [
      "paid",
      "partially_refunded",
      "refunded",
      "voided",
      "review_required",
    ].includes(old.status) &&
    ["pending", "failed"].includes(next.status)
  )
    return old;
  if (["refunded", "voided"].includes(old.status)) return old;
  if ((old.refundedAmountCents ?? 0) > (next.refundedAmountCents ?? 0))
    return old;
  if (
    old.status === "review_required" &&
    next.source !== "inquiry" &&
    next.status !== "voided"
  )
    return old;
  if (old.status === "partially_refunded" && next.status === "paid") return old;
  if (
    old.status === next.status &&
    old.refundedAmountCents === next.refundedAmountCents
  )
    return old;
  return next;
}

/** Financial state and the one grant per order are saved in the same CAS record. */
export function applyBillingTransaction(
  order: BillingOrder,
  transaction: BillingTransaction,
  now: string,
): BillingOrder {
  const old = order.transactions.find((item) => item.id === transaction.id);
  const nextTransaction = mergeTransaction(old, transaction);
  if (old === nextTransaction) return order;
  if (!old && order.transactions.length >= 100)
    throw new Error(
      "This payment needs an administrator review before another transaction can be recorded.",
    );
  const transactions = old
    ? order.transactions.map((item) =>
        item.id === transaction.id ? nextTransaction : item,
      )
    : [...order.transactions, nextTransaction];
  const paid = transactions.filter(
    (t) => t.status === "paid" || t.status === "partially_refunded",
  );
  const review = transactions.some((t) => t.status === "review_required");
  const status: BillingStatus = review
    ? "review_required"
    : paid.length
      ? paid.some((t) => t.status === "partially_refunded")
        ? "partially_refunded"
        : "paid"
      : transactions.some((t) => t.status === "refunded")
        ? "refunded"
        : transactions.some((t) => t.status === "voided")
          ? "voided"
          : transactions.some((t) => t.status === "pending")
            ? "pending"
            : "failed";
  let pass = order.pass;
  if (status === "paid" || status === "partially_refunded") {
    pass = pass
      ? { ...pass, state: "active" }
      : {
          startsAt: now,
          endsAt: new Date(
            Date.parse(now) + order.plan.durationDays * 86400_000,
          ).toISOString(),
          state: "active",
        };
  } else if (pass && (status === "refunded" || status === "voided")) {
    pass = { ...pass, state: "revoked" };
  } else if (pass && status === "review_required") {
    pass = { ...pass, state: "suspended" };
  }
  return {
    ...order,
    transactions,
    status,
    ...(pass ? { pass } : {}),
    needsReview: review || paid.length > 1,
    updatedAt: now,
  };
}

export function isActiveBillingPass(order: BillingOrder, now: number): boolean {
  return order.mode === "live" && order.pass?.state === "active" &&
    Date.parse(order.pass.startsAt) <= now && Date.parse(order.pass.endsAt) > now;
}

/** A receipt is derived from the same immutable order and verified observation
 * as the pass. Never issue one for unresolved or ambiguous charges. */
function matchingReceipt(order:BillingOrder): PublicBillingOrder["receipt"] {
  const paid=order.transactions.filter(t=>["paid","partially_refunded","refunded"].includes(t.status));
  if(!order.pass || order.needsReview || paid.length!==1 || paid[0].status!==order.status ||
     paid[0].source!=="inquiry" || paid[0].amountCents!==order.amountCents ||
     order.plan.amountCents!==order.amountCents || order.plan.currency!==order.currency) return null;
  const refundedCents=paid[0].refundedAmountCents;
  if(refundedCents===null || refundedCents<0 || refundedCents>order.amountCents)return null;
  return {
    reference:order.id,
    grossCents:order.amountCents,
    refundedCents,
    netCents:order.amountCents-refundedCents,
    issuedAt:order.pass.startsAt,
  };
}

export function publicBillingOrder(
  order: BillingOrder,
  now = Date.now(),
): PublicBillingOrder {
  return {
    receipt: matchingReceipt(order),
    id: order.id,
    beneficiaryId: order.beneficiaryId,
    beneficiaryName: order.beneficiaryName,
    planId: order.plan.id,
    planName: order.plan.name,
    durationDays: order.plan.durationDays,
    features: order.plan.features,
    amountCents: order.amountCents,
    currency: order.currency,
    mode: order.mode,
    status: order.status,
    checkoutState: order.checkoutState,
    refundedAmountCents: order.transactions.some(
      (transaction) =>
        transaction.refundedAmountCents === null ||
        transaction.status === "review_required",
    )
      ? null
      : order.transactions.reduce(
          (sum, transaction) => sum + (transaction.refundedAmountCents ?? 0),
          0,
        ),
    checkoutExpiresAt: order.checkoutExpiresAt ?? null,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    needsReview: order.needsReview,
    pass: order.pass
      ? {
          ...order.pass,
          active: isActiveBillingPass(order, now),
        }
      : null,
  };
}

export function adminBillingOrder(
  order: BillingOrder,
  now = Date.now(),
): AdminBillingOrder {
  return {
    ...publicBillingOrder(order, now),
    buyerId: order.buyerId,
    providerOrderId: order.providerOrderId ?? null,
    transactions: order.transactions,
  };
}

export function publicBillingPass(
  order: BillingOrder,
  now = Date.now(),
): PublicBillingPass | null {
  const view = publicBillingOrder(order, now);
  return view.pass
    ? {
        orderId: order.id,
        planId: order.plan.id,
        planName: order.plan.name,
        features: order.plan.features,
        startsAt: view.pass.startsAt,
        endsAt: view.pass.endsAt,
        state: view.pass.state,
        mode: order.mode,
        active: view.pass.active,
      }
    : null;
}
