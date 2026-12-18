"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
  const { t: ui } = useInterfaceLanguage();
  if (!items.length) return <p className="muted">{ui(emptyText)}</p>;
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
                  ? `${item.source === "assignment" ? "Due " : "Starts "}${new Date(item.startsAt).toLocaleString()}`
                  : ui("No deadline set")}
                {item.endsAt
                  ? ` – ${new Date(item.endsAt).toLocaleString()}`
                  : ""}
              </small>
            </div>
            <span className="tag">
              {item.status === "submitted"
                ? ui("Submitted")
                : item.status === "closed"
                  ? ui("Deadline passed")
                  : item.source === "event"
                    ? ui("Class session")
                    : ui("To do")}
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
              ? ui("Open assignment")
              : ui("Open classroom")}
          </button>
        </article>
      ))}
    </div>
  );
}
