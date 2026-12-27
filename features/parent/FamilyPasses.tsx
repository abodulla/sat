"use client";

import { FamilyGifts } from "./FamilyGifts";
import type { PublicBillingOrder } from "@/lib/domain/billing";
import { displayDateTime } from "@/lib/client/format";
import { useScopedResource } from "@/features/connections/useScopedResource";

export function FamilyPasses({
  accountId,
  learner,
}: {
  accountId: string;
  learner: string;
}) {
  const { value, error, update } = useScopedResource<{
    orders: PublicBillingOrder[];
    giftRecipients: { id: string }[];
  }>(accountId, "/api/billing");
  // Only the buyer's own passes for this still-approved learner. A connection
  // never grants visibility into a learner's other purchases or sponsorships.
  const eligible = value?.giftRecipients.some((item) => item.id === learner);
  const passes = eligible
    ? value?.orders.filter(
        (order) =>
          order.beneficiaryId === learner &&
          order.mode === "live" &&
          order.pass,
      )
    : [];
  return (
    <section className="card family-insight">
      <h3>Gift passes for this learner</h3>
      {error ? (
        <p role="alert">{error}</p>
      ) : !value ? (
        <p role="status">Checking gift passes…</p>
      ) : !eligible ? (
        <p>Gift details are unavailable for this connection.</p>
      ) : !passes?.length ? (
        <p>No confirmed gift passes from your account.</p>
      ) : (
        passes.map(({ id, planName, pass }) => {
          if (!pass) return null;
          const state =
            pass.state === "revoked"
              ? "Revoked"
              : pass.state === "suspended"
                ? "Under review"
                : pass.active
                  ? "Active until " + displayDateTime(pass.endsAt)
                  : Date.parse(pass.startsAt) > Date.now()
                    ? "Starts " + displayDateTime(pass.startsAt)
                    : "Ended " + displayDateTime(pass.endsAt);
          return (
            <p key={id}>
              <strong>{planName}</strong> · {state}
            </p>
          );
        })
      )}
      <button
        type="button"
        className="btn secondary small"
        onClick={() => void update()}
      >
        Refresh gift passes
      </button>
      {eligible && !error && (
        <FamilyGifts accountId={accountId} learner={learner} />
      )}
    </section>
  );
}
