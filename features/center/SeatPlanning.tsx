"use client";
import { useState, useEffect } from "react";
import type { PlanningView } from "@/lib/domain/center-planning";
import { useScopedResource } from "../connections/useScopedResource";
import styles from "./CenterPlanning.module.css";

export function SeatPlanning({
  account,
  ledgerRevision,
  refresh,
}: {
  account: string;
  ledgerRevision: string;
  refresh: () => void;
}) {
  const { value, busy, error, update } = useScopedResource<
    PlanningView | { allocated: number }
  >(
    account,
    "/api/center/seat-planning?ledger=" + encodeURIComponent(ledgerRevision),
  );
  const [notice, tell] = useState("");
  useEffect(() => {
    if (value && "allocated" in value) {
      tell(`Simulated allocation saved for ${value.allocated} learners.`);
      refresh();
    }
  }, [value, refresh]);
  return (
    <section className={styles.panel} aria-label="Seat demand forecast">
      <h4>Seat demand forecast</h4>
      {notice && <p role="status">{notice}</p>}
      {error ? (
        <p role="alert">{error}</p>
      ) : !value || "allocated" in value ? (
        <p role="status">Checking learner coverage…</p>
      ) : (
        <Batch
          key={value.revision}
          view={value}
          busy={busy}
          run={(input) => {
            tell("");
            void update(input);
          }}
        />
      )}
      <button
        className="btn secondary small"
        type="button"
        disabled={busy}
        onClick={() => {
          tell("");
          void update();
        }}
      >
        Refresh forecast
      </button>
    </section>
  );
}
function Batch({
  view,
  busy,
  run,
}: {
  view: PlanningView;
  busy: boolean;
  run: (input: object) => void;
}) {
  const { forecast: f, candidates, until, enabled, revision } = view;
  const [selected, select] = useState<string[]>([]);
  const [preview, review] = useState(view.preview);
  const [reason, explain] = useState("");
  useEffect(() => {
    if (view.preview) review(view.preview);
  }, [view.preview]);
  const change = (ids: string[]) => {
    select(ids);
    review(undefined);
  };
  const expiry = new Date(until).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "long",
  });
  const canSelectAll = candidates.length <= Math.min(200, f.available);
  return (
    <>
      <div className={styles.review}>
        <strong>
          {f.demand} seats needed · {f.available} available · {f.shortfall}{" "}
          short
        </strong>
        <p>
          {f.enrollments} enrollments in {f.classes} managed classes ·{" "}
          {f.learners} unique learners · {f.covered} already covered
        </p>
      </div>
      <p>
        One seat per active learner across all approved center enrollments. We
        exclude waiting requests and subtract paid plans, study grants, gifts
        and sponsorships once per learner. Free access alone still counts toward
        demand. This estimate makes no purchases or assignments.
      </p>
      {!!f.blocked && (
        <p>
          Release inactive seats for {f.blocked} learners before reallocating.
        </p>
      )}
      {!f.learners ? (
        <p>No eligible enrollments yet.</p>
      ) : !f.demand ? (
        <p>Everyone has coverage.</p>
      ) : !enabled ? (
        <p>Batch allocation is available only in an isolated simulation.</p>
      ) : !f.available ? (
        <p>No seats are available in the current allocation.</p>
      ) : (
        !!candidates.length && (
          <fieldset disabled={busy}>
            <legend>Simulate a batch from existing seats</legend>
            <p>
              Choose up to {Math.min(200, f.available)} learners. Each seat
              depends on the class shown and ends by {expiry}.
            </p>
            {canSelectAll && (
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={selected.length === candidates.length}
                  onChange={(e) =>
                    change(
                      e.target.checked ? candidates.map((c) => c.learner) : [],
                    )
                  }
                />
                Select all uncovered learners
              </label>
            )}
            {candidates.map((c) => (
              <label className={styles.check} key={c.learner}>
                <input
                  type="checkbox"
                  checked={selected.includes(c.learner)}
                  onChange={(e) =>
                    change(
                      e.target.checked
                        ? [...selected, c.learner]
                        : selected.filter((id) => id !== c.learner),
                    )
                  }
                />
                <span>
                  <bdi>{c.name}</bdi> · <bdi>{c.roomName}</bdi>
                </span>
              </label>
            ))}
            {selected.length > Math.min(f.available, 200) && (
              <p role="alert">Choose fewer learners to fit the batch.</p>
            )}
            <button
              className="btn secondary small"
              type="button"
              disabled={
                !selected.length || selected.length > Math.min(f.available, 200)
              }
              onClick={() =>
                run({ action: "preview", learners: selected, revision })
              }
            >
              Preview batch
            </button>
            {preview && (
              <article className={styles.review}>
                <h5>Batch preview</h5>
                <p role="status">
                  {preview.learners.length} seats through {expiry} ·{" "}
                  {f.available - preview.learners.length} remaining
                </p>
                <ul>
                  {candidates
                    .filter((c) => preview.learners.includes(c.learner))
                    .map((c) => (
                      <li key={c.learner}>
                        <bdi>{c.name}</bdi> · <bdi>{c.roomName}</bdi>
                      </li>
                    ))}
                </ul>
                <p>
                  Personal coverage and study history stay intact. No payment or
                  renewal.
                </p>
                <label className="field">
                  Batch reason (4–250 characters, no personal data)
                  <input
                    value={reason}
                    maxLength={250}
                    onChange={(e) => explain(e.target.value)}
                  />
                </label>
                <button
                  className="btn primary small"
                  type="button"
                  disabled={reason.trim().length < 4}
                  onClick={() =>
                    run({
                      action: "allocate",
                      ...preview,
                      revision,
                      reason,
                      confirm: true,
                    })
                  }
                >
                  Confirm simulated allocation
                </button>
              </article>
            )}
            {busy && <p role="status">Checking the batch…</p>}
          </fieldset>
        )
      )}
    </>
  );
}
