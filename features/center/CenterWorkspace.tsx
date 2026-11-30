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
/** Center receives aggregate classroom counts from consenting instructors.
 * It cannot edit the instructors' classes, see student names, or see grades.
 */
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
  const sessions = classrooms
    .flatMap((item) =>
      item.events.map((event) => ({
        ...event,
        roomName: item.name,
        instructorName: item.instructorName,
      })),
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  async function invite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (await mutate("request", { email })) setEmail("");
  }
  function remove(link: ConsentLink) {
    if (
      !link.id ||
      !window.confirm(
        "Withdraw this center invitation and end access to that instructor's class summaries?",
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
            {({
              overview:
                "Manage your SAT teaching team from one connected workspace.",
              instructors:
                "Invite instructors and manage who has agreed to join your center.",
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
                "Review center activity and compliance summaries based on approved shared data.",
              notifications:
                "Stay informed about instructor invitations, approvals and center updates.",
            } satisfies Record<CenterScreen, string>)[screen]}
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
                  <p>Review classroom names, enrollment totals, assignments, and submissions shared by approved instructors.</p>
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
                  <p>See scheduled events from classrooms shared by approved instructors.</p>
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
                    An existing SAT Studio instructor receives an in-app request,
                    with an email notification attempted when available. They
                    must approve before any class information is shown.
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
                          ? "Awaiting account"
                          : item.status}
                      </span>
                    </div>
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
                          Remove invitation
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
              <div className="role-operation-section-head">
                <div>
                  <h3>Shared SAT classrooms</h3>
                  <p>
                    Private student rosters, individual grades and question
                    contents are not shown to a center.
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
                <h3>Performance by instructor</h3>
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
              <p className="role-operation-footnote">
                <ShieldCheck size={15} />
                Individual student results are never included in center reports.
              </p>
            </>
          )}
          {(screen === "calendar" || screen === "sessions") && (
            <>
              <section className="card role-operation-security">
                <h3>
                  <CalendarDays size={19} /> Upcoming and recorded sessions
                </h3>
                <p className="muted">
                  Only events that an approved instructor entered into a shared
                  classroom are listed.
                </p>
                {sessions.length ? (
                  <div className="family-agenda">
                    {sessions.map((event) => (
                      <article
                        className="center-calendar-row"
                        key={event.roomName + ":" + event.id}
                      >
                        <time dateTime={event.startsAt}>
                          {day(event.startsAt)}
                        </time>
                        <div>
                          <strong>{event.title}</strong>
                          <small>
                            {event.roomName} · {event.instructorName}
                          </small>
                        </div>
                        <span className="tag">{event.kind}</span>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="role-operation-status">
                    No sessions from connected classrooms yet.
                  </p>
                )}
              </section>
            </>
          )}
          {screen === "students" && (
            <>
              <div className="role-operation-section-head">
                <div>
                  <h3>Students & Authorized Relationships</h3>
                  <p>
                    Aggregated student seat counts across consented classrooms.
                    Individual private records remain protected.
                  </p>
                </div>
              </div>
              <div className="family-stat-grid">
                <div className="card">
                  <small>Total enrolled students</small>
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
            <>
              <div className="role-operation-section-head">
                <div>
                  <h3>Access and activity reports</h3>
                  <p>
                    Exportable summary of teaching operations, activity volume,
                    and session counts.
                  </p>
                </div>
              </div>
              <section className="card" style={{ padding: 20 }}>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: "0.9rem",
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        borderBottom: "2px solid var(--v2-border)",
                        textAlign: "left",
                      }}
                    >
                      <th style={{ padding: "10px 8px" }}>Instructor</th>
                      <th style={{ padding: "10px 8px" }}>Classrooms</th>
                      <th style={{ padding: "10px 8px" }}>Total Seats</th>
                      <th style={{ padding: "10px 8px" }}>Assignments</th>
                      <th style={{ padding: "10px 8px" }}>Submissions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {linked.map((item) => (
                      <tr
                        key={item.id}
                        style={{ borderBottom: "1px solid var(--v2-border)" }}
                      >
                        <td style={{ padding: "10px 8px" }}>
                          <strong>{item.name || item.email}</strong>
                        </td>
                        <td style={{ padding: "10px 8px" }}>
                          {(item.classrooms ?? []).length}
                        </td>
                        <td style={{ padding: "10px 8px" }}>
                          {(item.classrooms ?? []).reduce(
                            (n, r) => n + r.students,
                            0,
                          )}
                        </td>
                        <td style={{ padding: "10px 8px" }}>
                          {(item.classrooms ?? []).reduce(
                            (n, r) => n + r.assignments,
                            0,
                          )}
                        </td>
                        <td style={{ padding: "10px 8px" }}>
                          {(item.classrooms ?? []).reduce(
                            (n, r) => n + r.submissions,
                            0,
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!linked.length && (
                  <p className="muted" style={{ marginTop: 12 }}>
                    No reports available until instructors are approved.
                  </p>
                )}
              </section>
            </>
          )}
          {screen === "notifications" && (
            <>
              <section className="card family-insight">
                <h3>Center Activity & Invitation Alerts</h3>
                <p className="muted">
                  Status updates on instructor invitations and center agreements.
                  Email delivery is best-effort; the in-app approval status is authoritative.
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
                        {link.status}
                      </span>
                    </div>
                  ))}
                  {!links.length && (
                    <p className="muted">No recent notifications.</p>
                  )}
                </div>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
