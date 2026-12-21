"use client";
import { useEffect, useState } from "react";
import { request } from "@/lib/client/api";
import type { AccountRole } from "@/lib/roles";
import type {
  RequestedStaffRole,
  StaffAccessRequest,
} from "@/lib/domain/staff-requests";
import { ShieldCheck, GraduationCap, X } from "lucide-react";
type Status = {
  accountId: string;
  invitationRequired: boolean;
  invitation: { id: string; expires: number } | null;
  role: AccountRole;
  request: StaffAccessRequest | null;
};

export function RequestAccessPanel({ accountId }: { accountId: string }) {
  const [value, setValue] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setValue(null);
    setError("");
    void request<Status>("/api/access-requests", "GET", undefined, {
      accountId,
      timeoutMs: 15000,
    })
      .then((result) => {
        if (live) setValue(result);
      })
      .catch((err) => {
        if (live) setError((err as Error).message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [accountId, refresh]);
  const [response, setResponse] = useState("");
  const [dispute, setDispute] = useState(false);
  async function submit(role: RequestedStaffRole) {
    setBusy(true);
    setError("");
    try {
      const result = await request<{ request: StaffAccessRequest }>(
        "/api/access-requests",
        "POST",
        {
          role,
          ...(role === "instructor" && value?.request?.correction
            ? { response, dispute, revision: value.request.requestId }
            : {}),
          ...(role === "admin" && value?.invitation
            ? { invitation: value.invitation.id }
            : {}),
        },
        { accountId, timeoutMs: 15000 },
      );
      setValue((v) =>
        v
          ? {
              ...v,
              ...(role === "admin" ? { invitation: null } : {}),
              request: result.request,
            }
          : v,
      );
      setResponse("");
      setDispute(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function cancel() {
    setBusy(true);
    setError("");
    try {
      const result = await request<{ request: StaffAccessRequest | null }>(
        "/api/access-requests",
        "DELETE",
        {
          expectedRole: value?.request?.role,
          expectedRequestedAt: value?.request?.requestedAt,
          expectedRequestId: value?.request?.requestId,
        },
        { accountId, timeoutMs: 15000 },
      );
      setValue((v) => (v ? { ...v, request: result.request } : v));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="card dash-staff-request"
      aria-label="Request staff access"
    >
      <div className="card-title">
        <h3>
          <ShieldCheck size={19} aria-hidden="true" /> Request staff access
        </h3>
        {!loading && (error || value?.request?.status === "pending") && (
          <button
            type="button"
            className="btn secondary small"
            disabled={busy}
            onClick={() => setRefresh((n) => n + 1)}
          >
            Refresh status
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="dash-warning">
          {error}
        </p>
      )}
      {loading ? (
        <p className="muted" role="status">
          Checking your access…
        </p>
      ) : value?.request?.status === "pending" ? (
        <div className="dash-staff-pending">
          <div role="status">
            <strong>
              {value.request.role === "admin" ? "Administrator" : "Instructor"}{" "}
              request pending
            </strong>
            <p className="muted">
              Waiting for{" "}
              {value.request.role === "admin"
                ? "the primary administrator"
                : "an administrator"}{" "}
              to approve. You can keep using your current workspace.
            </p>
          </div>
          <button
            type="button"
            className="btn secondary small"
            disabled={busy}
            onClick={() => void cancel()}
          >
            <X size={15} /> Cancel request
          </button>
        </div>
      ) : (
        value && (
          <>
            <p className="muted">
              {value.role === "student" &&
                "An administrator can approve instructor access. "}
              Only the primary administrator can grant administrator access.
            </p>
            <div className="role-actions">
              {value?.invitation && (
                <p>
                  {
                    "You have an internal invitation. Accepting it requests independent approval. It expires "
                  }
                  {new Date(value.invitation.expires).toLocaleString("en-US")}
                </p>
              )}
              {value?.invitationRequired && !value.invitation && (
                <p>Administrator requests require an internal nomination.</p>
              )}
              {value?.request?.correction && (
                <div>
                  <p>Changes requested · {value.request.correction}</p>
                  <label className="field">
                    Revised teaching statement or reason for dispute
                    <textarea
                      maxLength={400}
                      value={response}
                      onChange={(e) => setResponse(e.target.value)}
                    />
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={dispute}
                      onChange={(e) => setDispute(e.target.checked)}
                    />{" "}
                    Dispute this decision and request a different reviewer
                  </label>
                </div>
              )}
              {value?.role === "student" && (
                <button
                  className="btn secondary"
                  type="button"
                  disabled={busy}
                  onClick={() => void submit("instructor")}
                >
                  <GraduationCap size={16} />{" "}
                  {value.request?.correction
                    ? "Resubmit application"
                    : "Request instructor access"}
                </button>
              )}
              {(value?.role === "student" || value?.role === "instructor") &&
                (!value.invitationRequired || value.invitation) && (
                  <button
                    type="button"
                    className="btn ghost"
                    disabled={busy}
                    onClick={() => void submit("admin")}
                  >
                    <ShieldCheck size={16} />{" "}
                    {value.invitation
                      ? "Accept invitation and request review"
                      : "Request administrator access"}
                  </button>
                )}
            </div>
          </>
        )
      )}
      {value?.request &&
        value.request.status !== "pending" &&
        !value.request.correction && (
          <p className="muted" role="status">
            {value.request.role === "admin" ? "Administrator" : "Instructor"}{" "}
            request {value.request.status}.
            {value.request.status === "approved" &&
              value.role !== value.request.role &&
              " Reload your workspace to see your current access."}
          </p>
        )}
      {value && (
        <p className="muted">
          Your SAT history stays saved if your role changes.
        </p>
      )}
    </section>
  );
}
