"use client";

import type { ClassroomSection } from "@/features/classrooms/types";
import type { StudyCommitment } from "@/lib/domain/study-commitments";

export type OpenStudyClassroom = (
  roomId: string,
  assignmentId?: string,
  section?: ClassroomSection,
) => void;

export function CourseworkList({
  items,
  onOpenClassroom,
  emptyText = "No classroom commitments for this date.",
}: {
  items: readonly StudyCommitment[];
  onOpenClassroom: OpenStudyClassroom;
  emptyText?: string;
}) {
  if (!items.length) return <p className="muted">{emptyText}</p>;
  return (
    <div className="academy-stack">
      {items.map((item) => (
        <article
          className="academy-question"
          key={`${item.roomId}:${item.source}:${item.id}`}
        >
          <div className="academy-row" style={{ gap: 12, flexWrap: "wrap" }}>
            <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
              <strong>{item.title}</strong>
              <small className="muted" style={{ display: "block" }}>
                {item.roomName} · {item.kind}
              </small>
              <small className="muted" style={{ display: "block" }}>
                {item.startsAt
                  ? `${item.source === "assignment" ? "Due " : "Starts "}${new Date(item.startsAt).toLocaleString("en-US")}`
                  : "No deadline set"}
                {item.endsAt
                  ? ` – ${new Date(item.endsAt).toLocaleString("en-US")}`
                  : ""}
              </small>
            </div>
            <span className="tag">
              {item.status === "submitted"
                ? "Submitted"
                : item.status === "closed"
                  ? "Deadline passed"
                  : item.source === "event"
                    ? "Class session"
                    : "To do"}
            </span>
          </div>
          <button
            className="btn secondary small"
            type="button"
            onClick={() =>
              onOpenClassroom(
                item.roomId,
                item.source === "assignment" && item.status === "open"
                  ? item.id
                  : undefined,
                item.source === "event" ? "calendar" : "activities",
              )
            }
            style={{ marginTop: 10 }}
          >
            {item.source === "assignment" && item.status === "open"
              ? "Open assignment"
              : "Open classroom"}
          </button>
        </article>
      ))}
    </div>
  );
}
