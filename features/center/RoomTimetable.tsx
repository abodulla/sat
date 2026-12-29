"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus, DoorOpen } from "lucide-react";
import {
  sameSite,
  vacant,
  type SiteCalendar,
} from "@/lib/domain/room-reservations";
import type { CenterScheduleEntry } from "@/lib/domain/consent-summaries";
import styles from "./CenterOverview.module.css";

const hour = 3_600_000;
const time = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
const date = (ms: number) =>
  new Date(ms).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

export function RoomTimetable({
  calendar,
  branch,
  sessions,
  start,
  inspect,
}: {
  calendar: SiteCalendar;
  branch: string;
  sessions: CenterScheduleEntry[];
  start: number;
  inspect: (roomId: string | undefined, at: number) => void;
}) {
  const [offset, setOffset] = useState(0);
  const location = calendar.branches?.find((b) => b.id === branch)?.location;
  const rooms = calendar.rooms.filter(
    (r) => !branch || (location && sameSite(location, r.location)),
  );
  const first = start + offset * hour;
  const rows = Array.from({ length: 4 }, (_, i) => first + i * hour);
  const end = first + rows.length * hour;
  // A reservation does not grant access to the linked classroom. Resolve
  // names only in the current branch's independently authorized report.
  const entries = new Map(
    sessions.map((event) => [event.roomId + "/" + event.id, event]),
  );
  const byRoom = new Map(
    rooms.map((room) => [room.id, [] as SiteCalendar["bookings"]]),
  );
  for (const booking of calendar.bookings) {
    if (booking.start < end && booking.end > first)
      byRoom.get(booking.roomId)?.push(booking);
  }
  const available = rooms.filter((room) =>
    vacant(calendar, room.id, first, first + hour),
  ).length;
  return (
    <>
      <div
        className={styles.scroll}
        tabIndex={0}
        role="region"
        aria-label="Room availability by hour"
      >
        <table
          className={styles.schedule}
          style={{ minWidth: 6 + rooms.length * 9 + "rem" }}
        >
          <caption className="studio-sr">
            One-hour slots. Recheck availability in Calendar before reserving a
            room.
          </caption>
          <thead>
            <tr>
              <th scope="col">{date(first)}</th>
              {rooms.map((room) => (
                <th key={room.id} scope="col">
                  {room.name}
                  {!branch && <small>{room.location}</small>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((at) => (
              <tr key={at}>
                <th scope="row">
                  <time dateTime={new Date(at).toISOString()}>{time(at)}</time>
                  {date(at) !== date(first) && <small>{date(at)}</small>}
                </th>
                {rooms.map((room, i) => {
                  const booked = byRoom
                    .get(room.id)
                    ?.filter((b) => b.start < at + hour && b.end > at);
                  return (
                    <td key={room.id}>
                      {booked?.length ? (
                        booked.map((b) => {
                          const session =
                            b.link &&
                            entries.get(b.link.classId + "/" + b.link.eventId);
                          return (
                            <div
                              className={styles.booking}
                              key={b.id}
                              data-tone={i % 3}
                              data-continuation={b.start < at || undefined}
                            >
                              {session?.roomName ?? "Reserved"}
                              <small>
                                {b.start < at
                                  ? `Continues until ${time(b.end)}`
                                  : `${time(b.start)} – ${time(b.end)}`}
                              </small>
                            </div>
                          );
                        })
                      ) : (
                        <button
                          className={styles.available}
                          type="button"
                          aria-label={
                            "Available · Check " +
                            room.name +
                            " at " +
                            room.location +
                            " on " +
                            date(at) +
                            " at " +
                            time(at)
                          }
                          onClick={() => inspect(room.id, at)}
                        >
                          <Plus size={14} aria-hidden="true" />
                          Available
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={styles.heading}>
        <span>
          {available} of {rooms.length} free · {time(first)} –{" "}
          {time(first + hour)} local time
        </span>
        <button
          type="button"
          className={styles.link}
          onClick={() => inspect(undefined, first)}
        >
          <DoorOpen size={16} /> Check rooms
        </button>
        <div className={styles.page}>
          <button
            type="button"
            aria-label="Previous four hours"
            disabled={!offset}
            onClick={() => setOffset((n) => n - rows.length)}
          >
            <ChevronLeft size={17} />
          </button>
          <button type="button" onClick={() => setOffset(0)} disabled={!offset}>
            Now
          </button>
          <button
            type="button"
            aria-label="Next four hours"
            disabled={offset >= 24}
            onClick={() => setOffset((n) => n + rows.length)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
    </>
  );
}
