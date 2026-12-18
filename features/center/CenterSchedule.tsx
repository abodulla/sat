"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useState } from "react";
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
  const { t: ui } = useInterfaceLanguage();
  const [sessionsOnly, setSessionsOnly] = useState(false);
  const [period, setPeriod] = useState<"upcoming" | "past" | "all">("upcoming");
  const [roomId, setRoomId] = useState("");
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
  const invalidRange = Boolean(from && to && from > to);
  const entries = invalidRange ? [] : centerScheduleEntries(rooms, filter);
  async function exportCalendar() {
    if (exporting || invalidRange) return;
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
    new Date(value).toLocaleString(undefined, {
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
            {sessionsOnly ? ui("Teaching sessions") : ui("Shared classroom calendar")}
          </h3>
          <p>
            {sessionsOnly
              ? ui("Scheduled lessons and exams in connected classrooms.")
              : ui("Scheduled events in connected classrooms, including lessons, exams and deadlines.")}{" "}
            {ui("Times use your device's time zone.")}
          </p>
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={exporting || !entries.length || invalidRange}
          onClick={() => void exportCalendar()}
        >
          <Download size={16} />{" "}
          {exporting ? ui("Preparing calendar…") : ui("Export calendar")}
        </button>
      </div>
      <div className="role-operation-section-head">
        <label className="field">
          <span>{ui("Event type")}</span>
          <select
            value={sessionsOnly ? "sessions" : "all"}
            onChange={(event) =>
              setSessionsOnly(event.target.value === "sessions")
            }
          >
            <option value="all">{ui("All events")}</option>
            <option value="sessions">{ui("Sessions only")}</option>
          </select>
        </label>
        <label className="field">
          <span>{ui("Classroom")}</span>
          <select
            value={roomId}
            onChange={(event) => setRoomId(event.target.value)}
          >
            <option value="">{ui("All shared classrooms")}</option>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name} · {room.instructorName}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{ui("Time period")}</span>
          <select
            value={period}
            onChange={(event) => setPeriod(event.target.value as typeof period)}
          >
            <option value="upcoming">{ui("Upcoming and in progress")}</option>
            <option value="past">{ui("Past")}</option>
            <option value="all">{ui("All dates")}</option>
          </select>
        </label>
        <label className="field">
          <span>{ui("From date")}</span>
          <input
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label className="field">
          <span>{ui("To date")}</span>
          <input
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
      </div>
      {invalidRange && (
        <p role="alert" className="dash-warning">
          {ui("Choose an end date on or after the start date.")}
        </p>
      )}
      <div className="family-agenda">
        {entries.map((event) => (
          <article
            className="center-calendar-row"
            key={event.roomId + ":" + event.id}
          >
            <time dateTime={event.startsAt}>
              {display(event.startsAt)}
              {event.endsAt && <small>{ui("Until")} {display(event.endsAt)}</small>}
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
      {!entries.length && !invalidRange && (
        <p className="role-operation-status">
          {ui("No shared events match these filters.")}
        </p>
      )}
      <p className="muted">
        {ui("Manage approved institutional schedules from Classrooms. A downloaded calendar is a snapshot; export again after schedule changes.")}
      </p>
    </section>
  );
}
