"use client";
import { Check, Clock3, X } from "lucide-react";
import type { ClassroomMember } from "./types";

export function MembershipRequests({
  members,
  busyId,
  onResolve,
}: {
  members: ClassroomMember[];
  busyId: string | null;
  onResolve: (studentId: string, action: "approve" | "reject") => Promise<void>;
}) {
  return (
    <section
      className="card classroom-requests"
      aria-labelledby="enrollment-requests-title"
    >
      <div className="card-title">
        <h3 id="enrollment-requests-title">
          <Clock3 size={18} /> Student approval requests
        </h3>
        <span className="tag">{members.length} PENDING</span>
      </div>
      <p className="muted">
        Approve students you recognize before they can access this classroom’s
        assignments and files.
      </p>
      {members.length ? (
        <ul className="classroom-request-list">
          {members.map((member) => (
            <li key={member.id} className="classroom-request-row">
              <div>
                <strong>{member.name}</strong>
                <small className="muted">
                  Requested {new Date(member.joinedAt).toLocaleDateString()}
                </small>
              </div>
              <div className="classroom-request-actions">
                <button
                  className="btn primary small"
                  onClick={() => void onResolve(member.id, "approve")}
                  disabled={busyId !== null}
                  aria-label={`Approve ${member.name}`}
                >
                  <Check size={15} />
                  {busyId === member.id ? "Updating…" : "Approve"}
                </button>
                <button
                  className="btn ghost small"
                  onClick={() => void onResolve(member.id, "reject")}
                  disabled={busyId !== null}
                  aria-label={`Reject ${member.name}`}
                >
                  <X size={15} />
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted classroom-empty">
          No pending requests. New requests will appear here after students
          enter your classroom code.
        </p>
      )}
    </section>
  );
}
