"use client";
import { useContext, useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  DoorOpen,
  RefreshCcw,
  Users,
  MapPin,
} from "lucide-react";
import { StudioError, StudioLoading } from "@/components/atoms/StudioStatus";
import { Overview, OverviewAI } from "@/features/dashboard/components/Overview";
import { RoleStart } from "@/features/dashboard/components/RoleStart";
import type { ConsentLink } from "@/features/connections/types";
import { useScopedResource } from "@/features/connections/useScopedResource";
import type { Page } from "@/features/studio/model";
import { centerOverview, upcomingSlot } from "@/lib/domain/center-overview";
import type { SiteCalendar } from "@/lib/domain/room-reservations";
import { useBranchPreferences } from "./BranchPreferences";
import { CenterAlerts } from "./CenterAlerts";
import { RoomTimetable } from "./RoomTimetable";
import { inspectRooms } from "./room-intent";
import styles from "./CenterOverview.module.css";

type Props = {
  accountId: string;
  name: string;
  navigate: (page: Page) => void;
  links: ConsentLink[];
  pending: number;
  loading: boolean;
  error: string;
  loadFailed: boolean;
  refresh: () => void;
};
const time = (at: number | string) =>
  new Date(at).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
const date = (at: number) =>
  new Date(at).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

export function CenterOverview({
  accountId,
  name,
  navigate,
  links,
  pending,
  loading,
  error,
  loadFailed,
  refresh,
}: Props) {
  const ai = useContext(OverviewAI);
  const prefs = useBranchPreferences(accountId);
  const rooms = useScopedResource<SiteCalendar>(accountId, "/api/center/rooms");
  const key = "sat:center:overview:branch:" + accountId;
  const [branch, select] = useState(() => {
    try {
      return sessionStorage.getItem(key) ?? "";
    } catch {
      return "";
    }
  });
  function choose(id: string) {
    select(id);
    try {
      sessionStorage.setItem(key, id);
    } catch {
      /* Session storage is optional. */
    }
  }
  const [clock, setClock] = useState(Date.now);
  const [invalidatedAt, invalidate] = useState(-1);
  const [version, reset] = useState(0);
  useEffect(() => {
    const tick = window.setInterval(() => setClock(Date.now()), 5000);
    return () => window.clearInterval(tick);
  }, []);
  function reload() {
    invalidate(performance.now());
    reset((n) => n + 1);
    refresh();
    void prefs.update();
    void rooms.update();
  }
  const now = Math.max(clock, Date.now());
  const branches = prefs.value?.branches ?? [];
  const current = branches.find((item) => item.id === branch);
  const valid = !branch || !!current;
  const ready = !loading && !loadFailed;
  const authorized = ready ? links : [];
  const total = centerOverview(authorized, "", now);
  const filtered = branch
    ? centerOverview(valid ? authorized : [], branch, now)
    : total;
  const { seats, classrooms, today, instructors } = filtered;
  const shared = new Set(classrooms);
  // Read the time and rooms from one response. A background refresh with
  // unchanged availability must not reset the assistant or erase an edit.
  const fresh =
    rooms.requestedAt !== undefined &&
    rooms.requestedAt >= invalidatedAt &&
    performance.now() - rooms.requestedAt < 30_000;
  const slot =
    valid && ready ? upcomingSlot(rooms.value, branch, now, fresh) : null;
  const horizon = current?.horizon;
  const events = classrooms
    .flatMap((room) => room.events)
    .filter((e) => {
      const start = Date.parse(e.startsAt);
      return horizon && start >= now && start < now + horizon * 86_400_000;
    });
  const openCalendar = () => navigate("center-calendar");
  const inspect = (room?: string, at = slot?.start) => {
    if (
      room &&
      (rooms.requestedAt === undefined ||
        performance.now() - rooms.requestedAt >= 30_000)
    ) {
      reload();
      return;
    }
    inspectRooms(accountId, branch, at, room);
    openCalendar();
  };
  const checkRooms = () => inspect();
  const staff = {
    label: "Check staff",
    onClick: () => navigate("center-instructors"),
  };
  const review = {
    label: "Review enrollment",
    onClick: () => navigate("center-classrooms"),
  };
  const calendar = { label: "Check rooms", onClick: checkRooms };
  const scopeName = current?.name || "All shared branches";
  const interval = slot
    ? date(slot.start) + " · " + time(slot.start) + " – " + time(slot.end)
    : "";
  const slotHint = slot?.free
    ? `${scopeName} · ${slot.free} unbooked ${slot.free === 1 ? "room" : "rooms"} for ${interval}. Check instructor availability and confirm the room in Calendar.`
    : "Check current bookings in Calendar before proposing a time to an instructor.";
  const waitHint =
    seats?.waitlist == null
      ? "A waiting list requires classroom enrollment access. Review approved duties in Center Classrooms."
      : `${seats.waitlist} waiting · ${seats.vacancies ?? "Unknown"} vacant ${seats.vacancies === 1 ? "seat" : "seats"} in classes with enrollment access. Review requests in each class separately.`;
  const insight =
    !ready || !valid
      ? "Refresh your center records to check the current schedule."
      : !links.length
        ? "Connect with an instructor to propose a classroom. Reporting requires a separate approval."
        : seats?.waitlist
          ? waitHint
          : slotHint;
  return (
    <Overview
      assistant={{
        draft:
          !branch && ready && slot?.count ? { accountId, kind: "rooms" } : null,
        scope: JSON.stringify([
          accountId,
          branch,
          valid,
          ready,
          classrooms.map((room) => [room.id, room.capacity, room.expiresAt]),
          seats,
          slot,
        ]),
        insight,
        action:
          !ready || !valid
            ? { label: "Refresh records", onClick: reload }
            : !links.length
              ? staff
              : seats?.waitlist
                ? review
                : slot?.free
                  ? staff
                  : calendar,
        prompts: [
          {
            label: "Check staff for a slot",
            answer: slot?.free
              ? "Check the instructor list, then confirm availability directly. A free room does not confirm staff coverage. " +
                interval
              : slotHint,
            action: slot?.free ? staff : calendar,
          },
          { label: "Review the waitlist", answer: waitHint, action: review },
          {
            label: "What is shared?",
            answer:
              "Only classroom reports approved by instructors appear here. Scheduling, enrollment and attendance each require permission.",
            action: review,
          },
        ],
      }}
    >
      <div className={`dash-page center-workspace ov-stack ${styles.center}`}>
        <div className={`ov-title ${styles.title}`}>
          <h2>Learning center overview</h2>
          {(branches.length > 0 || branch) && (
            <label className={styles.filter}>
              <span className="studio-sr">Filter by branch</span>
              <select
                aria-label="Filter by branch"
                value={branch}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">All branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
                {!valid && <option value={branch}>No longer available</option>}
              </select>
            </label>
          )}
        </div>
        <header className={`ov-banner ${styles.hero}`}>
          <div className={`ov-art ${styles.cairo}`} aria-hidden="true" />
          <div className={`ov-copy ${styles.copy}`}>
            <span className="ov-kicker">
              {name || "Learning center"}
              {ai && branch && ready && " · All branches"}
            </span>
            {ready && (
              <div className={`role-operation-metrics ${styles.totals}`}>
                <strong>
                  {total.today.length}{" "}
                  {total.today.length === 1 ? "class" : "classes"} today
                </strong>
                <p>
                  {prefs.value ? branches.length : "—"}{" "}
                  {branches.length === 1 ? "branch" : "branches"} ·{" "}
                  {total.enrolled} student{" "}
                  {total.enrolled === 1 ? "enrollment" : "enrollments"}
                </p>
                <span className="studio-sr">
                  Center-wide · One enrollment per student per shared class.
                </span>
              </div>
            )}
            <div className="ov-actions">
              <button
                type="button"
                className="btn primary"
                onClick={openCalendar}
              >
                Open schedule <ArrowRight size={17} />
              </button>
              <button
                type="button"
                className={styles.refresh}
                disabled={loading}
                onClick={reload}
                aria-label="Refresh"
                title="Refresh"
              >
                <RefreshCcw size={16} />
              </button>
            </div>
          </div>
        </header>
        {loading && <StudioLoading>Loading your center records…</StudioLoading>}
        {error && (
          <StudioError
            title={
              "Learning center records" +
              (loadFailed ? " unavailable" : " couldn’t update")
            }
            message={error}
            onRetry={reload}
            busy={loading}
          />
        )}
        {ready && (
          <>
            {!links.length && (
              <RoleStart
                role="center"
                accountId={accountId}
                navigate={navigate}
                pending={pending > 0}
              />
            )}
            <section className={styles.branches} aria-label="Branches">
              {prefs.error ? (
                <StudioError
                  title="Branches unavailable"
                  message={prefs.error}
                  onRetry={() => void prefs.update()}
                />
              ) : !prefs.value ? (
                <StudioLoading>Loading branches…</StudioLoading>
              ) : !branches.length ? (
                <div className={`ov-card ${styles.empty}`}>
                  <div className={styles.campus} aria-hidden="true" />
                  <div>
                    <h4>No branches yet</h4>
                    <p>
                      Add a branch in Calendar to group rooms and track shared
                      classes by location.
                    </p>
                    <button
                      className="btn ghost"
                      type="button"
                      onClick={checkRooms}
                    >
                      Rooms and reservations <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              ) : (
                <div className={styles.cards}>
                  {branches.map((b, index) => {
                    const summary = centerOverview(authorized, b.id, now);
                    const capacity = summary.seats;
                    return (
                      <button
                        key={b.id}
                        className={`ov-card ${styles.branch}`}
                        type="button"
                        data-tone={index % 3}
                        aria-pressed={b.id === branch}
                        onClick={() => choose(b.id === branch ? "" : b.id)}
                      >
                        <span
                          className={styles.campus}
                          data-scene={index % 3}
                          aria-hidden="true"
                        />
                        <strong>
                          {b.name}
                          {b.id === branch ? (
                            <Check size={19} />
                          ) : (
                            <ArrowRight size={19} />
                          )}
                        </strong>
                        {capacity && capacity.capacity > 0 ? (
                          <>
                            <span className={styles.meter}>
                              <span>
                                {capacity.used} / {capacity.capacity} seats
                              </span>
                              <meter
                                min={0}
                                max={capacity.capacity}
                                value={capacity.used}
                                aria-label={b.name + " seats filled"}
                              />
                              <b>
                                {Math.round(
                                  (100 * capacity.used) / capacity.capacity,
                                )}
                                %
                              </b>
                            </span>
                            {capacity.count < summary.classrooms.length && (
                              <small>
                                {capacity.count} of {summary.classrooms.length}{" "}
                                classes share capacity
                              </small>
                            )}
                          </>
                        ) : (
                          <span>
                            {capacity
                              ? "Capacity unavailable"
                              : summary.classrooms.length
                                ? "Enrollment access required"
                                : "No shared classes"}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
              {!valid && prefs.value && (
                <p role="status">
                  This branch is no longer available. Select another branch.
                </p>
              )}
            </section>
            <section className={`ov-card ${styles.timetable}`}>
              <div className={styles.heading}>
                <div>
                  <h3>Room schedule</h3>
                  {valid && (
                    <p>
                      {classrooms.length} shared{" "}
                      {classrooms.length === 1 ? "class" : "classes"} ·{" "}
                      {slot?.count ?? "—"}{" "}
                      {slot?.count === 1 ? "room" : "rooms"} · {instructors}{" "}
                      teaching staff
                    </p>
                  )}
                </div>
                {current && (
                  <span className={styles.location}>
                    <MapPin size={16} aria-hidden />
                    {current.name}
                  </span>
                )}
              </div>
              {valid && (
                <>
                  {rooms.error ? (
                    <StudioError
                      title="Room availability unavailable"
                      message={rooms.error}
                      onRetry={() => void rooms.update()}
                    />
                  ) : slot && rooms.value ? (
                    slot.count ? (
                      <RoomTimetable
                        key={branch}
                        calendar={rooms.value}
                        branch={branch}
                        sessions={filtered.sessions}
                        start={slot.start}
                        inspect={inspect}
                      />
                    ) : (
                      <p>Add a room to start checking availability.</p>
                    )
                  ) : (
                    <p role="status">
                      Room availability is unconfirmed.{" "}
                      <button
                        className="btn ghost"
                        type="button"
                        onClick={reload}
                      >
                        Refresh availability
                      </button>
                    </p>
                  )}
                  {!slot?.count && (
                    <button
                      type="button"
                      className={styles.link}
                      onClick={checkRooms}
                    >
                      <DoorOpen size={16} /> Check rooms
                    </button>
                  )}
                </>
              )}
            </section>
            {valid && (
              <>
                <section className={`ov-card ${styles.waitlist}`}>
                  <div>
                    <h3>
                      <Users aria-hidden size={20} />
                      Waitlist
                      {seats?.waitlist != null && " · " + seats.waitlist}
                    </h3>
                    <p>
                      {seats
                        ? (seats.vacancies ?? "—") +
                          " vacant " +
                          (seats.vacancies === 1 ? "seat" : "seats") +
                          " · " +
                          seats.count +
                          " of " +
                          classrooms.length +
                          " classes with enrollment access"
                        : "Seat details require shared classes with enrollment access."}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={styles.link}
                    onClick={review.onClick}
                  >
                    {seats?.waitlist ? "Review waitlist" : "Open classrooms"}{" "}
                    <ArrowRight size={16} />
                  </button>
                </section>
                {horizon && (
                  <p>
                    {events.length} events starting in the next {horizon} days
                  </p>
                )}
                <details className={`ov-card ${styles.agenda}`}>
                  <summary>Today’s classes · {today.length}</summary>
                  <div className={styles.timetable}>
                    <div className={styles.heading}>
                      <h3>{date(now)}</h3>
                      <button
                        type="button"
                        className={styles.link}
                        onClick={openCalendar}
                      >
                        Full calendar <ArrowRight size={15} />
                      </button>
                    </div>
                    {today.length ? (
                      <ol>
                        {today.map((e) => (
                          <li key={e.roomId + ":" + e.id}>
                            <time dateTime={e.startsAt}>
                              {time(e.startsAt)}
                            </time>
                            <div>
                              <strong>
                                {e.roomName}
                                {e.title !== e.roomName && " · " + e.title}
                              </strong>
                              <p>
                                {e.instructorName}
                                {e.venue && " · " + e.venue}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p>No shared lessons or exams scheduled for today.</p>
                    )}
                  </div>
                </details>
                <CenterAlerts
                  key={version}
                  accountId={accountId}
                  links={authorized
                    .filter((link) => link.status === "approved")
                    .map((link) => ({
                      ...link,
                      classrooms: link.classrooms?.filter((room) =>
                        shared.has(room),
                      ),
                    }))}
                  overview
                  branch={branch}
                />
              </>
            )}
            <div className="ov-actions">
              {links.length > 0 && (
                <button
                  className="btn ghost"
                  type="button"
                  onClick={staff.onClick}
                >
                  <Users size={16} /> Manage your teaching team
                </button>
              )}
              <button
                className="btn ghost"
                type="button"
                onClick={() => navigate("center-performance")}
              >
                Open performance <ArrowRight size={16} />
              </button>
              {pending > 0 && (
                <p>
                  {pending} pending instructor{" "}
                  {pending === 1 ? "invitation" : "invitations"}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </Overview>
  );
}
