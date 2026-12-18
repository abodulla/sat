"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useEffect, useState } from "react";
import { Activity, BrainCircuit, Mail, RefreshCcw, Server } from "lucide-react";
import { Alert } from "@/components/atoms/Alert";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";
import { request } from "@/lib/client/api";
import type { EmailDeliveryMode } from "@/lib/domain/auth-email";

type IntegrationReport = {
  checkedAt: string;
  services: {
    accountStorage: { configured: boolean; provider: string; reachable: boolean };
    aiStudyAgent: { configured: boolean; runtimeAvailability: "not-probed" };
    aiTutor: { configured: boolean; runtimeAvailability: "not-probed" };
    passwordRecoveryEmail: {
      configured: boolean;
      provider: string;
      mode: EmailDeliveryMode;
      deliveryStatus: "not-probed";
      canSendTest: boolean;
    };
    customerSupport: { configured: boolean };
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

export function AdminIntegrationsPanel({ accountId }: { accountId?: string | null }) {
  const { t: ui } = useInterfaceLanguage();
  const [report, setReport] = useState<IntegrationReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [sending, setSending] = useState(false);
  const [testError, setTestError] = useState("");
  const [testAccepted, setTestAccepted] = useState(false);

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

  async function sendTest() {
    if (!accountId || sending) return;
    setSending(true);
    setTestError("");
    setTestAccepted(false);
    try {
      await request<{ accepted: true }>("/api/admin/integrations", "POST", undefined, { accountId });
      setTestAccepted(true);
    } catch (reason) {
      setTestError(reason instanceof Error ? reason.message : "Delivery test unavailable.");
    } finally {
      setSending(false);
    }
  }

  const email = report?.services.passwordRecoveryEmail;

  return (
    <section className="card admin-integrations" aria-label={ui("System integrations status")}>
      <div className="card-title">
        <div>
          <h3><Activity size={19} /> {ui("External service configuration")}</h3>
          <p className="muted">
            {ui("Server-side configuration checks only. Secrets are never returned or displayed.")}
          </p>
        </div>
        <button className="btn secondary small" type="button" disabled={loading}
          onClick={() => setRevision((value) => value + 1)}>
          <RefreshCcw size={15} /> {ui("Refresh")}
        </button>
      </div>
      {error && <Alert>{error}</Alert>}
      {loading ? <p className="muted" role="status">{ui("Checking integration configuration…")}</p> : report ? (
        <>
          <div style={{ display: "grid", gap: 14 }}>
            <article className="role-operation-row">
              <span><Server size={18} /> {ui("Account storage")}</span>
              <div className="admin-integration-details">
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
              <span><BrainCircuit size={18} /> {ui("AI Study Agent")}</span>
              <div className="admin-integration-details">
                <State
                  configured={report.services.aiStudyAgent.configured}
                  label={report.services.aiStudyAgent.configured ? "Configured · not tested" : "Not configured"}
                />
                <small className="muted">{ui("No model request was sent")}</small>
              </div>
            </article>
            <article className="role-operation-row">
              <span><BrainCircuit size={18} /> {ui("AI Tutor")}</span>
              <div className="admin-integration-details">
                <State
                  configured={report.services.aiTutor.configured}
                  label={report.services.aiTutor.configured ? "Configured · not tested" : "Not configured"}
                />
              </div>
            </article>
            <article className="role-operation-row">
              <span><Mail size={18} /> {ui("Transactional email")}</span>
              <div className="admin-integration-details">
                <State
                  configured={Boolean(email?.configured)}
                  label={email?.mode === "local-outbox" ? "Local mailbox" : email?.mode === "resend" ? "Resend configured" : "Unavailable"}
                />
                <small className="muted">{ui("Account verification, recovery and consent invitations")}</small>
                {email?.canSendTest && accountId && (
                  <button type="button" className="btn secondary small" disabled={sending}
                    onClick={() => void sendTest()}>
                    {sending ? ui("Sending test…") : ui("Send delivery test")}
                  </button>
                )}
              </div>
            </article>
            {testError && <Alert>{testError}</Alert>}
            {testAccepted && <p className="notice" role="status">{ui("Resend accepted the test. Check the configured inbox for delivery.")}</p>}
            <article className="role-operation-row">
              <span><Mail size={18} /> {ui("Customer support")}</span>
              <div className="admin-integration-details">
                <State configured={report.services.customerSupport.configured}
                  label={report.services.customerSupport.configured ? "Contact configured" : "No public contact configured"} />
                <a href="/help#contact-support">{ui("View support contact")}</a>
              </div>
            </article>
          </div>
          <div style={{ marginTop: 18 }}>
            <h4>{ui("Verification limitations")}</h4>
            {report.limitations.map((item) => <p className="muted" key={item}>{item}</p>)}
          </div>
          <small className="muted">{ui("Checked")} {new Date(report.checkedAt).toLocaleString()}</small>
        </>
      ) : null}
    </section>
  );
}
