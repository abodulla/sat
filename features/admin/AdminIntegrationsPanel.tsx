"use client";

import { useEffect, useState } from "react";
import { Activity, BrainCircuit, Mail, RefreshCcw, Server } from "lucide-react";
import { Alert } from "@/components/atoms/Alert";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";

type IntegrationReport = {
  checkedAt: string;
  services: {
    accountStorage: { configured: boolean; provider: string; reachable: boolean };
    aiStudyAgent: { configured: boolean; runtimeAvailability: "not-probed" };
    passwordRecoveryEmail: {
      configured: boolean;
      provider: string;
      deliveryStatus: "not-probed";
    };
  };
  limitations: string[];
};

function State({ label, configured }: { label: string; configured: boolean }) {
  return (
    <span className="tag" aria-label={label} data-state={configured ? "configured" : "unconfigured"}>
      {label}
    </span>
  );
}

export function AdminIntegrationsPanel() {
  const [report, setReport] = useState<IntegrationReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void dashboardJson<IntegrationReport>("/api/admin/integrations", controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setReport(value);
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : "Integration status unavailable.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision]);

  return (
    <section className="card" aria-label="System integrations status">
      <div className="card-title">
        <div>
          <h3><Activity size={19} /> External service configuration</h3>
          <p className="muted">
            Server-side configuration checks only. Secrets are never returned or displayed.
          </p>
        </div>
        <button className="btn secondary small" type="button" disabled={loading}
          onClick={() => setRevision((value) => value + 1)}>
          <RefreshCcw size={15} /> Refresh
        </button>
      </div>
      {error && <Alert>{error}</Alert>}
      {loading ? <p className="muted" role="status">Checking integration configuration…</p> : report ? (
        <>
          <div style={{ display: "grid", gap: 14 }}>
            <article className="role-operation-row">
              <span><Server size={18} /> Account storage</span>
              <div style={{ display: "grid", justifyItems: "end", gap: 4 }}>
                <State
                  configured={report.services.accountStorage.configured}
                  label={
                    !report.services.accountStorage.configured
                      ? "Not configured"
                      : report.services.accountStorage.reachable
                        ? "Reachable"
                        : "Configured · unreachable"
                  }
                />
                <small className="muted">{report.services.accountStorage.provider}</small>
              </div>
            </article>
            <article className="role-operation-row">
              <span><BrainCircuit size={18} /> AI Study Agent</span>
              <div style={{ display: "grid", justifyItems: "end", gap: 4 }}>
                <State
                  configured={report.services.aiStudyAgent.configured}
                  label={report.services.aiStudyAgent.configured ? "Configured · not tested" : "Not configured"}
                />
                <small className="muted">No model request was sent</small>
              </div>
            </article>
            <article className="role-operation-row">
              <span><Mail size={18} /> Password recovery &amp; verification email ({report.services.passwordRecoveryEmail.provider})</span>
              <div style={{ display: "grid", justifyItems: "end", gap: 4 }}>
                <State
                  configured={report.services.passwordRecoveryEmail.configured}
                  label={report.services.passwordRecoveryEmail.configured ? "Configured · not tested" : "Not configured"}
                />
                <small className="muted">Used for password recovery and account verification; no test email was sent</small>
              </div>
            </article>
          </div>
          <div style={{ marginTop: 18 }}>
            <h4>Verification limitations</h4>
            {report.limitations.map((item) => <p className="muted" key={item}>{item}</p>)}
          </div>
          <small className="muted">Checked {new Date(report.checkedAt).toLocaleString()}</small>
        </>
      ) : null}
    </section>
  );
}
