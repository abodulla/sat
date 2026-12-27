import "server-only";
import { randomUUID } from "node:crypto";
import { retryAtomicUpdate } from "../domain/atomic-update";
import { isBillingOrderId } from "../domain/billing";
import {
  changeGift,
  giftActive,
  giftView,
  type Gift,
} from "../domain/family-gifts";
import { isolatedGiftRuntime } from "./family-gift-runtime";
import { loggedInAccount } from "./auth/sessions";
import type { Account } from "./auth/accounts";
import { billing } from "./billing";
import { billingOrderId } from "./billing/engine";
import { approvedRecord } from "./consent-links";
import { reject } from "./errors";
import { cloudProvider, kvGet, kvCompareAndSet, kvSetNX } from "./storage";

const key = (id: string) => "family-gifts:simulation:v1:" + id;
const uuid = (id: unknown): id is string =>
  typeof id === "string" &&
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);

export function giftSimulationEnabled() {
  return isolatedGiftRuntime(process.env, cloudProvider);
}

/** Read-only input to isolated seat forecasts. Never feed it to live access. */
export async function simulatedGiftCoverage(learner: string) {
  if (!giftSimulationEnabled()) return [];
  const gifts = (await kvGet<Gift[]>(key(learner))) ?? [];
  const now = Date.now();
  return gifts
    .filter((g) => g.order.beneficiaryId === learner && giftActive(g, now))
    .map(({ order }) => ({
      name: order.plan.name,
      endsAt: order.pass!.endsAt,
      entitlements: order.plan.entitlements,
    }));
}

export async function familyGifts(
  actor: Account,
  learner: string,
  input?: Record<string, unknown>,
) {
  if (actor.role !== "parent" || !uuid(learner))
    reject("Guardian access required.", 403);
  const grant = await approvedRecord("parent", learner, actor.id);
  if (!grant) reject("An approved connection is required.", 403);
  if (!giftSimulationEnabled()) {
    if (input) reject("Gift simulation is unavailable.", 403);
    return { disabled: true };
  }
  const connection = grant.requestedAt;
  async function check() {
    const session = await loggedInAccount();
    if (
      session?.id !== actor.id ||
      session.role !== "parent" ||
      session.deletedAt
    )
      reject("Guardian access changed.", 403);
    const current = await approvedRecord("parent", learner, actor.id);
    if (current?.requestedAt !== connection)
      reject("The learner connection changed.", 403);
  }
  const recipient = await kvGet<Account>("user:" + learner);
  if (!recipient || recipient.deletedAt || recipient.emailVerificationRequired)
    reject("Recipient unavailable.", 403);
  const context = async () => {
    const { plans } = await billing.plans();
    await check();
    return {
      plans,
      recipient: { id: learner, name: recipient.name },
      buyerId: actor.id,
      connection,
      now: Date.now(),
    };
  };
  const record = key(learner);
  const read = () => kvGet<Gift[]>(record);
  if (input) {
    let id = input.id;
    if (input.action === "preview") {
      if (!uuid(input.requestKey)) reject("Invalid preview request.");
      id = billingOrderId(actor.id + ":" + learner, input.requestKey);
    }
    if (!isBillingOrderId(id)) reject("Invalid gift identifier.");
    const orderId = id;
    await retryAtomicUpdate<Gift[], void>(
      read,
      async (old) => {
        const gifts = old ?? [];
        const changed = changeGift(
          gifts,
          await context(),
          input,
          orderId,
          randomUUID(),
        );
        return { result: undefined, next: changed ? gifts : undefined };
      },
      (previous, next) =>
        previous
          ? kvCompareAndSet(record, previous, next)
          : kvSetNX(record, next),
    );
  }
  return giftView((await read()) ?? [], await context());
}
