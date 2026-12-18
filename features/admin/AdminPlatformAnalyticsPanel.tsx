"use client";

import { useEffect, useState } from "react";
import { Activity, BarChart3, RefreshCcw, Users } from "lucide-react";
import { Alert } from "@/components/atoms/Alert";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";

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

export function AdminPlatformAnalyticsPanel() {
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
      <section className="card" aria-label="Platform account and classroom analytics">
        <div className="card-title">
          <div>
            <h3><BarChart3 size={19} /> Platform overview</h3>
            <p className="muted">Live aggregate counts from the administrative account and classroom indexes.</p>
          </div>
          <button className="btn secondary small" type="button" disabled={loading}
            onClick={() => setRevision((value) => value + 1)}>
            <RefreshCcw size={15} /> Refresh
          </button>
        </div>
        {error && <Alert>{error}</Alert>}
        {loading ? <p className="muted" role="status">Loading aggregate analytics…</p> : report ? (
          <>
            <div className="role-operation-metrics">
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
            <div style={{ marginTop: 18 }}>
              <h4><Activity size={16} /> Usage events · last {report.activity.windowDays} days</h4>
              <div className="role-operation-metrics">
                <div><span>Successful sign-ins</span><strong>{report.activity.totals.signIns}</strong></div>
                <div><span>Workspace saves</span><strong>{report.activity.totals.workspaceSaves}</strong></div>
                <div><span>Practice grading</span><strong>{report.activity.totals.practiceGrades}</strong></div>
              </div>
              <p className="muted">{report.activity.note}</p>
              <div style={{ display: "grid", gap: 6, marginTop: 12 }}>
                <h4>Daily activity · last 7 days</h4>
                {report.activity.daily.slice(-7).map((day) => (
                  <div className="role-operation-row" key={day.date}>
                    <span>{new Date(day.date + "T00:00:00").toLocaleDateString("en-US")}</span>
                    <strong>{day.events["sign-in"] + day.events["workspace-save"] + day.events["practice-grade"]} events</strong>
                  </div>
                ))}
              </div>
              <p className="notice">These are event counts, not unique active users or time spent studying.</p>
            </div>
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
