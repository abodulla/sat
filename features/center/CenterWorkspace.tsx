"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { RoomCalendar } from "./RoomCalendar";

import { StudioError, StudioLoading } from "@/components/atoms/StudioStatus";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  ChartColumnIncreasing,
  GraduationCap,
  RefreshCcw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useConsentLinks } from "@/features/connections/useConsentLinks";
import type { ConsentLink } from "@/features/connections/types";
import type { Page } from "@/features/studio/model";
import { CenterReports } from "./CenterReports";
import { CenterSchedule } from "./CenterSchedule";
import { CenterManagedClassrooms } from "./CenterManagedClassrooms";

type CenterScreen =
  | "overview"
  | "instructors"
  | "students"
  | "classrooms"
  | "performance"
  | "calendar"
  | "reports"
  | "notifications";
const LABELS: Record<CenterScreen, string> = {
  overview: "Learning center overview",
  instructors: "Instructors",
  students: "Enrollment and access",
  classrooms: "Center Classrooms",
  performance: "Center Performance",
  calendar: "Center Calendar",
  reports: "Center Reports",
  notifications: "Notifications",
};
function day(value: string) {
  const milliseconds = Date.parse(value);
  return Number.isFinite(milliseconds)
    ? new Date(milliseconds).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "No scheduled date";
}
/** Summary sharing and explicitly approved institutional management have separate scopes. */
export function CenterWorkspace({
  accountId,
  screen,
  name,
  navigate,
  onToast,
}: {
  accountId: string | null;
  screen: CenterScreen;
  name: string;
  navigate: (page: Page) => void;
  onToast: (message: string, error?: boolean) => void;
}) {
  const { t: ui } = useInterfaceLanguage();
  const { links, loading, loadFailed, error, busy, refresh, mutate } = useConsentLinks(
    "center",
    onToast,
    accountId ?? undefined,
  );
  const [email, setEmail] = useState("");
  const [filter, setFilter] = useState("");
  const linked = links.filter(
    (item) => item.status === "approved" && item.classrooms,
  );
  const classrooms = linked.flatMap((link) => link.classrooms ?? []);
  const visible = classrooms.filter((item) =>
    (item.name + " " + item.instructorName)
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  const students = classrooms.reduce((n, item) => n + item.students, 0);
  const assignments = classrooms.reduce((n, item) => n + item.assignments, 0);
  const submissions = classrooms.reduce((n, item) => n + item.submissions, 0);
  const attendance = classrooms.reduce(
    (total, room) => ({
      recorded: total.recorded + room.attendance.recorded,
      present: total.present + room.attendance.present,
      late: total.late + room.attendance.late,
      absent: total.absent + room.attendance.absent,
      excused: total.excused + room.attendance.excused,
    }),
    { recorded: 0, present: 0, late: 0, absent: 0, excused: 0 },
  );
  async function invite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (await mutate("request", { email })) setEmail("");
  }
  function remove(link: ConsentLink) {
    if (
      !link.id ||
      !window.confirm(
        "End this instructor connection? Classroom summary access and center management will stop. Existing teaching records and student enrollments will be preserved.",
      )
    )
      return;
    void mutate("withdraw", { targetId: link.id });
  }
  return (
    <div className="role-operation-page center-workspace">
      <header className="role-operation-header">
        <div>
          <h2>{ui(LABELS[screen])}</h2>
          <p>
            {ui(
              (
                {
                  overview:
                    `${name || ui("Your center")} · ${ui("Instructors approve connections before you can see class summaries.")}`,
                  instructors:
                    "Invite instructors and manage permission to view their classroom summaries.",
                  students:
                    "Compare enrollment totals across shared classrooms.",
                  classrooms:
                    "Propose a class or manage enrollment, schedules and attendance in approved center classes.",
                  performance:
                    "See observed teaching activity without exposing student identities or private grades.",
                  calendar:
                    "Review scheduled teaching dates and events from classrooms shared with your center.",
                  reports:
                    "Review and export classroom activity and attendance totals shared with your center.",
                  notifications:
                    "Track instructor invitations and changes to access.",
                } satisfies Record<CenterScreen, string>
              )[screen]
            )}
          </p>
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={loading || busy}
          onClick={refresh}
        >
          <RefreshCcw size={16} /> {ui("Refresh")}
        </button>
      </header>
      {error && (
        <StudioError title={"Learning center records" + (loadFailed ? " unavailable" : " couldn’t update")}
          message={error} onRetry={loadFailed ? refresh : undefined} busy={busy || loading} />
      )}
      {loading && <StudioLoading>{ui("Loading your center records…")}</StudioLoading>}
      {!loading && !loadFailed && (
        <>
          {["overview", "students", "performance"].includes(screen) && <div className="role-operation-metrics">
            <div className="card">
              <span>
                <Users size={15} /> {ui("Approved instructors")}
              </span>
              <strong>{linked.length}</strong>
            </div>
            <div className="card">
              <span>
                <BookOpen size={15} /> {ui("Shared classrooms")}
              </span>
              <strong>{classrooms.length}</strong>
            </div>
            <div className="card">
              <span>
                <GraduationCap size={15} /> {ui("Enrollment seats")}
              </span>
              <strong>{students}</strong>
            </div>
          </div>}
          {screen === "overview" && (
            <>
              <div className="center-highlight-grid">
                <button
                  className="card center-action"
                  type="button"
                  onClick={() => navigate("center-instructors")}
                >
                  <Users size={21} />
                  <strong>{ui("Manage your teaching team")}</strong>
                  <p>{ui("Invite instructors and track their responses.")}</p>
                  <span>
                    {ui("Open instructors")} <ArrowRight size={15} />
                  </span>
                </button>
                <button
                  className="card center-action"
                  type="button"
                  onClick={() => navigate("center-classrooms")}
                >
                  <BookOpen size={21} />
                  <strong>{ui("View approved classrooms")}</strong>
                  <p>
                    {ui("Review classroom names, enrollment totals, assignments, and submissions shared by approved instructors.")}
                  </p>
                  <span>
                    {ui("Open classrooms")} <ArrowRight size={15} />
                  </span>
                </button>
                <button
                  className="card center-action"
                  type="button"
                  onClick={() => navigate("center-performance")}
                >
                  <ChartColumnIncreasing size={21} />
                  <strong>{ui("Teaching activity")}</strong>
                  <p>
                    {ui("See combined activity counts without identifying learners.")}
                  </p>
                  <span>
                    {ui("Open performance")} <ArrowRight size={15} />
                  </span>
                </button>
                <button
                  className="card center-action"
                  type="button"
                  onClick={() => navigate("center-calendar")}
                >
                  <CalendarDays size={21} />
                  <strong>{ui("Center calendar")}</strong>
                  <p>
                    {ui("See scheduled events from classrooms shared by approved instructors.")}
                  </p>
                  <span>
                    {ui("Open calendar")} <ArrowRight size={15} />
                  </span>
                </button>
              </div>
            </>
          )}
          {screen === "instructors" && (
            <>
              <section className="card family-link-form">
                <div>
                  <h3>{ui("Invite an instructor")}</h3>
                  <p>
                    {ui("An existing SAT Studio instructor receives an in-app request, with an email notification attempted when available. They must approve before any class information is shown.")}
                  </p>
                </div>
                <form onSubmit={invite}>
                  <label className="field" htmlFor="center-teacher-email">
                    <span>{ui("Instructor's SAT Studio email")}</span>
                    <input
                      id="center-teacher-email"
                      type="email"
                      required
                      maxLength={180}
                      placeholder="instructor@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                  <button className="btn primary" type="submit" disabled={busy}>
                    {ui("Send invitation")} <ArrowRight size={15} />
                  </button>
                </form>
              </section>
              <div className="role-operation-section-head">
                <div>
                  <h3>{ui("Instructor invitations")}</h3>
                  <p>
                    {linked.length} {ui("accepted ·")}{" "}
                    {links.filter((item) => item.status === "pending").length}{" "}
                    {ui("pending.")}
                  </p>
                </div>
              </div>
              {!links.length && (
                <p className="card role-operation-status">
                  {ui("No center invitations sent yet.")}
                </p>
              )}
              <div className="role-operation-cards">
                {links.map((item, i) => (
                  <article
                    key={item.id || item.email + i}
                    className="card consent-link-card"
                  >
                    <div className="consent-link-primary">
                      <span className="role-operation-avatar">
                        {(item.name ?? item.email).slice(0, 2).toUpperCase()}
                      </span>
                      <div>
                        <strong>{item.name ?? item.email}</strong>
                        <small>{item.email}</small>
                        <small>{ui("Requested")} {day(item.requestedAt)}</small>
                      </div>
                      <span className={"consent-status " + item.status}>
                        {item.status === "unavailable"
                          ? ui("Not connected")
                          : item.status}
                      </span>
                    </div>
                    {item.id && item.status === "pending" && (
                      <div className="consent-link-actions">
                        <button
                          type="button"
                          className="btn secondary small"
                          disabled={
                            busy ||
                            loading ||
                            Boolean(
                              item.resendAvailableAt &&
                              Date.parse(item.resendAvailableAt) > Date.now(),
                            )
                          }
                          onClick={() =>
                            void mutate("resend", { targetId: item.id })
                          }
                        >
                          {ui("Resend invitation")}
                        </button>
                        {item.resendAvailableAt &&
                          Date.parse(item.resendAvailableAt) > Date.now() && (
                            <small className="muted">
                              {ui("Available after")}{" "}
                              {new Date(
                                item.resendAvailableAt,
                              ).toLocaleTimeString()}
                            </small>
                          )}
                      </div>
                    )}
                    {item.id &&
                      ["declined", "revoked", "withdrawn"].includes(
                        item.status,
                      ) && (
                        <button
                          type="button"
                          className="btn ghost small"
                          disabled={busy}
                          onClick={() =>
                            void mutate("forget-inactive", {
                              targetId: item.id,
                            })
                          }
                        >
                          {ui("Remove from list")}
                        </button>
                      )}
                    {item.status === "approved" && (
                      <p className="muted">
                        {(item.classrooms ?? []).length} {ui("shared classrooms ·")}
                        {" " +
                          (item.classrooms ?? []).reduce(
                            (n, r) => n + r.students,
                            0,
                          ) +
                          " enrolled seats"}
                      </p>
                    )}
                    {item.id &&
                      (item.status === "approved" ||
                        item.status === "pending") && (
                        <button
                          type="button"
                          className="btn secondary small"
                          disabled={busy}
                          onClick={() => remove(item)}
                        >
                          {item.status === "pending"
                            ? ui("Withdraw invitation")
                            : ui("Remove connection")}
                        </button>
                      )}
                    {!item.id && item.status === "unavailable" && (
                      <div className="consent-link-actions">
                        <button
                          type="button"
                          className="btn secondary small"
                          disabled={busy}
                          onClick={() =>
                            void mutate("request", { email: item.email })
                          }
                        >
                          {ui("Retry invitation")}
                        </button>
                        <button
                          type="button"
                          className="btn ghost small"
                          disabled={busy}
                          onClick={() =>
                            void mutate("forget-unavailable", {
                              email: item.email,
                            })
                          }
                        >
                          {ui("Remove")}
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </>
          )}
          {screen === "classrooms" && (
            <>
              {accountId&&<CenterManagedClassrooms accountId={accountId} instructors={linked} onToast={onToast} />}
              <div className="role-operation-section-head">
                <div>
                  <h3>{ui("Shared SAT classrooms")}</h3>
                  <p>
                    {ui("These shared summaries exclude student rosters, individual grades and question contents. Managed classroom enrollment is available above after separate instructor approval.")}
                  </p>
                </div>
                <input
                  className="center-class-search"
                  aria-label={ui("Search center classrooms")}
                  placeholder={ui("Search classroom or instructor")}
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                />
              </div>
              <div className="center-class-grid">
                {visible.map((room) => (
                  <article className="card center-class-card" key={room.id}>
                    <span className="role-operation-eyebrow">
                      {ui("SAT CLASSROOM")}
                    </span>
                    <h3>{room.name}</h3>
                    <p>{ui("Instructor:")} {room.instructorName}</p>
                    <dl>
                      <div>
                        <dt>{ui("Enrolled students")}</dt>
                        <dd>{room.students}</dd>
                      </div>
                      <div>
                        <dt>{ui("Published assignments")}</dt>
                        <dd>{room.assignments}</dd>
                      </div>
                      <div>
                        <dt>{ui("Submissions")}</dt>
                        <dd>{room.submissions}</dd>
                      </div>
                      <div>
                        <dt>{ui("Attendance marks")}</dt>
                        <dd>{room.attendance.recorded}</dd>
                      </div>
                    </dl>
                    <p className="muted">
                      {ui("Manage course content from the owning instructor's private workspace.")}
                    </p>
                  </article>
                ))}
                {!visible.length && (
                  <p className="card role-operation-status">
                    {filter
                      ? ui("No shared classrooms match this search.")
                      : ui("No classrooms have been shared by your approved instructors yet.")}
                  </p>
                )}
              </div>
            </>
          )}
          {screen === "performance" && (
            <>
              <div className="family-stat-grid">
                <div className="card">
                  <small>{ui("Published assignments")}</small>
                  <strong>{assignments}</strong>
                  <span>{ui("Shared classes only")}</span>
                </div>
                <div className="card">
                  <small>{ui("Recorded submissions")}</small>
                  <strong>{submissions}</strong>
                  <span>{ui("Count, not student scores")}</span>
                </div>
                <div className="card">
                  <small>{ui("Classroom count")}</small>
                  <strong>{classrooms.length}</strong>
                  <span>{ui("Approved instructors only")}</span>
                </div>
                <div className="card">
                  <small>{ui("Enrollment seats")}</small>
                  <strong>{students}</strong>
                  <span>{ui("Across the linked classes")}</span>
                </div>
              </div>
              <section className="card role-operation-security">
                <h3>{ui("Activity by instructor")}</h3>
                <p className="muted">
                  {ui("Activity totals reflect recorded submissions, not official SAT performance.")}
                </p>
                {linked.map((item) => {
                  const items = item.classrooms ?? [];
                  return (
                    <div className="center-performance-row" key={item.id}>
                      <span>
                        <Building2 size={18} />
                        <strong>{item.name ?? "Instructor"}</strong>
                      </span>
                      <p>
                        {items.length} {ui("classrooms ·")}
                        {" " + items.reduce((n, r) => n + r.assignments, 0)}{" "}
                        {ui("assignments ·")}
                        {" " + items.reduce((n, r) => n + r.submissions, 0)}{" "}
                        {ui("submissions")}
                      </p>
                    </div>
                  );
                })}
                {!linked.length && (
                  <p className="role-operation-status">
                    {ui("No approved instructors to summarize yet.")}
                  </p>
                )}
              </section>
              <section className="card family-insight">
                <h3>{ui("Recorded attendance")}</h3>
                {attendance.recorded ? (
                  <p>
                    {attendance.present} {ui("present ·")} {attendance.late} {ui("late ·")}{" "}
                    {attendance.absent} {ui("absent ·")} {attendance.excused} {ui("excused")}
                  </p>
                ) : (
                  <p>
                    {ui("No attendance marks have been recorded in the shared classrooms.")}
                  </p>
                )}
                <p className="muted">
                  {ui("These totals count recorded student/date attendance marks. Missing marks are not absences. They do not identify individual learners.")}
                </p>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => navigate("center-reports")}
                >
                  {ui("View and export report")}
                </button>
              </section>
              <p className="role-operation-footnote">
                <ShieldCheck size={15} />
                {ui("Individual student results are never included in center reports.")}
              </p>
            </>
          )}
          {screen === "calendar" && (
            <> {accountId&&<RoomCalendar key={accountId} accountId={accountId}/>}
            <CenterSchedule accountId={accountId} rooms={classrooms} onToast={onToast} />
            </>
          )}
          {screen === "students" && (
            <>
              <div className="role-operation-section-head">
                <div>
                  <h3>{ui("Classroom enrollment")}</h3>
                  <p>
                    {ui("Enrollment seats across shared classrooms. A learner in more than one class is counted once in each class. Manage enrollment requests for separately approved institutional classrooms from the Classrooms page.")}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => navigate("center-classrooms")}
                >
                  {ui("Manage institutional enrollment")}
                </button>
              </div>
              <div className="family-stat-grid">
                <div className="card">
                  <small>{ui("Total enrollment seats")}</small>
                  <strong>{students}</strong>
                  <span>{ui("Across approved classrooms")}</span>
                </div>
                <div className="card">
                  <small>{ui("Approved classrooms")}</small>
                  <strong>{classrooms.length}</strong>
                  <span>{ui("Owned by approved instructors")}</span>
                </div>
                <div className="card">
                  <small>{ui("Teaching team")}</small>
                  <strong>{linked.length}</strong>
                  <span>{ui("Approved instructors")}</span>
                </div>
              </div>
              <div className="role-operation-cards" style={{ marginTop: 16 }}>
                {classrooms.map((room) => (
                  <article
                    key={room.id}
                    className="card"
                    style={{
                      padding: "14px 18px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 10,
                    }}
                  >
                    <div>
                      <strong>{room.name}</strong>
                      <small
                        style={{ display: "block", color: "var(--v2-muted)" }}
                      >
                        {ui("Instructor:")} {room.instructorName}
                      </small>
                    </div>
                    <div
                      style={{ display: "flex", gap: 12, alignItems: "center" }}
                    >
                      <span className="tag blue">
                        {room.students} {ui("enrolled students")}
                      </span>
                      <span className="tag">{room.assignments} {ui("activities")}</span>
                    </div>
                  </article>
                ))}
                {!classrooms.length && (
                  <p className="role-operation-status">
                    {ui("No enrolled student seats in shared classrooms yet.")}
                  </p>
                )}
              </div>
            </>
          )}
          {screen === "reports" && (
            <CenterReports accountId={accountId} links={links} onToast={onToast} />
          )}
          {screen === "notifications" && (
            <>
              <section className="card family-insight">
                <h3>{ui("Instructor connection notices")}</h3>
                <p className="muted">
                  {ui("Current invitation and sharing decisions. A connection grants access to classroom summaries and can be revoked by the instructor.")}
                </p>
                <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
                  {links.map((link, i) => (
                    <div
                      key={link.id || i}
                      style={{
                        padding: "10px 14px",
                        borderRadius: 8,
                        background: "var(--v2-subtle)",
                        border: "1px solid var(--v2-border)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span>
                        {ui("Instructor invitation:")}{" "}
                        <strong>{link.name || link.email}</strong>
                      </span>
                      <span
                        className={`tag ${link.status === "approved" ? "lime" : link.status === "pending" ? "amber" : ""}`}
                      >
                        {link.status === "unavailable"
                          ? ui("Not connected")
                          : link.status}
                      </span>
                    </div>
                  ))}
                  {!links.length && (
                    <p className="muted">{ui("No recent notifications.")}</p>
                  )}
                </div>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => navigate("center-instructors")}
                >
                  {ui("Manage instructor connections")}
                </button>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
