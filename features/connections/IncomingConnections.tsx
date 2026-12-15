"use client";
import { useState } from "react";
import {
  RefreshCcw,
  ShieldCheck,
  UserRoundCheck,
  UserRoundX,
} from "lucide-react";
import { useConsentLinks } from "./useConsentLinks";
import type { ConsentKind } from "@/lib/domain/consent-links";
import { InstructorClassroomProposals } from "@/features/center/InstructorClassroomProposals";

export function IncomingConnections({
  accountId,
  kind,
  onToast,
}: {
  accountId: string;
  kind: ConsentKind;
  onToast: (message: string, error?: boolean) => void;
}) {
  const { links, loading, error, busy, refresh, mutate } = useConsentLinks(
    kind,
    onToast,
    accountId,
  );
  const parent = kind === "parent";
  const [assignmentChoices, setAssignmentChoices] = useState<
    Record<string, boolean>
  >({});
  const decide = (action: "approve" | "decline" | "revoke", id: string) => {
    const sharing =
      parent && action === "approve" && assignmentChoices[id] === true;
    const detail =
      action === "approve" && parent
        ? sharing
          ? " This parent will see aggregate progress and classroom assignment titles, due dates, submission status and numeric results."
          : " This parent will see aggregate progress only. Assignment summaries remain private."
        : action === "revoke" && !parent
          ? " This stops classroom summary sharing and all center management for classrooms assigned to you. Student enrollment and teaching records are preserved."
          : "";
    if (
      !window.confirm(
        "Confirm " +
          action +
          " for this " +
          (parent ? "parent" : "learning center") +
          "?" +
          detail,
      )
    )
      return;
    void mutate(action, {
      requesterId: id,
      ...(parent && action === "approve" ? { shareAssignments: sharing } : {}),
    });
  };
  const changeSharing = (id: string, share: boolean) => {
    if (
      !window.confirm(
        share
          ? "Share classroom assignment titles, due dates, submission status and numeric results with this parent? Your answers and teacher notes remain private."
          : "Stop sharing assignment summaries with this parent? Aggregate progress sharing will remain active.",
      )
    )
      return;
    void mutate("assignment-sharing", {
      requesterId: id,
      shareAssignments: share,
    });
  };
  return (
    <div className="role-operation-page">
      <header className="role-operation-header">
        <div>
          <span className="role-operation-eyebrow">
            {parent ? "STUDENT ACCOUNT" : "INSTRUCTOR ACCOUNT"} / PRIVACY
          </span>
          <h2>{parent ? "Parent Connections" : "Center Invitations"}</h2>
          <p>
            {parent
              ? "Choose which parents can view your aggregate study progress. Assignment summaries need your separate permission. You can stop sharing at any time."
              : "An approved connection shares class-level activity, attendance counts and session dates. Management of a new center classroom needs your separate approval below."}
          </p>
        </div>
        <button
          className="btn secondary"
          type="button"
          onClick={refresh}
          disabled={busy || loading}
        >
          <RefreshCcw size={16} /> Refresh
        </button>
      </header>
      <section className="card consent-safety-intro">
        <ShieldCheck size={19} />
        <div>
          <strong>Approval is always your decision.</strong>
          <p>
            {parent
              ? "Only connect with a parent or guardian you recognize. No answers, personal notes or saved questions are shared."
              : "Only accept an organization you trust. Summary sharing excludes student rosters, individual grades and question answers. Center-managed classes additionally require your approval and students' enrollment acknowledgement."}
          </p>
        </div>
      </section>
      {error && (
        <p role="alert" className="dash-warning">
          {error}
        </p>
      )}
      {loading && (
        <p className="card role-operation-status" role="status">
          Loading connection requests…
        </p>
      )}
      {!loading && links.length === 0 && (
        <p className="card role-operation-status">
          {parent
            ? "No parents have requested access yet. A parent can request a connection using your SAT Studio email."
            : "No centers have invited you. A center can send an invitation to your registered instructor email."}
        </p>
      )}
      {!loading && (
        <div className="role-operation-cards">
          {links.map((item) => (
            <article className="card consent-link-card" key={item.id}>
              <div className="consent-link-primary">
                <span className="role-operation-avatar" aria-hidden="true">
                  {(item.name ?? item.email).slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <strong>{item.name ?? item.email}</strong>
                  <small>{item.email}</small>
                  <small>
                    Requested {new Date(item.requestedAt).toLocaleDateString()}
                  </small>
                </div>
                <span className={"consent-status " + item.status}>
                  {item.status}
                </span>
              </div>
              {parent && item.status === "pending" && (
                <label className="checkline">
                  <input
                    type="checkbox"
                    checked={assignmentChoices[item.id] === true}
                    disabled={busy || loading}
                    onChange={(event) =>
                      setAssignmentChoices((previous) => ({
                        ...previous,
                        [item.id]: event.target.checked,
                      }))
                    }
                  />
                  Also share classroom assignment titles, due dates, submission
                  status and numeric results. Answers and teacher notes stay
                  private.
                </label>
              )}
              {parent && item.status === "approved" && (
                <p className="muted">
                  {item.shareAssignments
                    ? "Sharing aggregate progress and assignment summaries."
                    : "Sharing aggregate progress only. Assignment summaries are private."}
                </p>
              )}
              <div className="consent-link-actions">
                {item.status === "pending" && (
                  <>
                    <button
                      type="button"
                      className="btn primary small"
                      disabled={busy}
                      onClick={() => decide("approve", item.id)}
                    >
                      <UserRoundCheck size={15} /> Approve
                    </button>
                    <button
                      type="button"
                      className="btn secondary small"
                      disabled={busy}
                      onClick={() => decide("decline", item.id)}
                    >
                      <UserRoundX size={15} /> Decline
                    </button>
                  </>
                )}
                {item.status === "approved" && (
                  <button
                    type="button"
                    className="btn secondary small"
                    disabled={busy}
                    onClick={() => decide("revoke", item.id)}
                  >
                    Revoke access
                  </button>
                )}
                {parent && item.status === "approved" && (
                  <button
                    type="button"
                    className="btn secondary small"
                    disabled={busy || loading}
                    onClick={() =>
                      changeSharing(item.id, !item.shareAssignments)
                    }
                  >
                    {item.shareAssignments
                      ? "Stop sharing assignments"
                      : "Share assignment summaries"}
                  </button>
                )}
                {item.status !== "approved" && item.status !== "pending" && (
                  <small className="muted">This connection is inactive.</small>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {!parent && <InstructorClassroomProposals onToast={onToast} />}
    </div>
  );
}
