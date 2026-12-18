"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useEffect, useState } from "react";
import { CheckCircle2, Database, RefreshCcw, ShieldAlert, ShieldCheck } from "lucide-react";
import { Alert } from "@/components/atoms/Alert";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";

type BackupStatus = {
  checkedAt: string;
  storage: { configured: boolean; provider: string; reachable: boolean };
  workspaceRecovery: {
    enabled: boolean;
    retentionDays: number;
    storageTtlDays: number;
    nativeExpiry: boolean;
    cadence: string;
    integrity: string;
    isolation: string;
  };
  infrastructureRecovery: { status: "not-verified"; note: string };
  limitations: string[];
};

export function AdminBackupRecoveryPanel() {
  const { t: ui } = useInterfaceLanguage();
  const [report, setReport] = useState<BackupStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void dashboardJson<BackupStatus>("/api/admin/backups", controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setReport(value);
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : "Backup status unavailable.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision]);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section className="card" aria-label={ui("Backup readiness")}>
        <div className="card-title">
          <div>
            <h3><ShieldCheck size={19} /> {ui("Workspace recovery readiness")}</h3>
            <p className="muted">
              {ui("Live configuration status for the application's per-account recovery snapshots.")}
            </p>
          </div>
          <button className="btn secondary small" type="button" disabled={loading}
            onClick={() => setRevision((value) => value + 1)}>
            <RefreshCcw size={15} /> {ui("Refresh")}
          </button>
        </div>
        {error && <Alert>{error}</Alert>}
        {loading ? <p className="muted" role="status">{ui("Checking recovery configuration…")}</p> : report ? (
          <>
            <div className="role-operation-metrics">
              <div>
                <span>{ui("Storage provider")}</span>
                <strong>{report.storage.provider}</strong>
              </div>
              <div>
                <span>{ui("Storage reachability")}</span>
                <strong>{report.storage.reachable ? ui("Reachable") : ui("Unavailable")}</strong>
              </div>
              <div>
                <span>{ui("Workspace snapshots")}</span>
                <strong>{report.workspaceRecovery.enabled ? ui("Configured") : ui("Unavailable")}</strong>
              </div>
              <div>
                <span>{ui("Retention window")}</span>
                <strong>{report.workspaceRecovery.retentionDays} {ui("days")}</strong>
              </div>
            </div>
            <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
              <h4><Database size={16} /> {ui("Application-level recovery")}</h4>
              <p className="muted">{report.workspaceRecovery.cadence}.</p>
              <p className="muted">{report.workspaceRecovery.integrity}</p>
              <p className="muted">{report.workspaceRecovery.isolation}</p>
              <p className="muted">
                {ui("The app lists a")} {report.workspaceRecovery.retentionDays}{ui("-day recovery window.")}
                {" "}{report.workspaceRecovery.nativeExpiry
                  ? `Redis is set to expire snapshot keys after ${report.workspaceRecovery.storageTtlDays} days.`
                  : `Application reads stop after ${report.workspaceRecovery.storageTtlDays} days. Stored copies follow the provider’s retention policy.`}
              </p>
            </div>
            <div style={{ marginTop: 18 }}>
              <h4><ShieldAlert size={16} /> {ui("Infrastructure disaster recovery")}</h4>
              <p className="muted">{report.infrastructureRecovery.note}</p>
              <p className="notice">
                {ui("Provider-level backup schedules, off-site copies, and a full restore drill remain release gates until independently verified.")}
              </p>
            </div>
            <small className="muted">{ui("Checked")} {new Date(report.checkedAt).toLocaleString()}</small>
          </>
        ) : null}
      </section>
      {report && (
        <section className="card">
          <h3>{ui("What this status does not prove")}</h3>
          {report.limitations.map((item) => <p className="muted" key={item}>{item}</p>)}
          <p className="muted">
            {ui("Administrators cannot browse, export, or restore personal student or instructor snapshots through this report.")}
          </p>
        </section>
      )}
    </div>
  );
}
