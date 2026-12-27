"use client";
import { useEffect, useState } from "react";
import type { AssistantView } from "@/lib/domain/center-planning";
import { useScopedResource } from "../connections/useScopedResource";
import styles from "./CenterPlanning.module.css";

export function CenterAssistant({
  account,
  scope,
}: {
  account: string;
  scope: Record<string, string>;
}) {
  const { value, busy, error, update } = useScopedResource<
    AssistantView | { saved: string }
  >(account, "/api/center/assistant?" + new URLSearchParams(scope));
  const [notice, tell] = useState("");
  useEffect(() => {
    if (value && "saved" in value) {
      tell(
        value.saved === "announcement"
          ? "Announcement posted in class notices."
          : "Timetable event added to the classroom schedule.",
      );
      void update();
    }
  }, [value, update]);
  const proposal = value && "revision" in value ? value : null;
  const slot = proposal?.timetable;
  function save(action: "announcement" | "timetable") {
    tell("");
    if (proposal)
      void update({
        ...scope,
        revision: proposal.revision,
        action,
        confirm: true,
      });
  }
  return (
    <section className={styles.panel} aria-label="Center assistant">
      <h4>Center assistant</h4>
      {notice && <p role="status">{notice}</p>}
      {error ? (
        <p role="alert">{error}</p>
      ) : !proposal ? (
        <p role="status">Checking report access…</p>
      ) : (
        <>
          <p>
            These suggestions use the selected classroom report. Confirm each
            action separately.
          </p>
          <strong>Sources</strong>
          {proposal.source.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <div className={styles.columns}>
            <article className={styles.review}>
              <h5>Class announcement</h5>
              {!proposal.announcement ? (
                <p>
                  No authorized audience. Check enrollment access and current
                  class membership.
                </p>
              ) : (
                <>
                  <p>{proposal.announcement}</p>
                  <p>Class notices only · {proposal.recipients} recipients</p>
                  <button
                    type="button"
                    className="btn primary small"
                    disabled={busy}
                    onClick={() => save("announcement")}
                  >
                    Confirm announcement
                  </button>
                </>
              )}
            </article>
            <article className={styles.review}>
              <h5>Timetable suggestion</h5>
              {!slot ? (
                <p>
                  No eligible learners or available class slot in the next week.
                </p>
              ) : (
                <>
                  <p>
                    <strong>{slot.title}</strong>
                  </p>
                  <p>{slot.description}</p>
                  <p>
                    {new Date(slot.startsAt).toLocaleString("en-US", {
                      dateStyle: "medium",
                      timeStyle: "long",
                    })}{" "}
                    · 45 minutes
                  </p>
                  <p>
                    First open 14:00 UTC slot on the classroom calendar this
                    week, starting tomorrow. Check instructor availability
                    before adding the lesson.
                  </p>
                  <button
                    type="button"
                    className="btn primary small"
                    disabled={busy}
                    onClick={() => save("timetable")}
                  >
                    Confirm timetable event
                  </button>
                </>
              )}
            </article>
          </div>
          {busy && <p role="status">Saving your decision…</p>}
        </>
      )}
      <button
        type="button"
        className="btn secondary small"
        disabled={busy}
        onClick={() => {
          tell("");
          void update();
        }}
      >
        Refresh suggestions
      </button>
    </section>
  );
}
