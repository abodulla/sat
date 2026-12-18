"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
  const { t: ui } = useInterfaceLanguage();
  return (
    <section
      className="card classroom-requests"
      aria-labelledby="enrollment-requests-title"
    >
      <div className="card-title">
        <h3 id="enrollment-requests-title">
          <Clock3 size={18} /> {ui("Student approval requests")}
        </h3>
        <span className="tag">{members.length} {ui("PENDING")}</span>
      </div>
      <p className="muted">
        {ui("Approve students you recognize before they can access this classroom’s assignments and files.")}
      </p>
      {members.length ? (
        <ul className="classroom-request-list">
          {members.map((member) => (
            <li key={member.id} className="classroom-request-row">
              <div>
                <strong>{member.name}</strong>
                <small className="muted">
                  {ui("Requested")} {new Date(member.joinedAt).toLocaleDateString()}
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
                  {busyId === member.id ? ui("Updating…") : ui("Approve")}
                </button>
                <button
                  className="btn ghost small"
                  onClick={() => void onResolve(member.id, "reject")}
                  disabled={busyId !== null}
                  aria-label={`Reject ${member.name}`}
                >
                  <X size={15} />
                  {ui("Reject")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted classroom-empty">
          {ui("No pending requests. New requests will appear here after students enter your classroom code.")}
        </p>
      )}
    </section>
  );
}
