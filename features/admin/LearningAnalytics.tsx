"use client";
import { useRef, useState } from "react";
import { displayDateTime, fmt } from "@/lib/client/format";
import type { LearningReport, Metric } from "@/lib/domain/learning-analytics";
import { useScopedResource } from "@/features/connections/useScopedResource";
import styles from "./DecisionDesk.module.css";

const labels: Record<Metric, string> = {
  eligible: "Assigned learners",
  started: "Started work",
  completed: "Completed and released",
  reviewed: "Opened answer review",
  returned: "Returned for an independent check",
  mastered: "Reached lesson mastery",
};
const count = (n: number | null) => (n === null ? "Protected" : fmt(n));
const rate = (n: number | null, d: number | null) =>
  n === null || !d ? null : (100 * n) / d;

function MetricBar({
  label,
  n,
  d,
  previous,
}: {
  label: string;
  n: number | null;
  d: number | null;
  previous: boolean;
}) {
  const pct = rate(n, d);
  return (
    <div>
      <small>
        {previous ? "Previous" : "Current"} · {count(n)}
        {pct !== null && " / " + count(d) + " · " + pct.toFixed(1) + "%"}
      </small>
      {pct !== null && (
        <progress
          aria-label={label + (previous ? ", previous" : ", current")}
          max={100}
          value={pct}
          className={previous ? styles.previous : undefined}
        />
      )}
    </div>
  );
}

export function LearningAnalytics({ accountId }: { accountId: string }) {
  const period = useRef<HTMLSelectElement>(null);
  const [days, setDays] = useState("30");
  const [cohort, setCohort] = useState("all");
  const { value, error, update } = useScopedResource<LearningReport>(
    accountId,
    "/api/admin/learning?days=" + days + "&cohort=" + cohort,
  );
  return (
    <section className={`card ${styles.panel}`} aria-label="Learning outcomes">
      <div className={styles.heading}>
        <h3>Learning outcomes</h3>
        <button
          className="btn secondary small"
          type="button"
          onClick={() => void update()}
        >
          Refresh outcomes
        </button>
      </div>
      <div className={styles.filters}>
        <label className="field">
          Reporting period
          <select ref={period} value={days} onChange={(e) => setDays(e.target.value)}>
            {[7, 30, 90].map((n) => (
              <option key={n} value={n}>
                Last {n} days
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Activity cohort
          <select value={cohort} onChange={(e) => setCohort(e.target.value)}>
            <option value="all">All classroom work</option>
            <option value="assignment">Assignments</option>
            <option value="assessment">Quizzes and exams</option>
          </select>
        </label>
        <button type="button" className="btn ghost small"
          disabled={days === "30" && cohort === "all"}
          onClick={() => {
            setDays("30");
            setCohort("all");
            period.current?.focus();
          }}>
          Reset outcomes filters
        </button>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !value ? (
        <p role="status">Checking classroom evidence…</p>
      ) : (
        <>
          <p>
            Each learner counts once per activity stage in each period.
            Correct responses count answers. Compare the current period
            ({displayDateTime(value.current.from)} to {displayDateTime(value.generatedAt)})
            with the previous period starting {displayDateTime(value.previous.from)}.
          </p>
          {value.current.eligible === 0 && (
            <p role="status">No eligible classroom work in this period.</p>
          )}
          <div className={styles.chart}>
            {(Object.keys(labels) as Metric[]).map((key) => (
              <div className={styles.metric} key={key}>
                <strong>{labels[key]}</strong>
                {[value.current, value.previous].map((w, i) => (
                  <MetricBar
                    key={i}
                    label={labels[key]}
                    n={w[key]}
                    d={w.eligible}
                    previous={!!i}
                  />
                ))}
              </div>
            ))}
            <div className={styles.metric}>
              <strong>Correct responses</strong>
              {[value.current, value.previous].map((w, i) => (
                <MetricBar
                  key={i}
                  label="Correct responses"
                  n={w.correct}
                  d={w.total}
                  previous={!!i}
                />
              ))}
            </div>
          </div>
          <p>
            Each learner counts once per measure and period across indexed
            classrooms. Cohorts overlap. Rates use current members with
            assigned, non-excused work available by the period end. Starts use
            timed attempts. Completion uses the latest complete, released
            submission. Accuracy uses graded questions including skips, with
            current corrections.
          </p>
          <p>
            Reviews count the first recorded opening of a released answer
            review. Earlier views cannot be reconstructed. Returns require fresh
            independent lesson checks. Mastery requires verified standard or
            advanced checks, including a delayed success. Activity can follow
            work from earlier periods.
          </p>
          <small className="muted">
            Missing, withheld and unindexed evidence can reduce coverage.
            Historical rosters are unavailable. Small groups and small
            complements under three are protected. No rate is shown without a
            denominator.
          </small>
        </>
      )}
    </section>
  );
}
