"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useState } from "react";
import { CheckCircle2, Database, RefreshCcw, ShieldAlert, XCircle } from "lucide-react";
import { Alert } from "@/components/atoms/Alert";
import { request } from "@/lib/client/api";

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

export function AdminDatabaseReliabilityPanel({ accountId }: { accountId?: string | null }) {
  const { t: ui } = useInterfaceLanguage();
  const [report, setReport] = useState<DatabaseReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function runProbe() {
    if (!accountId || loading) return;
    setLoading(true);
    setError("");
    try {
      setReport(await request<DatabaseReport>("/api/admin/database", "POST", undefined, { accountId }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Database status unavailable.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section className="card" aria-label={ui("Database reliability diagnostics")}>
        <div className="card-title">
          <div>
            <h3><Database size={19} /> {ui("Storage reliability checks")}</h3>
            <p className="muted">
              {ui("A short-lived synthetic read/write and concurrency probe against the configured provider.")}
            </p>
          </div>
          <button className="btn secondary small" type="button" disabled={loading || !accountId}
            onClick={() => void runProbe()}>
            <RefreshCcw size={15} /> {ui("Run probe")}
          </button>
        </div>
        {error && <Alert>{error}</Alert>}
        {loading ? <p className="muted" role="status">{ui("Running storage checks…")}</p> : report ? (
          <>
            <div className="role-operation-metrics">
              <div><span>{ui("Provider")}</span><strong>{report.provider}</strong></div>
              <div><span>{ui("Connection")}</span><strong>{report.reachable ? ui("Reachable") : ui("Unavailable")}</strong></div>
              <div><span>{ui("Concurrency probe")}</span><strong>{report.probe.status === "passed" ? ui("Passed") : ui("Not verified")}</strong></div>
              <div><span>{ui("Probe duration")}</span><strong>{report.probe.durationMs} {ui("ms")}</strong></div>
            </div>
            <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
              <h4>{ui("Probe results")}</h4>
              {CHECKS.map((check) => {
                const passed = report.probe[check.key] === true;
                return (
                  <div className="role-operation-row" key={check.key}>
                    <span>{check.label}</span>
                    <strong style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      {passed ? <CheckCircle2 size={16} aria-label={ui("Passed")} /> : <XCircle size={16} aria-label={ui("Not verified")} />}
                      {passed ? ui("Passed") : ui("Not verified")}
                    </strong>
                  </div>
                );
              })}
            </div>
            <p className="muted" style={{ marginTop: 14 }}>
              {ui("The probe uses a random key with a 60-second expiry and attempts cleanup after testing.")}
            </p>
            <small className="muted">{ui("Checked")} {new Date(report.checkedAt).toLocaleString()}</small>
          </>
        ) : null}
      </section>
      {report && (
        <section className="card">
          <h3><ShieldAlert size={17} /> {ui("Reliability limitations")}</h3>
          {report.limitations.map((item) => <p className="muted" key={item}>{item}</p>)}
          <p className="muted">
            {ui("A successful probe does not certify provider durability, replication, backup restoration, or every application write path.")}
          </p>
        </section>
      )}
    </div>
  );
}
