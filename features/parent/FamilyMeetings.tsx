"use client";
import styles from "./FamilyBoard.module.css";
import { FamilyContact } from "./FamilyContact";
import { MeetingNotes } from "./MeetingNotes";
import { DateInput } from "@/components/molecules/DateInput";
import { displayDateTime } from "@/lib/client/format";
import { downloadReminder } from "./CalendarReminder";
import { request } from "@/lib/client/api";
import { useEffect, useRef, useState } from "react";
import { useScopedResource } from "@/features/connections/useScopedResource";
import type { Office } from "@/lib/domain/family-meetings";

export function FamilyMeetings({
  accountId,
  learner,
}: {
  accountId: string;
  learner?: string;
}) {
  const self = learner === accountId;
  const requestId = useRef(0);
  useEffect(()=>{
    const invalidate = () => {requestId.current++;};
    document.addEventListener("visibilitychange", invalidate);
    window.addEventListener("offline", invalidate);
    return () => {
      invalidate();
      document.removeEventListener("visibilitychange", invalidate);
      window.removeEventListener("offline", invalidate);
    };
  },[accountId,learner]);
  async function remind(roomId: string, slot: Office["slots"][number]) {
    const token = ++requestId.current;
    tell("");
    try {
      const latest = await request<{ offices: Office[] }>(
        "/api/family-meetings" +
          (learner ? "?learner=" + encodeURIComponent(learner) : ""),
        "GET",
        undefined,
        { accountId, timeoutMs:12000 },
      );
      const current = latest.offices
        .find((r) => r.id === roomId)
        ?.slots.find(
          (s) => s.id === slot.id && s.revision === slot.revision && s.booked,
        );
      if (token!==requestId.current || document.hidden) return;
      if (!current) throw new Error();
      downloadReminder(current.start, current.end, false);
      tell(
        "Import the file in your calendar. Remove it there if the meeting changes.",
      );
    } catch {
      if(token===requestId.current) tell("Refresh and check the booking before downloading.");
    }
  }
  const { value, error, update, busy } = useScopedResource<{
    offices: Office[];
  }>(
    accountId,
    "/api/family-meetings" +
      (learner ? "?learner=" + encodeURIComponent(learner) : ""),
  );
  const [notice, tell] = useState("");
  async function save(input: object) {
    requestId.current++;
    tell("");
    if (await update(input)) tell("Meeting calendar updated.");
  }
  return (
    <section
      className={`card family-insight ${styles.meetings}`}
      style={{ overflowWrap: "anywhere" }}
    >
      <h3>{self ? "Office hours" : "Family meetings"}</h3>
      <p>
        {self
          ? "Join a waiting list or confirm a time with your instructor. Check back here for a released place."
          : learner
            ? "Choose a private time with the instructor. Booking shares your name and the learner’s name with that instructor."
            : "Offer one appointment per time slot. Choose enrolled students or authorized guardians for each time."}
      </p>
      <p className="muted">
        Times use your device’s time zone. Calendar reminders contain the time
        only.
      </p>
      <button
        className="btn secondary small"
        disabled={busy}
        onClick={() => void update()}
      >
        Reload meetings
      </button>
      {error ? (
        <p role="alert">{error}</p>
      ) : !value ? (
        <p role="status">Waiting for a connection…</p>
      ) : null}
      {notice && value && <p role="status">{notice}</p>}
      {value && !value.offices.length && <p>No eligible classrooms yet.</p>}
      {value?.offices.map((room) => (
        <details key={room.id} style={{ paddingBlock: 10 }}>
          <summary style={{ cursor: "pointer" }}>
            <bdi>{room.name}</bdi> · <bdi>{room.teacher}</bdi> ·{" "}
            {room.slots.length}
          </summary>
          {!learner && (
            <form
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 10,
                alignItems: "end",
              }}
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                const start = Date.parse(String(data.get("start")));
                if (
                  window.confirm(
                    "Offer this time to " +
                      (data.has("office") ? "students" : "guardians") +
                      " in this class?",
                  )
                )
                  void save({
                    action: "offer",
                    office: data.has("office"),
                    roomId: room.id,
                    start,
                    location: data.get("location"),
                    minutes: Number(data.get("minutes")),
                  });
              }}
            >
              <label className="field">
                Meeting start
                <DateInput withTime required name="start" />
              </label>
              <label className="field">
                Meeting length in minutes
                <select name="minutes">
                  {[15, 30, 45, 60].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <input type="checkbox" name="office" /> Student office hours
                instead of a guardian meeting
              </label>
              <label className="field">
                Meeting place shared with eligible participants (optional)
                <input name="location" maxLength={100} />
              </label>
              <button className="btn secondary small" disabled={busy}>
                Offer meeting
              </button>
            </form>
          )}
          {!room.slots.length && <p>No upcoming times.</p>}
          {room.slots.map((s) => {
            const label =
              s.waiting && s.unavailable
                ? "Leave waiting list"
                : s.unavailable
                  ? "Join waiting list"
                  : s.offered
                    ? "Confirm released place"
                    : learner
                      ? s.booked
                        ? "Cancel booking"
                        : "Book meeting"
                      : "Withdraw time";
            return (
              <div key={s.id} style={{ paddingBlock: 8 }}>
                <time dateTime={new Date(s.start).toISOString()}>
                  {displayDateTime(s.start)}
                </time>{" "}
                · {(s.end - s.start) / 60000} min ·{" "}
                {s.office ? "Office hours" : "Guardian meeting"} ·{" "}
                {s.booked
                  ? "Booked"
                  : s.offered
                    ? "Offered to you"
                    : s.waiting
                      ? "Waiting"
                      : s.unavailable
                        ? "Full"
                        : "Open"}{" "}
                {s.location && <bdi>{s.location} · </bdi>}
                <bdi>{s.participant}</bdi>
                {s.start > Date.now() && (
                  <>
                    {s.booked && (
                      <button
                        type="button"
                        className="btn ghost small"
                        disabled={busy}
                        onClick={() => void remind(room.id, s)}
                      >
                        Download meeting reminder
                      </button>
                    )}{" "}
                    <button
                      className="btn secondary small"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(label + "?"))
                          void save({
                            confirm: true,
                            action: s.unavailable
                              ? s.waiting
                                ? "leave"
                                : "wait"
                              : learner
                                ? s.booked
                                  ? "cancel"
                                  : "book"
                                : "withdraw",
                            id: s.id,
                            revision: s.revision,
                            roomId: room.id,
                          });
                      }}
                    >
                      {label}
                    </button>
                    {s.offered && (
                      <button
                        className="btn ghost small"
                        disabled={busy}
                        onClick={() =>
                          void save({
                            roomId: room.id,
                            id: s.id,
                            revision: s.revision,
                            action: "leave",
                          })
                        }
                      >
                        Decline place
                      </button>
                    )}
                    {learner &&
                      s.booked &&
                      room.slots
                        .filter(
                          (t) => !t.booked && !t.unavailable && !t.waiting,
                        )
                        .map((t) => (
                          <button
                            key={t.id}
                            className="btn ghost small"
                            disabled={busy}
                            onClick={() => {
                              if (
                                window.confirm(
                                  "Release this appointment and move to " +
                                    displayDateTime(t.start) +
                                    "?",
                                )
                              )
                                void save({
                                  roomId: room.id,
                                  id: s.id,
                                  revision: s.revision,
                                  action: "move",
                                  to: t.id,
                                  toRevision: t.revision,
                                  confirm: true,
                                });
                            }}
                          >
                            Move to {displayDateTime(t.start)}
                          </button>
                        ))}
                  </>
                )}
                {s.booked && (
                  <MeetingNotes
                    key={s.revision}
                    slot={s}
                    family={!!learner}
                    busy={busy}
                    save={(data) =>
                      void save({
                        ...data,
                        roomId: room.id,
                        id: s.id,
                        revision: s.revision,
                      })
                    }
                  />
                )}
              </div>
            );
          })}
          {!self && (
            <FamilyContact
              accountId={accountId}
              learner={learner}
              roomId={room.id}
            />
          )}
        </details>
      ))}
    </section>
  );
}
