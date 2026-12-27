import {
  applyBillingTransaction,
  publicBillingPlan,
  type BillingOrder,
  type PublicBillingPlan,
} from "./billing.ts";
import { resolveStudentEntitlements } from "./student-entitlements.ts";
import { reject } from "../server/errors.ts";

type GiftMessage = {
  text: string;
  sendAt: string;
  revision: string;
  state: "scheduled" | "cancelled" | "delivered";
  deliveredAt?: string;
};

/** Test orders live outside the billing indexes. A delivered message is its
 * own immutable simulated receipt, committed atomically with the order. */
export type Gift = {
  order: BillingOrder;
  connection: string;
  message: GiftMessage | null;
};
export type GiftContext = {
  buyerId: string;
  recipient: { id: string; name: string };
  connection: string;
  plans: PublicBillingPlan[];
  now: number;
};

export function giftActive({ order }: Gift, now: number) {
  return (
    order.mode === "test" &&
    order.status === "paid" &&
    order.pass?.state === "active" &&
    Date.parse(order.pass.startsAt) <= now &&
    Date.parse(order.pass.endsAt) > now
  );
}

function eligible(gift: Gift, context: GiftContext) {
  const { order } = gift;
  return (
    order.mode === "test" &&
    order.buyerId === context.buyerId &&
    order.beneficiaryId === context.recipient.id &&
    gift.connection === context.connection
  );
}

function currentPlan(order: BillingOrder, context: GiftContext) {
  const plan = context.plans.find((p) => p.id === order.plan.id);
  return (
    plan &&
    JSON.stringify(plan) === JSON.stringify(publicBillingPlan(order.plan)) &&
    Date.parse(order.checkoutExpiresAt!) > context.now
  );
}

export function changeGift(
  gifts: Gift[],
  context: GiftContext,
  input: Record<string, unknown>,
  id: string,
  revision: string,
) {
  const { buyerId, recipient, connection, plans, now } = context;
  const at = new Date(now).toISOString();
  const gift = gifts.find((g) => g.order.id === id);
  if (gift && !eligible(gift, context))
    reject("That gift is unavailable.", 403);
  if (input.action === "preview") {
    if (gift) {
      if (gift.order.plan.id !== input.planId)
        reject("Start a new preview for this plan.", 409);
      return false;
    }
    const plan = plans.find((p) => p.id === input.planId);
    if (!plan)
      reject("That plan is unavailable. Refresh your gift choices.", 409);
    // Retain receipts and reclaim abandoned previews, even after reconnecting.
    for (let i = gifts.length - 1; i >= 0; i--) {
      const { order } = gifts[i];
      if (
        order.status === "pending" &&
        order.checkoutExpiresAt &&
        Date.parse(order.checkoutExpiresAt) <= now
      )
        gifts.splice(i, 1);
    }
    if (gifts.length >= 500)
      reject("This test recipient has reached the gift limit.", 409);
    gifts.unshift({
      connection,
      message: null,
      order: {
        version: 1,
        id,
        buyerId,
        beneficiaryId: recipient.id,
        beneficiaryName: recipient.name,
        plan: {
          ...plan,
          createdAt: at,
          updatedAt: at,
          updatedBy: "simulation",
        },
        mode: "test",
        integrationIds: [],
        amountCents: plan.amountCents,
        currency: plan.currency,
        status: "pending",
        checkoutState: "unavailable",
        createdAt: at,
        updatedAt: at,
        checkoutExpiresAt: new Date(now + 15 * 60_000).toISOString(),
        transactions: [],
        needsReview: false,
        creationNonce: revision,
      },
    });
    return true;
  }

  if (!gift) reject("That gift is unavailable.", 403);
  const { order, message } = gift;
  if (input.action === "callback") {
    if (order.status === "paid") return false;
    if (!currentPlan(order, context))
      reject("This preview changed or expired. Preview the gift again.", 409);
    // Only the stored order supplies the identity, terms and amount.
    gift.order = applyBillingTransaction(
      order,
      {
        id: "simulation:" + id,
        status: "paid",
        amountCents: order.amountCents,
        source: "callback",
        observedAt: at,
        refundedAmountCents: 0,
      },
      at,
    );
    return true;
  }
  if (input.action === "deliver" && message?.state === "delivered")
    return false;
  if (!giftActive(gift, now))
    reject("Select an active gift to schedule a message.", 409);
  if (input.action === "deliver") {
    if (message?.state !== "scheduled" || Date.parse(message.sendAt) > now)
      reject("This message is not due for delivery.", 409);
    gift.message = {
      ...message,
      state: "delivered",
      deliveredAt: at,
      revision,
    };
    return true;
  }
  if (
    input.action === "schedule" &&
    message?.state === "scheduled" &&
    message.sendAt === input.sendAt &&
    message.text ===
      (typeof input.text === "string"
        ? input.text.trim()
        : input.text === undefined
          ? ""
          : null)
  )
    return false;
  if (input.action === "cancel" && message?.state === "cancelled") return false;
  if (
    message?.state === "delivered" ||
    input.revision !== (message?.revision ?? null)
  )
    reject("This message changed. Refresh before editing.", 409);
  if (input.action === "cancel") {
    if (message?.state !== "scheduled")
      reject("There is no scheduled message to cancel.", 409);
    gift.message = { ...message, text: "", state: "cancelled", revision };
    return true;
  }
  if (input.action !== "schedule") reject("Unknown gift action.");
  const { sendAt, text = "" } = input;
  if (typeof text !== "string" || text.length > 400)
    reject("Keep your message within 400 characters.");
  if (
    typeof sendAt !== "string" ||
    !Number.isFinite(Date.parse(sendAt)) ||
    new Date(sendAt).toISOString() !== sendAt ||
    Date.parse(sendAt) <= now ||
    Date.parse(sendAt) >= Date.parse(order.pass!.endsAt)
  )
    reject("Choose a future time before the gift ends.");
  gift.message = { text: text.trim(), sendAt, state: "scheduled", revision };
  return true;
}

export function giftView(gifts: Gift[], context: GiftContext) {
  const { now, recipient, plans } = context;
  const owned = gifts.filter((g) => eligible(g, context));
  const active = new Set(
    owned.filter((g) => giftActive(g, now)).map((g) => g.order),
  );
  // Only this guardian’s gifts belong in their preview. Other coverage stays private.
  const current = resolveStudentEntitlements(
    Array.from(active, (order) => order.plan),
    { tutor: 0, agent: 0, coach: 0 },
  ).features;
  return {
    recipient,
    serverTime: now,
    plans: plans.map(({ id, name, durationDays }) => ({
      id,
      name,
      durationDays,
    })),
    gifts: owned
      .filter(({ order }) => order.pass || currentPlan(order, context))
      .map(({ order, message }) => ({
        id: order.id,
        status: order.status,
        planName: order.plan.name,
        durationDays: order.plan.durationDays,
        startsAt: order.pass?.startsAt ?? null,
        endsAt: order.pass?.endsAt ?? null,
        previewUntil: order.checkoutExpiresAt,
        active: active.has(order),
        hourly: order.pass
          ? active.has(order)
            ? current
            : null
          : resolveStudentEntitlements([order.plan], current).features,
        overlap: order.pass
          ? active.has(order) && active.size > 1
          : active.size > 0,
        message,
      })),
  };
}
export type GiftView = ReturnType<typeof giftView>;
