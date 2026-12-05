"use client";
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
  | "sessions"
  | "reports"
  | "notifications";
const LABELS: Record<CenterScreen, string> = {
  overview: "Learning center overview",
  instructors: "Instructors",
  students: "Enrollment and access",
  classrooms: "Shared Classrooms",
  performance: "Center Performance",
  calendar: "Center Calendar",
  sessions: "Teaching Sessions",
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
  screen,
  name,
  navigate,
  onToast,
}: {
  screen: CenterScreen;
  name: string;
  navigate: (page: Page) => void;
  onToast: (message: string, error?: boolean) => void;
}) {
  const { links, loading, error, busy, refresh, mutate } = useConsentLinks(
    "center",
    onToast,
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
          <span className="role-operation-eyebrow">
            SAT STUDIO / LEARNING CENTER
          </span>
          <h2>{LABELS[screen]}</h2>
          <p>
            {
              (
                {
                  overview:
                    "Manage your SAT teaching team from one connected workspace.",
                  instructors:
                    "Invite instructors and manage permission to view their classroom summaries.",
                  students:
                    "Review authorized student relationships and the aggregate enrollment information shared with your center.",
                  classrooms:
                    "Review SAT classes shared by instructors who accepted your invitation.",
                  performance:
                    "See observed teaching activity without exposing student identities or private grades.",
                  calendar:
                    "Review scheduled teaching dates and events from classrooms shared with your center.",
                  sessions:
                    "Track upcoming teaching sessions shared by your approved instructors.",
                  reports:
                    "Review and export classroom activity and attendance totals shared with your center.",
                  notifications:
                    "Stay informed about instructor invitations, approvals and center updates.",
                } satisfies Record<CenterScreen, string>
              )[screen]
            }
          </p>
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={loading || busy}
          onClick={refresh}
        >
          <RefreshCcw size={16} /> Refresh
        </button>
      </header>
      {screen === "overview" && (
        <section className="center-welcome card">
          <span className="role-operation-eyebrow">LEARNING CENTER</span>
          <h3>{name || "Your learning center"}</h3>
          <p>
            Your instructors control their own SAT classrooms. Once they approve
            your invitation, their class summaries appear here automatically.
          </p>
          <button
            className="btn primary"
            type="button"
            onClick={() => navigate("center-instructors")}
          >
            Manage instructors <ArrowRight size={16} />
          </button>
        </section>
      )}
      {error && (
        <p role="alert" className="dash-warning">
          {error}
        </p>
      )}
      {loading && (
        <p role="status" className="card role-operation-status">
          Loading your center records…
        </p>
      )}
      {!loading && (
        <>
          <div className="role-operation-metrics">
            <div className="card">
              <span>
                <Users size={15} /> Approved instructors
              </span>
              <strong>{linked.length}</strong>
            </div>
            <div className="card">
              <span>
                <BookOpen size={15} /> Shared classrooms
              </span>
              <strong>{classrooms.length}</strong>
            </div>
            <div className="card">
              <span>
                <GraduationCap size={15} /> Enrollment seats
              </span>
              <strong>{students}</strong>
            </div>
          </div>
          {screen === "overview" && (
            <>
              <div className="center-highlight-grid">
                <button
                  className="card center-action"
                  type="button"
                  onClick={() => navigate("center-instructors")}
                >
                  <Users size={21} />
                  <strong>Manage your teaching team</strong>
                  <p>Invite instructors and track their responses.</p>
                  <span>
                    Open instructors <ArrowRight size={15} />
                  </span>
                </button>
                <button
                  className="card center-action"
                  type="button"
                  onClick={() => navigate("center-classrooms")}
                >
                  <BookOpen size={21} />
                  <strong>View approved classrooms</strong>
                  <p>
                    Review classroom names, enrollment totals, assignments, and
                    submissions shared by approved instructors.
                  </p>
                  <span>
                    Open classrooms <ArrowRight size={15} />
                  </span>
                </button>
                <button
                  className="card center-action"
                  type="button"
                  onClick={() => navigate("center-performance")}
                >
                  <ChartColumnIncreasing size={21} />
                  <strong>Teaching activity</strong>
                  <p>
                    See combined activity counts without identifying learners.
                  </p>
                  <span>
                    Open performance <ArrowRight size={15} />
                  </span>
                </button>
                <button
                  className="card center-action"
                  type="button"
                  onClick={() => navigate("center-calendar")}
                >
                  <CalendarDays size={21} />
                  <strong>Center calendar</strong>
                  <p>
                    See scheduled events from classrooms shared by approved
                    instructors.
                  </p>
                  <span>
                    Open calendar <ArrowRight size={15} />
                  </span>
                </button>
              </div>
            </>
          )}
          {screen === "instructors" && (
            <>
              <section className="card family-link-form">
                <div>
                  <h3>Invite an instructor</h3>
                  <p>
                    An existing SAT Studio instructor receives an in-app
                    request, with an email notification attempted when
                    available. They must approve before any class information is
                    shown.
                  </p>
                </div>
                <form onSubmit={invite}>
                  <label className="field" htmlFor="center-teacher-email">
                    <span>Instructor's SAT Studio email</span>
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
                    Send invitation <ArrowRight size={15} />
                  </button>
                </form>
              </section>
              <div className="role-operation-section-head">
                <div>
                  <h3>Instructor invitations</h3>
                  <p>
                    {linked.length} accepted ·{" "}
                    {links.filter((item) => item.status === "pending").length}{" "}
                    pending.
                  </p>
                </div>
              </div>
              {!links.length && (
                <p className="card role-operation-status">
                  No center invitations sent yet.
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
                        <small>Requested {day(item.requestedAt)}</small>
                      </div>
                      <span className={"consent-status " + item.status}>
                        {item.status === "unavailable"
                          ? "Not connected"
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
                          Resend invitation
                        </button>
                        {item.resendAvailableAt &&
                          Date.parse(item.resendAvailableAt) > Date.now() && (
                            <small className="muted">
                              Available after{" "}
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
                          Remove from list
                        </button>
                      )}
                    {item.status === "approved" && (
                      <p className="muted">
                        {(item.classrooms ?? []).length} shared classrooms ·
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
                            ? "Withdraw invitation"
                            : "Remove connection"}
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
                          Retry invitation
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
                          Remove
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
              <CenterManagedClassrooms instructors={linked} onToast={onToast} />
              <div className="role-operation-section-head">
                <div>
                  <h3>Shared SAT classrooms</h3>
                  <p>
                    These shared summaries exclude student rosters, individual
                    grades and question contents. Managed classroom enrollment
                    is available above after separate instructor approval.
                  </p>
                </div>
                <input
                  className="center-class-search"
                  aria-label="Search center classrooms"
                  placeholder="Search classroom or instructor"
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                />
              </div>
              <div className="center-class-grid">
                {visible.map((room) => (
                  <article className="card center-class-card" key={room.id}>
                    <span className="role-operation-eyebrow">
                      SAT CLASSROOM
                    </span>
                    <h3>{room.name}</h3>
                    <p>Instructor: {room.instructorName}</p>
                    <dl>
                      <div>
                        <dt>Enrolled students</dt>
                        <dd>{room.students}</dd>
                      </div>
                      <div>
                        <dt>Published assignments</dt>
                        <dd>{room.assignments}</dd>
                      </div>
                      <div>
                        <dt>Submissions</dt>
                        <dd>{room.submissions}</dd>
                      </div>
                      <div>
                        <dt>Attendance marks</dt>
                        <dd>{room.attendance.recorded}</dd>
                      </div>
                    </dl>
                    <p className="muted">
                      Manage course content from the owning instructor's private
                      workspace.
                    </p>
                  </article>
                ))}
                {!visible.length && (
                  <p className="card role-operation-status">
                    {filter
                      ? "No shared classrooms match this search."
                      : "No classrooms have been shared by your approved instructors yet."}
                  </p>
                )}
              </div>
            </>
          )}
          {screen === "performance" && (
            <>
              <div className="family-stat-grid">
                <div className="card">
                  <small>Published assignments</small>
                  <strong>{assignments}</strong>
                  <span>Shared classes only</span>
                </div>
                <div className="card">
                  <small>Recorded submissions</small>
                  <strong>{submissions}</strong>
                  <span>Count, not student scores</span>
                </div>
                <div className="card">
                  <small>Classroom count</small>
                  <strong>{classrooms.length}</strong>
                  <span>Approved instructors only</span>
                </div>
                <div className="card">
                  <small>Enrollment seats</small>
                  <strong>{students}</strong>
                  <span>Across the linked classes</span>
                </div>
              </div>
              <section className="card role-operation-security">
                <h3>Activity by instructor</h3>
                <p className="muted">
                  Activity totals reflect recorded submissions, not official SAT
                  performance.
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
                        {items.length} classrooms ·
                        {" " + items.reduce((n, r) => n + r.assignments, 0)}{" "}
                        assignments ·
                        {" " + items.reduce((n, r) => n + r.submissions, 0)}{" "}
                        submissions
                      </p>
                    </div>
                  );
                })}
                {!linked.length && (
                  <p className="role-operation-status">
                    No approved instructors to summarize yet.
                  </p>
                )}
              </section>
              <section className="card family-insight">
                <h3>Recorded attendance</h3>
                {attendance.recorded ? (
                  <p>
                    {attendance.present} present · {attendance.late} late ·{" "}
                    {attendance.absent} absent · {attendance.excused} excused
                  </p>
                ) : (
                  <p>
                    No attendance marks have been recorded in the shared
                    classrooms.
                  </p>
                )}
                <p className="muted">
                  These totals count recorded student/date attendance marks.
                  Missing marks are not absences. They do not identify
                  individual learners.
                </p>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => navigate("center-reports")}
                >
                  View and export report
                </button>
              </section>
              <p className="role-operation-footnote">
                <ShieldCheck size={15} />
                Individual student results are never included in center reports.
              </p>
            </>
          )}
          {(screen === "calendar" || screen === "sessions") && (
            <CenterSchedule
              key={screen}
              rooms={classrooms}
              sessionsOnly={screen === "sessions"}
              onToast={onToast}
            />
          )}
          {screen === "students" && (
            <>
              <div className="role-operation-section-head">
                <div>
                  <h3>Classroom enrollment</h3>
                  <p>
                    Enrollment seats across shared classrooms. A learner in more
                    than one class is counted once in each class. Manage
                    enrollment requests for separately approved institutional
                    classrooms from the Classrooms page.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => navigate("center-classrooms")}
                >
                  Manage institutional enrollment
                </button>
              </div>
              <div className="family-stat-grid">
                <div className="card">
                  <small>Total enrollment seats</small>
                  <strong>{students}</strong>
                  <span>Across approved classrooms</span>
                </div>
                <div className="card">
                  <small>Approved classrooms</small>
                  <strong>{classrooms.length}</strong>
                  <span>Owned by approved instructors</span>
                </div>
                <div className="card">
                  <small>Teaching team</small>
                  <strong>{linked.length}</strong>
                  <span>Approved instructors</span>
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
                        Instructor: {room.instructorName}
                      </small>
                    </div>
                    <div
                      style={{ display: "flex", gap: 12, alignItems: "center" }}
                    >
                      <span className="tag blue">
                        {room.students} enrolled students
                      </span>
                      <span className="tag">{room.assignments} activities</span>
                    </div>
                  </article>
                ))}
                {!classrooms.length && (
                  <p className="role-operation-status">
                    No enrolled student seats in shared classrooms yet.
                  </p>
                )}
              </div>
            </>
          )}
          {screen === "reports" && (
            <CenterReports links={links} onToast={onToast} />
          )}
          {screen === "notifications" && (
            <>
              <section className="card family-insight">
                <h3>Instructor connection notices</h3>
                <p className="muted">
                  Current invitation and sharing decisions. A connection grants
                  access to classroom summaries and can be revoked by the
                  instructor.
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
                        Instructor invitation:{" "}
                        <strong>{link.name || link.email}</strong>
                      </span>
                      <span
                        className={`tag ${link.status === "approved" ? "lime" : link.status === "pending" ? "amber" : ""}`}
                      >
                        {link.status === "unavailable"
                          ? "Not connected"
                          : link.status}
                      </span>
                    </div>
                  ))}
                  {!links.length && (
                    <p className="muted">No recent notifications.</p>
                  )}
                </div>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => navigate("center-instructors")}
                >
                  Manage instructor connections
                </button>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
