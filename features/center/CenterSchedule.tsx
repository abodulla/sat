"use client";
import { DateInput } from "@/components/molecules/DateInput";
import { useRef, useState } from "react";
import { CalendarDays, Download } from "lucide-react";
import { request } from "@/lib/client/api";
import { fileDownload } from "@/lib/client/download";
import {
  centerScheduleEntries,
  centerScheduleIcs,
  type CenterRoomSummary,
  type CenterScheduleFilter,
} from "@/lib/domain/consent-summaries";
import type { ConsentResponse } from "@/features/connections/types";

export function CenterSchedule({
  accountId,
  rooms,
  onToast,
}: {
  accountId: string | null;
  rooms: CenterRoomSummary[];
  onToast: (message: string, error?: boolean) => void;
}) {
  const [sessionsOnly, setSessionsOnly] = useState(false);
  const [period, setPeriod] = useState<"upcoming" | "past" | "all">("upcoming");
  const [roomId, setRoomId] = useState("");
  const classroom = useRef<HTMLSelectElement>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [exporting, setExporting] = useState(false);
  const filter: CenterScheduleFilter = {
    period,
    roomId,
    from,
    to,
    sessionsOnly,
  };
  const [invalidFrom, setInvalidFrom] = useState(false);
  const [invalidTo, setInvalidTo] = useState(false);
  const invalidRange = invalidFrom || invalidTo || Boolean(from && to && from > to);
  const [dateReset, setDateReset] = useState(0);
  // A permission refresh can remove a room while this calendar stays open.
  const roomUnavailable = Boolean(roomId && !rooms.some((room) => room.id === roomId));
  const entries = invalidRange || roomUnavailable ? [] : centerScheduleEntries(rooms, filter);
  function resetFilters() {
    setRoomId("");
    setPeriod("upcoming");
    setSessionsOnly(false);
    setDateReset(value => value + 1);
    setInvalidFrom(false);
    setInvalidTo(false);
    setFrom("");
    setTo("");
    classroom.current?.focus();
  }
  async function exportCalendar() {
    if (exporting || !entries.length) return;
    setExporting(true);
    try {
      const current = await request<ConsentResponse>(
        "/api/consent-links?kind=center",
        "GET",
        undefined,
        { accountId: accountId ?? undefined },
      );
      const currentRooms = current.links
        .filter((link) => link.status === "approved")
        .flatMap((link) => link.classrooms ?? []);
      const currentEntries = centerScheduleEntries(currentRooms, filter);
      if (!currentEntries.length) {
        onToast("No currently shared events match this view.", true);
        return;
      }
      fileDownload(
        "sat-studio-center-calendar.ics",
        centerScheduleIcs(currentEntries),
        "text/calendar;charset=utf-8",
      );
      onToast(
        "Shared schedule downloaded. Import the file into your calendar app.",
      );
    } catch (error) {
      onToast(
        error instanceof Error
          ? error.message
          : "Could not export this schedule.",
        true,
      );
    } finally {
      setExporting(false);
    }
  }
  const display = (value: string) =>
    new Date(value).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    });
  return (
    <section className="card family-insight">
      <div className="role-operation-section-head">
        <div>
          <h3>
            <CalendarDays size={19} />{" "}
            {sessionsOnly ? "Teaching sessions" : "Shared classroom calendar"}
          </h3>
          <p>
            {sessionsOnly
              ? "Lessons and exams in classrooms shared with your center."
              : "Lessons, exams and deadlines in classrooms shared with your center."}{" "}
            Times use your device's time zone.
          </p>
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={exporting || !entries.length || invalidRange}
          onClick={() => void exportCalendar()}
        >
          <Download size={16} />{" "}
          {exporting ? "Preparing calendar…" : "Export calendar"}
        </button>
      </div>
      <div className="family-filters calendar-filters" role="group" aria-label="Calendar filters">
        <label className="field">
          <span>Event type</span>
          <select
            value={sessionsOnly ? "sessions" : "all"}
            onChange={(event) =>
              setSessionsOnly(event.target.value === "sessions")
            }
          >
            <option value="all">All events</option>
            <option value="sessions">Sessions only</option>
          </select>
        </label>
        <label className="field">
          <span>Classroom</span>
          <select
            ref={classroom}
            aria-invalid={roomUnavailable}
            aria-describedby={roomUnavailable ? "calendar-room-unavailable" : undefined}
            value={roomId}
            onChange={(event) => setRoomId(event.target.value)}
          >
            <option value="">All shared classrooms</option>
            {roomUnavailable && <option value={roomId} disabled>Classroom unavailable</option>}
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name} · {room.instructorName}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Time period</span>
          <select
            value={period}
            onChange={(event) => setPeriod(event.target.value as typeof period)}
          >
            <option value="upcoming">Now and upcoming</option>
            <option value="past">Past</option>
            <option value="all">All dates</option>
          </select>
        </label>
        <label className="field">
          <span>From date</span>
          <DateInput
            key={"from-"+dateReset} value={from} onInvalidChange={setInvalidFrom}
            onChange={setFrom}
          />
        </label>
        <label className="field">
          <span>To date</span>
          <DateInput
            key={"to-"+dateReset} value={to} onInvalidChange={setInvalidTo}
            onChange={setTo}
          />
        </label>
        <button type="button" className="btn ghost small" onClick={resetFilters}
          disabled={!invalidFrom && !invalidTo && !sessionsOnly && !roomId && period === "upcoming" && !from && !to}>
          Reset filters
        </button>
      </div>
      {roomId&&!roomUnavailable&&<p role="status" style={{overflowWrap:"anywhere"}}>Selected classroom · {rooms.find(room=>room.id===roomId)?.name}</p>}
      {roomUnavailable && (
        <p role="alert" className="dash-warning" id="calendar-room-unavailable">
          The selected classroom is no longer shared. Choose another classroom or reset the filters.
        </p>
      )}
      {invalidRange && !invalidFrom && !invalidTo && (
        <p role="alert" className="dash-warning">
          Choose an end date on or after the start date.
        </p>
      )}
      {!invalidRange && !roomUnavailable && entries.length > 0 && (
        <p role="status">{entries.length} shared {entries.length === 1 ? "event" : "events"}</p>
      )}
      <div className="family-agenda" aria-live="polite">
        {entries.map((event) => (
          <article
            className="center-calendar-row"
            key={event.roomId + ":" + event.id}
          >
            <time dateTime={event.startsAt}>
              {display(event.startsAt)}
              {event.endsAt && <small>Until {display(event.endsAt)}</small>}
            </time>
            <div>
              <strong>{event.title}</strong>
              <small>
                {event.roomName} · {event.instructorName}{event.venue && " · " + event.venue}
              </small>
            </div>
            <span className="tag">{event.kind}</span>
          </article>
        ))}
      </div>
      {!entries.length && !invalidRange && !roomUnavailable && (
        <p className="role-operation-status" role="status">
          {rooms.length ? "No shared events match these filters." : "No shared classrooms yet."}
        </p>
      )}
      <p className="muted">
        Edit schedules in Center Classrooms for classes with scheduling access.
        Export again after changes to update your downloaded calendar.
      </p>
    </section>
  );
}
