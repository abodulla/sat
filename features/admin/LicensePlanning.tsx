"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { ApiError, request } from "@/lib/client/api";
import {
  formatEgp,
  parseEgpAmount,
} from "@/features/billing/billing-view-model";
import type { PlanningView } from "@/lib/domain/license-planning";
import styles from "./LicensePlanning.module.css";

const endpoint = "/api/admin/commercial/licensing";
const date = new Date().toISOString().slice(0, 10);

function Input({
  name,
  label,
  type = "text",
  format,
  initial,
  min,
  max,
  optional = false,
}: {
  name: string;
  label: string;
  type?: string;
  format?: "day" | "period";
  initial?: number | string;
  min?: number;
  max?: number;
  optional?: boolean;
}) {
  return (
    <label className="field">
      <span>
        {label}
        {format === "day"
          ? " · YYYY-MM-DD"
          : format === "period"
            ? " · YYYY-MM"
            : ""}
      </span>
      <input
        name={name}
        type={type}
        min={min}
        max={max}
        pattern={
          format === "day"
            ? "20[0-9]{2}-[0-9]{2}-[0-9]{2}"
            : format === "period"
              ? "20[0-9]{2}-[0-9]{2}"
              : undefined
        }
        maxLength={format === "day" ? 10 : format === "period" ? 7 : 240}
        required={!optional}
        defaultValue={initial}
      />
    </label>
  );
}

export function LicensePlanning({ accountId }: { accountId: string }) {
  const [data, setData] = useState<PlanningView | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [members, setMembers] = useState(1);
  const [version, setVersion] = useState(0);
  const inFlight = useRef(false);
  const run = useCallback(
    async (body?: Record<string, unknown>) => {
      if (inFlight.current) return;
      setBusy(true);
      inFlight.current = true;
      setError("");
      setNotice("");
      try {
        const result = await request<PlanningView>(
          endpoint,
          body ? "PUT" : "GET",
          body,
          { accountId },
        );
        setData(result);
        if (!body) {
          setVersion((v) => v + 1);
          setMembers(result.scenario?.members.length ?? 1);
        } else
          setNotice(
            body.action === "compare"
              ? "Comparison saved. Public prices are unchanged."
              : "Estimate saved. No seats purchased or allocated.",
          );
      } catch (e) {
        if (e instanceof ApiError && [401, 403].includes(e.status))
          setData(null);
        setError(e instanceof Error ? e.message : "Refresh to retry.");
      } finally {
        setBusy(false);
        inFlight.current = false;
      }
    },
    [accountId],
  );
  useEffect(() => {
    void run();
  }, [run]);
  function save(
    event: FormEvent<HTMLFormElement>,
    action: "compare" | "estimate",
  ) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    const common = {
      action,
      expectedRevision: data?.revision,
      reason: value("reason"),
    };
    try {
      if (action === "estimate")
        void run({
          ...common,
          centerId: value("center"),
          period: value("period"),
          seats: Number(value("seats")),
        });
      else
        void run({
          ...common,
          scenario: {
            start: value("start"),
            members: Array.from({ length: members }, (_, i) => ({
              personalUntil: value("personal" + i) || undefined,
              sponsoredUntil: value("sponsor" + i) || undefined,
            })),
            offers: ["A", "B"].map((key) => ({
              tier: value("tier" + key),
              days: Number(value("days" + key)),
              firstCents: parseEgpAmount(value("first" + key)),
              additionalCents: /^0(?:\.0{1,2})?$/.test(value("extra" + key))
                ? 0
                : parseEgpAmount(value("extra" + key)),
            })),
          },
        });
    } catch (e) {
      setNotice("");
      setError(e instanceof Error ? e.message : "Check the draft prices.");
    }
  }
  const scenario = data?.scenario;
  return (
    <section
      className={`card cards-spaced ${styles.panel}`}
      aria-label="License planning"
    >
      <div className="section-head">
        <h3>License planning</h3>
        <button
          type="button"
          className="btn ghost small"
          disabled={busy}
          onClick={() => void run()}
        >
          Refresh saved drafts
        </button>
      </div>
      {busy && <p role="status">Updating license data…</p>}
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {data && (
        <>
          <details>
            <summary>Family pricing simulation</summary>
            <p>
              Compare private drafts. Prices apply to the full term. Existing
              personal or family passes and sponsored days count once per
              learner, up to the listed expiry dates (exclusive, UTC).
            </p>
            <form key={"offers" + version} onSubmit={(e) => save(e, "compare")}>
              <fieldset disabled={busy}>
                <legend>Family coverage</legend>
                <div className={styles.grid}>
                  <Input
                    name="start"
                    label="Start date"
                    format="day"
                    initial={scenario?.start ?? date}
                  />
                  <label className="field">
                    <span>Learners</span>
                    <select
                      value={members}
                      onChange={(e) => setMembers(Number(e.target.value))}
                    >
                      {Array.from({ length: 12 }, (_, i) => (
                        <option key={i}>{i + 1}</option>
                      ))}
                    </select>
                  </label>
                </div>
                {Array.from({ length: members }, (_, i) => (
                  <div key={i} className={styles.grid}>
                    <Input
                      name={"personal" + i}
                      label={`Learner ${i + 1} · pass expiry (optional)`}
                      format="day"
                      initial={scenario?.members[i]?.personalUntil}
                      optional
                    />
                    <Input
                      name={"sponsor" + i}
                      label={`Learner ${i + 1} · sponsor expiry (optional)`}
                      format="day"
                      initial={scenario?.members[i]?.sponsoredUntil}
                      optional
                    />
                  </div>
                ))}
              </fieldset>
              <div className={styles.grid}>
                {["A", "B"].map((key, i) => {
                  const offer = scenario?.offers[i];
                  return (
                    <fieldset disabled={busy} key={key}>
                      <legend>Draft {key}</legend>
                      <label className="field">
                        <span>Tier</span>
                        <select
                          name={"tier" + key}
                          defaultValue={offer?.tier ?? (i ? "Pro" : "Plus")}
                        >
                          <option>Plus</option>
                          <option>Pro</option>
                        </select>
                      </label>
                      <Input
                        name={"days" + key}
                        type="number"
                        min={1}
                        max={365}
                        label="Term in days"
                        initial={offer?.days}
                      />
                      <Input
                        name={"first" + key}
                        label="First learner (EGP)"
                        initial={
                          offer
                            ? (offer.firstCents / 100).toFixed(2)
                            : undefined
                        }
                      />
                      <Input
                        name={"extra" + key}
                        label="Each additional learner (EGP)"
                        initial={
                          offer
                            ? (offer.additionalCents / 100).toFixed(2)
                            : undefined
                        }
                      />
                    </fieldset>
                  );
                })}
              </div>
              <Input name="reason" label="Comparison reason" />
              <button
                type="submit"
                disabled={busy}
                className="btn secondary small"
              >
                Compare and save drafts
              </button>
            </form>
            {data.comparisons.length ? (
              <div className={styles.grid}>
                {data.comparisons.map((offer, i) => (
                  <div key={i}>
                    <strong>
                      Saved {i ? "B" : "A"} · {offer.tier} ·{" "}
                      {formatEgp(offer.totalCents)}
                    </strong>
                    <p>
                      {offer.newDays} new learner-days · {offer.overlapDays}{" "}
                      overlapping · {offer.fullyCovered} already fully covered
                    </p>
                    <p>Expires {offer.endsAt}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p>No saved comparison.</p>
            )}
          </details>
          <details>
            <summary>License demand by month</summary>
            <p>
              Enter each center’s total once per month. A revision replaces its
              previous estimate. Purchases and seat allocation require separate
              manual decisions.
            </p>
            <form
              key={"demand" + version}
              onSubmit={(e) => save(e, "estimate")}
            >
              <fieldset disabled={busy} className={styles.grid}>
                <legend>Center estimate</legend>
                <Input name="center" label="Center account ID" />
                <Input
                  name="period"
                  label="Forecast month"
                  format="period"
                  initial={date.slice(0, 7)}
                />
                <Input
                  name="seats"
                  label="Expected seats"
                  type="number"
                  min={0}
                  max={100000}
                />
                <Input name="reason" label="Estimate reason" />
              </fieldset>
              <button
                type="submit"
                className="btn secondary small"
                disabled={busy}
              >
                Save estimate
              </button>
            </form>
            {data.periods.length ? (
              data.periods.map((row) => (
                <details key={row.period}>
                  <summary>
                    {row.period} · {row.seats} seats · Centers reporting{" "}
                    {row.centers}
                  </summary>
                  <ul>
                    {data.estimates
                      .filter((item) => item.period === row.period)
                      .map((item) => (
                        <li key={item.centerId}>
                          {item.centerId} · {item.seats} seats
                        </li>
                      ))}
                  </ul>
                </details>
              ))
            ) : (
              <p>No center estimates.</p>
            )}
          </details>
          <details>
            <summary>Recent planning changes ({data.audit.length})</summary>
            {data.audit.length ? (
              <ul>
                {data.audit.map((entry, i) => (
                  <li key={i}>
                    {entry.change} · {entry.reason} · {entry.actor} ·{" "}
                    {new Date(entry.at).toLocaleString("en-US")}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No changes recorded.</p>
            )}
          </details>
        </>
      )}
    </section>
  );
}
