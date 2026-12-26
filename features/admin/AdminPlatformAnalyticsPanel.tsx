"use client";
import { LearningAnalytics } from "./LearningAnalytics";

import { useEffect, useState } from "react";
import { Activity, BarChart3, RefreshCcw, Users } from "lucide-react";
import { Alert } from "@/components/atoms/Alert";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";

import { displayDate, fmt } from "@/lib/client/format";
import styles from "./PlatformActivity.module.css";
import { ProviderCosts } from "./ProviderCosts";
import type { CostReport } from "@/lib/domain/provider-cost";

type AnalyticsReport = {
  providerUsage: CostReport | null;
  generatedAt: string;
  coverage: string;
  accounts: {
    indexedTotal: number;
    byRole: Record<"student" | "instructor" | "parent" | "center" | "admin", number>;
  };
  classrooms: { indexedTotal: number };
  activity: {
    status: "event-counts";
    windowDays: number;
    daily: Array<{
      date: string;
      events: { "sign-in": number; "workspace-save": number; "practice-grade": number };
    }>;
    totals: { signIns: number; workspaceSaves: number; practiceGrades: number };
    note: string;
  };
  privacy: string;
};

const ROLE_LABELS = [
  ["student", "Students"],
  ["instructor", "Instructors"],
  ["parent", "Parents"],
  ["center", "Learning centers"],
  ["admin", "Administrators"],
] as const;

export function AdminPlatformAnalyticsPanel({accountId}:{accountId?:string|null}) {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setReport(null);
    setError("");
    void dashboardJson<AnalyticsReport>("/api/admin/analytics", controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setReport(value);
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : "Analytics unavailable.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision]);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {accountId&&<LearningAnalytics accountId={accountId} />}
      <section className="card" aria-label="Platform account and classroom analytics">
        <div className="card-title">
          <div>
            <h3><BarChart3 size={19} /> Platform overview</h3>
          </div>
          <button className="btn secondary small" type="button" disabled={loading}
            onClick={() => setRevision((value) => value + 1)}>
            <RefreshCcw size={15} /> Refresh
          </button>
        </div>
        {error && <Alert>{error}</Alert>}
        {loading ? <p className="muted" role="status">Loading aggregate analytics…</p> : report ? (
          <>
            <div className={styles.totals}>
              <div><span><Users size={14} /> Indexed accounts</span><strong>{report.accounts.indexedTotal}</strong></div>
              <div><span>Indexed classrooms</span><strong>{report.classrooms.indexedTotal}</strong></div>
            </div>
            <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
              <h4>Account distribution</h4>
              {ROLE_LABELS.map(([role, label]) => (
                <div className="role-operation-row" key={role}>
                  <span>{label}</span>
                  <strong>{report.accounts.byRole[role]}</strong>
                </div>
              ))}
            </div>
            <PlatformActivity activity={report.activity} days={days} onDays={setDays} />
            <small className="muted">Generated {new Date(report.generatedAt).toLocaleString("en-US")}</small>
          </>
        ) : null}
      </section>
      {report && <ProviderCosts report={report.providerUsage} />}
      {report && (
        <section className="card">
          <h3>Data coverage and privacy</h3>
          <p className="muted">{report.coverage}</p>
          <p className="muted">{report.privacy}</p>
        </section>
      )}
    </div>
  );
}


function PlatformActivity({activity, days, onDays}: {
  activity: AnalyticsReport["activity"];
  days: number;
  onDays: (value: number) => void;
}) {
  const daily = activity.daily.slice(-days).reverse();
  const { signIns, workspaceSaves, practiceGrades } = days === activity.windowDays
    ? activity.totals
    : daily.reduce((totals, {events}) => ({
        signIns: totals.signIns + events["sign-in"],
        workspaceSaves: totals.workspaceSaves + events["workspace-save"],
        practiceGrades: totals.practiceGrades + events["practice-grade"],
      }), {signIns: 0, workspaceSaves: 0, practiceGrades: 0});

  return (
    <section className={styles.activity} aria-label="Usage events">
      <div className={styles.controls}>
        <h4><Activity size={16} aria-hidden="true" /> Usage events</h4>
        <select aria-label="Activity period" value={days} onChange={event => onDays(Number(event.target.value))}>
          <option value={7}>Last 7 days</option>
          <option value={activity.windowDays}>Last {activity.windowDays} days</option>
        </select>
      </div>
      <div aria-live="polite">
        {daily.length > 0 && <p className="muted">
          {displayDate(daily[daily.length - 1].date)} – {displayDate(daily[0].date)} UTC · Includes today so far
        </p>}
        <div className={styles.totals}>
          <div><span>Successful sign-ins</span><strong>{fmt(signIns)}</strong></div>
          <div><span>Workspace saves</span><strong>{fmt(workspaceSaves)}</strong></div>
          <div><span>Practice grading</span><strong>{fmt(practiceGrades)}</strong></div>
        </div>
      </div>
      <p className="muted">Each event counts separately. One person can generate several events.</p>
      {signIns + workspaceSaves + practiceGrades === 0 && <p role="status">No events recorded during this period.</p>}
      <details>
        <summary>Daily activity · last {days} days</summary>
        <ol className={styles.daily}>
          {daily.map(({date, events}) => (
            <li key={date}>
              <time dateTime={date}>{displayDate(date)}</time>
              <dl>
                <div><dt>Sign-ins</dt><dd>{fmt(events["sign-in"])}</dd></div>
                <div><dt>Workspace saves</dt><dd>{fmt(events["workspace-save"])}</dd></div>
                <div><dt>Practice grading</dt><dd>{fmt(events["practice-grade"])}</dd></div>
              </dl>
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
