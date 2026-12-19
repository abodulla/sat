"use client";
import { displayDate } from "@/lib/client/format";
import { DateInput } from "@/components/molecules/DateInput";
import { useState, type FormEvent } from "react";
import type { ManagedClassroomView } from "@/lib/domain/center-management";

type EventView = ManagedClassroomView["events"][number];
function localInput(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}
const localToday = () => localInput(new Date().toISOString()).slice(0, 10);

export function ManagedClassroomDetails({
  room,
  scopes,
  busy,
  stale,
  onSave,
  onRefresh,
}: {
  scopes?: import("@/lib/domain/center-management").Duty[];
  room: ManagedClassroomView;
  busy: boolean;
  stale: boolean;
  onSave: (
    payload: Record<string, unknown>,
    expectedRevision?: string,
  ) => Promise<boolean>;
  onRefresh: () => void;
}) {
  const available=(["enrollment","schedule","attendance"] as const).filter(s=>(scopes??room.scopes).includes(s));
  const [chosen, setSection] = useState<
    "enrollment" | "schedule" | "attendance"
  >(scopes?.[0]??"enrollment");
  const section=available.includes(chosen)?chosen:available[0];
  const [eventId, setEventId] = useState("");
  const [eventRevision, setEventRevision] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<EventView["kind"]>("lesson");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [studentId, setStudentId] = useState("");
  const [date, setDate] = useState(localToday);
  const [status, setStatus] = useState("present");
  const [error, setError] = useState("");
  const disabled = busy || stale;
  const editedEventChanged = Boolean(
    eventId && eventRevision !== room.revision,
  );
  function resetEvent() {
    setEventId("");
    setEventRevision("");
    setTitle("");
    setDescription("");
    setKind("lesson");
    setStartsAt("");
    setEndsAt("");
    setError("");
  }
  function editEvent(event: EventView) {
    setEventId(event.id);
    setEventRevision(room.revision);
    setTitle(event.title);
    setDescription(event.description);
    setKind(event.kind);
    setStartsAt(localInput(event.startsAt));
    setEndsAt(event.endsAt ? localInput(event.endsAt) : "");
    setError("");
  }
  async function saveEvent(event: FormEvent) {
    event.preventDefault();
    if (disabled || editedEventChanged) return;
    const start = new Date(startsAt);
    const end = endsAt ? new Date(endsAt) : null;
    if (
      !Number.isFinite(start.getTime()) ||
      (end && (!Number.isFinite(end.getTime()) || end <= start))
    ) {
      setError("Choose a valid start time and an end time after the start.");
      return;
    }
    setError("");
    if (
      await onSave(
        {
          action: "event",
          eventAction: eventId ? "update" : "create",
          ...(eventId ? { eventId } : {}),
          title,
          description,
          kind,
          startsAt: start.toISOString(),
          endsAt: end?.toISOString() ?? "",
        },
        eventId ? eventRevision : undefined,
      )
    )
      resetEvent();
  }
  async function decideEnrollment(id: string, decision: "approve" | "reject") {
    if (
      disabled ||
      !window.confirm(
        decision === "approve"
          ? "Approve this student's enrollment request?"
          : "Reject this enrollment request?",
      )
    )
      return;
    await onSave({ action: "enrollment", studentId: id, decision });
  }
  async function saveAttendance(event: FormEvent) {
    event.preventDefault();
    const selectedStudent = studentId || room.members[0]?.id;
    if (disabled || !selectedStudent) return;
    setError("");
    await onSave({
      action: "attendance",
      studentId: selectedStudent,
      date,
      status,
    });
  }
  return (
    <section
      className="card family-insight"
      aria-label="Managed classroom records"
    >
      <div className="role-operation-section-head">
        <div style={{ display: "grid", gap: 6 }}>
          <span className="role-operation-eyebrow">
            INSTITUTIONAL CLASSROOM
          </span>
          <h3>{room.name}</h3>
          <p>Responsible instructor: {room.teacherName}</p>
          {!scopes && room.code && <p>Enrollment code: <strong>{room.code}</strong></p>}
          <p className="muted">
            Students review center enrollment and attendance access before requesting to join. Their answers, grades and private instructor conversations remain private.
          </p>
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={busy}
          onClick={onRefresh}
        >
          Refresh classroom records
        </button>
      </div>
      {stale && (
        <p className="dash-warning" role="alert">
          Classroom records may have changed. Refresh and review them before saving another change.
        </p>
      )}
      {error && (
        <p className="dash-warning" role="alert">
          {error}
        </p>
      )}
      <div className="consent-link-actions" aria-label="Management sections">
        {!available.length && <p>Reporting only. Open Center Reports to view shared totals.</p>}
        {available.map((value) => (
          <button
            key={value}
            type="button"
            className={"btn " + (section === value ? "primary" : "secondary")}
            aria-pressed={section === value}
            onClick={() => {
              setSection(value);
              setError("");
            }}
          >
            {value === "enrollment"
              ? "Enrollment"
              : value === "schedule"
                ? "Schedule"
                : "Attendance"}
          </button>
        ))}
      </div>
      {section === "enrollment" && (
        <>
          {!scopes && <form key={room.revision} onSubmit={e=>{
            e.preventDefault();
            if(!disabled&&window.confirm("Update the enrollment limit for this classroom?"))
              void onSave({action:"capacity",capacity:Number(new FormData(e.currentTarget).get("capacity"))});
          }}>
            <label className="field">Classroom seats
              <input type="number" name="capacity" required min={1} max={200} defaultValue={room.capacity} disabled={disabled}/>
            </label>
            <button type="submit" className="btn secondary small" disabled={disabled}>Set seat limit</button>
          </form>}
          <h4>Enrollment requests</h4>
          {room.full&&<p role="status">Waiting list · All seats are taken. Pending requests stay here until reviewed. A place never grants automatic access.</p>}
          {!room.pendingMembers.length && (
            <p className="muted">No pending enrollment requests.</p>
          )}
          <div className="role-operation-cards">
            {room.pendingMembers.map((member) => (
              <article className="card consent-link-card" key={member.id}>
                <strong>{member.name}</strong>
                <small>
                  Center access acknowledged{" "}
                  {new Date(member.acknowledgedAt).toLocaleDateString("en-US")}
                </small>
                <div className="consent-link-actions">
                  <button
                    type="button"
                    className="btn primary small"
                    disabled={disabled||room.full}
                    onClick={() => void decideEnrollment(member.id, "approve")}
                  >
                    Approve enrollment
                  </button>
                  <button
                    type="button"
                    className="btn secondary small"
                    disabled={disabled}
                    onClick={() => void decideEnrollment(member.id, "reject")}
                  >
                    Reject enrollment
                  </button>
                </div>
              </article>
            ))}
          </div>
          <h4>Approved students</h4>
          {!room.members.length && (
            <p className="muted">
              No approved students yet. Share this classroom's code with learners who choose to request enrollment.
            </p>
          )}
          <div className="role-operation-cards">
            {room.members.map((member) => (
              <article className="card consent-link-card" key={member.id}>
                <strong>{member.name}</strong>
                <small>
                  Requested enrollment{" "}
                  {new Date(member.joinedAt).toLocaleDateString("en-US")}
                </small>
              </article>
            ))}
          </div>
        </>
      )}
      {section === "schedule" && (
        <>
          <h4>{eventId ? "Edit classroom event" : "Add classroom event"}</h4>
          {editedEventChanged && (
            <p className="dash-warning" role="alert">
              Classroom records changed while you were editing. Choose Edit again to load the current event, or cancel this edit.
            </p>
          )}
          <form className="role-operation-cards" onSubmit={saveEvent}>
            <label className="field">
              <span>Event title</span>
              <input
                required
                minLength={3}
                maxLength={100}
                value={title}
                disabled={disabled}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <label className="field">
              <span>Event description</span>
              <textarea
                maxLength={600}
                value={description}
                disabled={disabled}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
            <label className="field">
              <span>Event type</span>
              <select
                value={kind}
                disabled={disabled}
                onChange={(event) =>
                  setKind(event.target.value as EventView["kind"])
                }
              >
                <option value="lesson">Lesson</option>
                <option value="exam">Exam</option>
                <option value="deadline">Deadline</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="field">
              <span>Start time (your local time)</span>
              <DateInput
                required
                withTime
                value={startsAt}
                disabled={disabled}
                onChange={setStartsAt}
              />
            </label>
            <label className="field">
              <span>End time (optional)</span>
              <DateInput
                withTime
                value={endsAt}
                disabled={disabled}
                onChange={setEndsAt}
              />
            </label>
            <div className="consent-link-actions">
              <button
                type="submit"
                className="btn primary"
                disabled={disabled || editedEventChanged}
              >
                {eventId ? "Save event changes" : "Add event"}
              </button>
              {eventId && (
                <button
                  type="button"
                  className="btn secondary"
                  disabled={busy}
                  onClick={resetEvent}
                >
                  Cancel event edit
                </button>
              )}
            </div>
          </form>
          <h4>Classroom schedule</h4>
          {!room.events.length && (
            <p className="muted">No events scheduled for this classroom.</p>
          )}
          <div className="role-operation-cards">
            {[...room.events]
              .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
              .map((event) => (
                <article className="card consent-link-card" key={event.id}>
                  <strong>{event.title}</strong>
                  <p>
                    {event.kind} · {new Date(event.startsAt).toLocaleString("en-US")}
                    {event.endsAt
                      ? " – " + new Date(event.endsAt).toLocaleString("en-US")
                      : ""}
                  </p>
                  {event.venue && <p>{event.venue}</p>}
                  {event.description && <p>{event.description}</p>}
                  <div className="consent-link-actions">
                    <button
                      type="button"
                      className="btn secondary small"
                      disabled={disabled}
                      onClick={() => editEvent(event)}
                    >
                      Edit event
                    </button>
                    <button
                      type="button"
                      className="btn secondary small"
                      disabled={disabled}
                      onClick={() => {
                        if (window.confirm("Delete this classroom event?"))
                          void onSave({
                            action: "event",
                            eventAction: "delete",
                            eventId: event.id,
                          }).then((saved) => {
                            if (saved && eventId === event.id) resetEvent();
                          });
                      }}
                    >
                      Delete event
                    </button>
                  </div>
                </article>
              ))}
          </div>
        </>
      )}
      {section === "attendance" && (
        <>
          <h4>Record attendance</h4>
          <p className="muted">
            Record only observed attendance. An unmarked day has no attendance status. Private instructor notes are preserved.
          </p>
          <form className="role-operation-cards" onSubmit={saveAttendance}>
            <label className="field">
              <span>Student</span>
              <select
                required
                disabled={disabled || !room.members.length}
                value={studentId || room.members[0]?.id || ""}
                onChange={(event) => setStudentId(event.target.value)}
              >
                {!room.members.length && (
                  <option value="">Approve enrollment first</option>
                )}
                {room.members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Attendance date</span>
              <DateInput
                required
                value={date}
                disabled={disabled}
                onChange={setDate}
              />
            </label>
            <label className="field">
              <span>Attendance status</span>
              <select
                value={status}
                disabled={disabled}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="absent">Absent</option>
                <option value="excused">Excused</option>
                <option value="clear">Clear mark</option>
              </select>
            </label>
            <button
              type="submit"
              className="btn primary"
              disabled={disabled || !room.members.length}
            >
              Save attendance
            </button>
          </form>
          <h4>Attendance for {date ? displayDate(date) : "selected day"}</h4>
          <div className="role-operation-cards">
            {room.members.map((member) => (
              <article className="card consent-link-card" key={member.id}>
                <strong>{member.name}</strong>
                <span>
                  {room.attendance.find(
                    (mark) =>
                      mark.studentId === member.id && mark.date === date,
                  )?.status ?? "Not recorded"}
                </span>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
