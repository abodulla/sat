"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Database, RefreshCcw, ShieldAlert, XCircle } from "lucide-react";
import { Alert } from "@/components/atoms/Alert";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";

type DatabaseReport = {
  checkedAt: string;
  provider: string;
  configured: boolean;
  reachable: boolean;
  probe: {
    status: "passed" | "not-verified";
    initialWrite: boolean;
    readBack: boolean;
    compareAndSet: boolean;
    staleWriteRejected: boolean;
    finalValueVerified: boolean;
    cleanupSucceeded: boolean;
    durationMs: number;
  };
  limitations: string[];
};

const CHECKS: { key: keyof DatabaseReport["probe"]; label: string }[] = [
  { key: "initialWrite", label: "Temporary write accepted" },
  { key: "readBack", label: "Written value read back" },
  { key: "compareAndSet", label: "Atomic update accepted" },
  { key: "staleWriteRejected", label: "Stale update rejected" },
  { key: "finalValueVerified", label: "Final value verified" },
  { key: "cleanupSucceeded", label: "Temporary probe cleaned up" },
];

export function AdminDatabaseReliabilityPanel() {
  const [report, setReport] = useState<DatabaseReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void dashboardJson<DatabaseReport>("/api/admin/database", controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setReport(value);
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : "Database status unavailable.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision]);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section className="card" aria-label="Database reliability diagnostics">
        <div className="card-title">
          <div>
            <h3><Database size={19} /> Storage reliability checks</h3>
            <p className="muted">
              A short-lived synthetic read/write and concurrency probe against the configured provider.
            </p>
          </div>
          <button className="btn secondary small" type="button" disabled={loading}
            onClick={() => setRevision((value) => value + 1)}>
            <RefreshCcw size={15} /> Refresh
          </button>
        </div>
        {error && <Alert>{error}</Alert>}
        {loading ? <p className="muted" role="status">Running storage checks…</p> : report ? (
          <>
            <div className="role-operation-metrics">
              <div><span>Provider</span><strong>{report.provider}</strong></div>
              <div><span>Connection</span><strong>{report.reachable ? "Reachable" : "Unavailable"}</strong></div>
              <div><span>Concurrency probe</span><strong>{report.probe.status === "passed" ? "Passed" : "Not verified"}</strong></div>
              <div><span>Probe duration</span><strong>{report.probe.durationMs} ms</strong></div>
            </div>
            <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
              <h4>Probe results</h4>
              {CHECKS.map((check) => {
                const passed = report.probe[check.key] === true;
                return (
                  <div className="role-operation-row" key={check.key}>
                    <span>{check.label}</span>
                    <strong style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      {passed ? <CheckCircle2 size={16} aria-label="Passed" /> : <XCircle size={16} aria-label="Not verified" />}
                      {passed ? "Passed" : "Not verified"}
                    </strong>
                  </div>
                );
              })}
            </div>
            <p className="muted" style={{ marginTop: 14 }}>
              The probe uses a random, short-lived key and removes it after testing. A failed cleanup is reported rather than hidden.
            </p>
            <small className="muted">Checked {new Date(report.checkedAt).toLocaleString()}</small>
          </>
        ) : null}
      </section>
      {report && (
        <section className="card">
          <h3><ShieldAlert size={17} /> Reliability limitations</h3>
          {report.limitations.map((item) => <p className="muted" key={item}>{item}</p>)}
          <p className="muted">
            A successful probe does not certify provider durability, replication, backup restoration, or every application write path.
          </p>
        </section>
      )}
    </div>
  );
}
