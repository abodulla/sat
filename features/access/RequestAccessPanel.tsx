"use client";
import { useEffect, useState } from "react";
import { request } from "@/lib/client/api";
import type { AccountRole } from "@/lib/roles";
import type { RequestedStaffRole, StaffAccessRequest } from "@/lib/domain/staff-requests";
import { ShieldCheck, GraduationCap, X } from "lucide-react";

type Status = { role: AccountRole; request: StaffAccessRequest | null };
const roleName = { instructor: "Instructor", admin: "Administrator" };

export function RequestAccessPanel({ accountId }: { accountId: string }) {
  const [value, setValue] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    setLoading(true);
    setValue(null);
    setError("");
    void request<Status>("/api/access-requests", "GET", undefined, { accountId, timeoutMs: 15000 })
      .then(result => { if (live) setValue(result); })
      .catch(err => { if (live) setError((err as Error).message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [accountId, refresh]);

  async function changeRequest(role?: RequestedStaffRole) {
    const current = value?.request;
    if (!value || busy || (!role && current?.status !== "pending")) return;
    setBusy(true);
    setError("");
    try {
      const result = await request<Pick<Status, "request">>(
        "/api/access-requests",
        role ? "POST" : "DELETE",
        role ? { role } : {
          expectedRole: current?.role,
          expectedRequestedAt: current?.requestedAt,
          expectedRequestId: current?.requestId,
        },
        { accountId, timeoutMs: 15000 },
      );
      setValue({ ...value, request: result.request });
    } catch (err) {
      // After an interrupted write, check its outcome before another action.
      setValue(null);
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const last = value?.request;
  return (
    <section className="card dash-staff-request" aria-label="Request staff access">
      <div className="card-title">
        <h3><ShieldCheck size={19} aria-hidden="true" /> Request staff access</h3>
        {!loading && (error || last?.status === "pending") && (
          <button type="button" className="btn secondary small" disabled={busy}
            onClick={() => setRefresh(n => n + 1)}>Refresh status</button>
        )}
      </div>
      {error && <p role="alert" className="dash-warning">{error}</p>}
      {loading && <p className="muted" role="status">Checking your access…</p>}
      {last?.status === "pending" ? (
        <div className="dash-staff-pending">
          <div role="status">
            <strong>{roleName[last.role]} request pending</strong>
            <p className="muted">
              {last.role === "admin" ? "Only the primary administrator can approve this request." : "An administrator must approve this request."}
              {" "}You can keep using your current workspace.
            </p>
          </div>
          <button type="button" className="btn secondary small" disabled={busy}
            onClick={() => void changeRequest()}><X size={15} aria-hidden="true" /> Cancel request</button>
        </div>
      ) : value && (
        <>
          {last && <p className="muted" role="status">
            {roleName[last.role]} request {last.status}.
            {last.status === "approved" && value.role !== last.role && " Reload the workspace to see your current access."}
          </p>}
          {(value.role === "student" || value.role === "instructor") && (
            <>
              <p className="muted">
                {value.role === "student" && "An administrator can approve instructor access. "}
                Only the primary administrator can grant administrator access.
                Your role changes only after approval. Your SAT history stays saved.
              </p>
              <div className="role-actions">
                {value.role === "student" && <button className="btn secondary" type="button" disabled={busy}
                  onClick={() => void changeRequest("instructor")}><GraduationCap size={16} aria-hidden="true" /> Request instructor access</button>}
                <button type="button" className="btn ghost" disabled={busy}
                  onClick={() => void changeRequest("admin")}><ShieldCheck size={16} aria-hidden="true" /> Request administrator access</button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
