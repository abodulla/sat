"use client";
import { useState } from "react";
import { RefreshCcw, UserRoundCheck, UserRoundX } from "lucide-react";
import { useConsentLinks } from "./useConsentLinks";
import type { ConsentLink } from "./types";
import type { ConsentKind } from "@/lib/domain/consent-links";
import { InstructorClassroomProposals } from "@/features/center/InstructorClassroomProposals";

export function IncomingConnections({
  kind,
  onToast,
}: {
  kind: ConsentKind;
  onToast: (message: string, error?: boolean) => void;
}) {
  const { links, loading, loadFailed, error, busy, refresh, mutate } =
    useConsentLinks(kind, onToast);
  const parent = kind === "parent";
  const [assignmentChoices, setAssignmentChoices] = useState<
    Record<string, boolean>
  >({});
  const decide = (
    action: "approve" | "decline" | "revoke",
    link: ConsentLink,
  ) => {
    const { id, email } = link;
    const sharing =
      parent && action === "approve" && assignmentChoices[id] === true;
    const scope = parent
      ? "This shares your SAT target, latest score, practice and exam summaries, study dates and task counts. " +
        (sharing
          ? "It also shares class names, assignment titles, deadlines, submission times, status and numeric results."
          : "Classroom assignments stay private.")
      : "This shares class totals, attendance counts and session details. Managing a new class requires your separate approval.";
    const confirmation =
      action === "approve"
        ? `Approve access for ${email}? ${scope}`
        : action === "decline"
          ? `Decline the request from ${email}? No access will be granted.`
          : parent
            ? `Revoke access for ${email}? Progress and assignment sharing will stop.`
            : `Revoke access for ${email}? This stops summary sharing and management of all your classes by this center. Enrollments and teaching records are preserved.`;
    if (!window.confirm(confirmation)) return;
    void mutate(action, {
      requesterId: id,
      ...(parent && action === "approve" ? { shareAssignments: sharing } : {}),
    });
  };
  const changeSharing = ({ id, email }: ConsentLink, share: boolean) => {
    if (
      !window.confirm(
        share
          ? `Share class names, assignment titles, deadlines, submission times, status and numeric results with ${email}? Answers and teacher notes stay private.`
          : `Stop sharing assignment summaries with ${email}? Your progress summary will still be shared.`,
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
          <h2>{parent ? "Parent Connections" : "Center Invitations"}</h2>
          <p>
            {parent
              ? "Approve only a parent you recognize. They’ll see your target, latest score and exam result, practice statistics, study dates and task counts. Assignments need separate permission. Answers, notes and saved questions stay private."
              : "Approval shares class totals, attendance counts and scheduled events. Centers need separate permission to manage a new class. Grades, answers and private messages stay private."}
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
      {!loading && !loadFailed && links.length === 0 && (
        <p className="card role-operation-status">
          {parent
            ? "No parents have requested access yet. A parent can request a connection using your SAT Studio email."
            : "No centers have invited you. A center can send an invitation to your registered instructor email."}
        </p>
      )}
      {!loading && !loadFailed && links.length > 0 && (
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
                <label className="assignment-sharing-choice">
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
                  <span>
                    Also share class names, assignment titles, deadlines,
                    submission times, status and numeric results. Answers and
                    teacher notes stay private.
                  </span>
                </label>
              )}
              {parent && item.status === "approved" && (
                <p className="muted">
                  {item.shareAssignments
                    ? "Sharing progress and assignment summaries."
                    : "Sharing progress only. Assignment summaries are private."}
                </p>
              )}
              <div className="consent-link-actions">
                {item.status === "pending" && (
                  <>
                    <button
                      type="button"
                      className="btn primary small"
                      disabled={busy}
                      onClick={() => decide("approve", item)}
                    >
                      <UserRoundCheck size={15} /> Approve
                    </button>
                    <button
                      type="button"
                      className="btn secondary small"
                      disabled={busy}
                      onClick={() => decide("decline", item)}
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
                    onClick={() => decide("revoke", item)}
                  >
                    Revoke access
                  </button>
                )}
                {parent && item.status === "approved" && (
                  <button
                    type="button"
                    className="btn secondary small"
                    disabled={busy || loading}
                    onClick={() => changeSharing(item, !item.shareAssignments)}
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
