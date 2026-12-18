"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useEffect, useState } from "react";
import { request } from "@/lib/client/api";
import type { CenterProposalView } from "@/lib/domain/center-management";

export function InstructorClassroomProposals({
  onToast,
}: {
  onToast: (message: string, error?: boolean) => void;
}) {
  const { t: ui } = useInterfaceLanguage();
  const [items, setItems] = useState<CenterProposalView[]>([]);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible")
        setVersion((value) => value + 1);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    void request<{ proposals: CenterProposalView[] }>(
      "/api/center/instructor-proposals",
    )
      .then((result) => {
        if (active) {
          setItems(result.proposals);
          setError("");
        }
      })
      .catch((reason) => {
        if (active) {
          setItems([]);
          setError(
            reason instanceof Error
              ? reason.message
              : "Teaching proposals could not be loaded.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [version]);
  async function decide(
    item: CenterProposalView,
    action: "approve" | "decline" | "set-management",
    enabled?: boolean,
  ) {
    const message =
      action === "approve"
        ? `Approve ${item.name} for ${item.centerName}? This creates a new classroom assigned to you and permits the center to manage acknowledged enrollments, the schedule and attendance. Your other classrooms, student answers, grades and private messages remain private.`
        : action === "decline"
          ? "Decline this classroom proposal? No classroom or enrollment will be created."
          : enabled
            ? "Restore this center's enrollment, scheduling and attendance management for this classroom?"
            : "Revoke center management for this classroom? Teaching content, student memberships and progress will be preserved.";
    if (busy || !window.confirm(message)) return;
    setBusy(true);
    try {
      await request(
        "/api/center/instructor-proposals",
        "POST",
        action === "set-management"
          ? {
              action,
              roomId: item.id,
              enabled,
              expectedRevision: item.management?.revision,
            }
          : { action, proposalId: item.id },
      );
      onToast(
        action === "approve"
          ? "Classroom approved and created."
          : action === "decline"
            ? "Classroom proposal declined."
            : enabled
              ? "Center management enabled."
              : "Center management revoked.",
      );
      setVersion((value) => value + 1);
    } catch (reason) {
      onToast(
        reason instanceof Error
          ? reason.message
          : "Could not update classroom permission.",
        true,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card family-insight">
      <div className="role-operation-section-head">
        <div>
          <h3>{ui("Center-managed classroom proposals")}</h3>
          <p>
            {ui("Summary sharing alone never grants management rights. Review each new classroom separately. Students must acknowledge center enrollment and attendance access when they join.")}
          </p>
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={loading || busy}
          onClick={() => setVersion((value) => value + 1)}
        >
          {ui("Refresh proposals")}
        </button>
      </div>
      {error && (
        <p role="alert" className="dash-warning">
          {error}
        </p>
      )}
      {loading && <p role="status">{ui("Loading classroom proposals…")}</p>}
      {!loading && !items.length && !error && (
        <p className="muted">{ui("No institutional classroom proposals yet.")}</p>
      )}
      <div className="role-operation-cards">
        {!loading &&
          items.map((item) => (
            <article className="card consent-link-card" key={item.id}>
              <h4>{item.name}</h4>
              <p>
                {item.centerName} · {item.status}
              </p>
              {item.description && <p>{item.description}</p>}
              {item.status === "pending" && (
                <div className="consent-link-actions">
                  <button
                    type="button"
                    className="btn primary small"
                    disabled={busy || !item.connectionApproved}
                    onClick={() => void decide(item, "approve")}
                  >
                    {ui("Approve managed classroom")}
                  </button>
                  <button
                    type="button"
                    className="btn secondary small"
                    disabled={busy}
                    onClick={() => void decide(item, "decline")}
                  >
                    {ui("Decline classroom")}
                  </button>
                </div>
              )}
              {!item.connectionApproved && (
                <p className="muted">
                  {ui("The center connection is inactive, so management is blocked.")}
                </p>
              )}
              {item.status === "approved" && !item.management && (
                <button
                  type="button"
                  className="btn secondary small"
                  disabled={busy || !item.connectionApproved}
                  onClick={() => void decide(item, "approve")}
                >
                  {ui("Finish classroom setup")}
                </button>
              )}
              {item.management && (
                <div className="consent-link-actions">
                  <span className="tag">
                    {ui("Management")} {item.management.status}
                  </span>
                  <button
                    type="button"
                    className="btn secondary small"
                    disabled={
                      busy ||
                      (item.management.status !== "active" &&
                        !item.connectionApproved)
                    }
                    onClick={() =>
                      void decide(
                        item,
                        "set-management",
                        item.management?.status !== "active",
                      )
                    }
                  >
                    {item.management.status === "active"
                      ? ui("Revoke classroom management")
                      : ui("Enable classroom management")}
                  </button>
                </div>
              )}
            </article>
          ))}
      </div>
      <p className="muted">
        {ui("Revoking the overall center connection also blocks its classroom management. Per-class revocation preserves your teaching workspace and all student records.")}
      </p>
    </section>
  );
}
