"use client";
import { useEffect, useState } from "react";
import { DateInput } from "@/components/molecules/DateInput";
import { Gift } from "lucide-react";
import { useScopedResource } from "@/features/connections/useScopedResource";
import type { GiftView } from "@/lib/domain/family-gifts";
import { displayDateTime } from "@/lib/client/format";
import styles from "./FamilyGifts.module.css";

function localDateTime(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

type GiftChoice = GiftView["gifts"][number];
function MessageForm({
  gift,
  save,
}: {
  gift: GiftChoice;
  save: (input: object) => void;
}) {
  const { message, id } = gift;
  const scheduled = message?.state === "scheduled";
  const [delivery, setDelivery] = useState(() =>
    scheduled ? localDateTime(message.sendAt) : "",
  );
  if (message?.state === "delivered")
    return (
      <p role="status">
        Simulated delivery recorded {displayDateTime(message.deliveredAt!)}.{" "}
        <bdi>{message.text}</bdi>
      </p>
    );
  if (!gift.active) return null;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        save({
          action: "schedule",
          id,
          text: data.get("text"),
          sendAt: new Date(String(data.get("sendAt"))).toISOString(),
          revision: message?.revision ?? null,
        });
      }}
    >
      {scheduled && (
        <p role="status">Scheduled for {displayDateTime(message.sendAt)}.</p>
      )}
      {message?.state === "cancelled" && (
        <p role="status">Message cancelled. The gift stays active.</p>
      )}
      <label>
        Gift message (optional)
        <textarea
          name="text"
          maxLength={400}
          rows={3}
          defaultValue={message?.text ?? ""}
        />
      </label>
      <label>
        Delivery time
        <DateInput
          aria-label="Delivery time"
          withTime
          name="sendAt"
          required
          value={delivery}
          onChange={setDelivery}
        />
      </label>
      <p>
        Use local time (
        {Intl.DateTimeFormat("en-US").resolvedOptions().timeZone}). Due messages
        are recorded here while this page is open or when you return. Nothing is
        sent externally.
      </p>
      <div className={styles.actions}>
        <button type="submit" className="btn secondary">
          {scheduled ? "Save changes" : "Schedule message"}
        </button>
        {scheduled && (
          <button
            type="button"
            className="btn ghost"
            onClick={() =>
              save({ action: "cancel", id, revision: message.revision })
            }
          >
            Cancel message
          </button>
        )}
      </div>
    </form>
  );
}

export function FamilyGifts({
  accountId,
  learner,
}: {
  accountId: string;
  learner: string;
}) {
  const { value, error, busy, update } = useScopedResource<
    GiftView | { disabled: true }
  >(accountId, "/api/family-gifts?learner=" + encodeURIComponent(learner));
  const [selected, select] = useState("");
  const [retry, setRetry] = useState<object>();
  const data = value && !("disabled" in value) ? value : undefined;
  const gift = data?.gifts.find((g) => g.id === selected) ?? data?.gifts[0];

  // The server rechecks the clock, current connection and message under CAS.
  // An old timer can never send stale text or deliver after cancellation.
  useEffect(() => {
    if (!data || busy) return;
    const due = data.gifts
      .filter((g) => g.active && g.message?.state === "scheduled")
      .sort(
        (a, b) => Date.parse(a.message!.sendAt) - Date.parse(b.message!.sendAt),
      )[0];
    if (!due) return;
    const delay = Date.parse(due.message!.sendAt) - data.serverTime;
    if (delay > 20000) return; // useScopedResource refreshes every 20 seconds
    const timer = setTimeout(
      () => void update({ action: "deliver", id: due.id }),
      Math.max(0, delay),
    );
    return () => clearTimeout(timer);
  }, [data, busy, update]);

  if (value && "disabled" in value) return null;
  async function save(input: object) {
    setRetry(input);
    if (await update(input)) {
      setRetry(undefined);
      if ("action" in input && input.action === "preview") select("");
    }
  }
  return (
    <section
      className={styles.panel}
      aria-label="Prepaid gifts"
      aria-busy={busy}
    >
      <h3>
        <Gift size={18} aria-hidden="true" />
        Prepaid gifts
      </h3>
      {error ? (
        <div>
          <p role="alert">{error}</p>
          <div className={styles.actions}>
            {retry && (
              <button
                className="btn secondary"
                disabled={busy}
                type="button"
                onClick={() => void save(retry)}
              >
                Retry gift action
              </button>
            )}
            <button
              className="btn ghost"
              type="button"
              onClick={() => {
                setRetry(undefined);
                void update();
              }}
            >
              Reload gifts
            </button>
          </div>
        </div>
      ) : !data ? (
        <p role="status">Checking gift eligibility…</p>
      ) : (
        <fieldset disabled={busy} aria-label="Gift simulation">
          <p>
            Simulation only. No charge, renewal or live access. A gift never
            changes what the learner shares with you.
          </p>
          {data.plans.length ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const planId = new FormData(event.currentTarget).get("plan");
                void save({
                  action: "preview",
                  planId,
                  requestKey: crypto.randomUUID(),
                });
              }}
            >
              <label>
                Prepaid plan
                <select name="plan">
                  {data.plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} · {plan.durationDays} days
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className="btn secondary">
                Preview gift
              </button>
            </form>
          ) : (
            <p>No prepaid plans are available for simulation.</p>
          )}
          {data.gifts.length > 1 && (
            <label>
              Review a gift
              <select
                value={gift?.id}
                onChange={(event) => select(event.target.value)}
              >
                {data.gifts.map((g, index) => (
                  <option key={g.id} value={g.id}>
                    #{data.gifts.length - index} · {g.planName} ·{" "}
                    {g.status === "pending"
                      ? "Preview"
                      : g.active
                        ? "Active"
                        : "Expired"}
                  </option>
                ))}
              </select>
            </label>
          )}
          {gift && (
            <div className={styles.summary}>
              <div role="status">
                <strong>
                  {gift.status === "pending"
                    ? "Gift preview"
                    : gift.active
                      ? "Simulated gift active"
                      : "Gift expired"}
                </strong>
                <p>
                  Recipient · <bdi>{data.recipient.name}</bdi>
                </p>
                <p>
                  {gift.planName} · {gift.durationDays} days
                </p>
                {gift.startsAt && gift.endsAt ? (
                  <p>
                    {displayDateTime(gift.startsAt)} –{" "}
                    {displayDateTime(gift.endsAt)}
                  </p>
                ) : (
                  <p>
                    Starts on simulated payment. Preview valid until{" "}
                    {displayDateTime(gift.previewUntil!)}.
                  </p>
                )}
                {gift.hourly && (
                  <p>
                    {gift.status === "pending" ? "Projected" : "Current"} hourly
                    limits from your simulated gifts · Tutor {gift.hourly.tutor}{" "}
                    · Study Agent {gift.hourly.agent} · Lessons{" "}
                    {gift.hourly.coach}
                  </p>
                )}
                {gift.overlap && (
                  <p>
                    <strong>Overlaps another gift from you.</strong>
                  </p>
                )}
                <p>
                  Overlapping passes keep their own end dates. The highest
                  allowance for each feature applies until it expires.
                </p>
              </div>
              {gift.status === "pending" ? (
                <button
                  className="btn primary"
                  type="button"
                  onClick={() => void save({ action: "callback", id: gift.id })}
                >
                  Simulate payment
                </button>
              ) : (
                <MessageForm
                  key={gift.id + gift.message?.revision}
                  gift={gift}
                  save={save}
                />
              )}
            </div>
          )}
          {busy && <p role="status">Updating gift…</p>}
        </fieldset>
      )}
    </section>
  );
}
