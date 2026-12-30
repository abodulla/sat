"use client";
import { CenterAlerts } from "./CenterAlerts";
import { StaffVerification } from "./StaffVerification";
import { CenterOverview } from "./CenterOverview";
import { RoomCalendar } from "./RoomCalendar";

import { StudioError, StudioLoading } from "@/components/atoms/StudioStatus";
import { OverviewAI } from "@/features/dashboard/components/Overview";
import { useContext, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  BookOpen,
  Building2,
  GraduationCap,
  RefreshCcw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useConsentLinks } from "@/features/connections/useConsentLinks";
import type { ConsentLink } from "@/features/connections/types";
import type { Page } from "@/features/studio/model";
import { ReleasedPerformance } from "./ReleasedPerformance";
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
    ? new Date(milliseconds).toLocaleDateString("en-US", {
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
  const ai = useContext(OverviewAI);
  const { links, loading, loadFailed, error, busy, refresh, mutate } = useConsentLinks(
    "center",
    onToast,
    accountId ?? undefined,
  );
  const [email, setEmail] = useState("");
  const branchFilter = useRef<HTMLSelectElement>(null);
  const roomFilter = useRef<HTMLSelectElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState("");
  const [branch, setBranch] = useState("");
  const [overviewVersion, refreshOverview] = useState(0);
  const [selected, setSelected] = useState("");
  const approved = links.filter(
    (item) => item.status === "approved" && item.classrooms,
  );
  const shared = approved.flatMap((link) => link.classrooms ?? []);
  const pendingInvitations = links.filter(link => link.status === "pending").length;
  const branches = new Map(shared.flatMap(room => room.branch ? [[room.branch.id,room.branch.name] as const] : []));
  const branchId = ["performance","reports"].includes(screen) ? branch : "";
  const classroomId = screen === "performance" ? selected : "";
  const atBranch = shared.filter(room => !branchId || room.branch?.id === branchId);
  const linked = branchId || classroomId ? approved.map(link => ({
    ...link,
    classrooms: link.classrooms?.filter(room => atBranch.includes(room) && (!classroomId || room.id === classroomId)),
  })).filter(link => link.classrooms?.length) : approved;
  const classrooms = linked.flatMap((link) => link.classrooms ?? []);
  const unavailableBranch = Boolean(branchId && !branches.has(branchId));
  const unavailableRoom = Boolean(classroomId && !classrooms.length);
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
        link.status === "pending"
          ? `Withdraw the invitation to ${link.email}? The instructor has not granted access.`
          : `End the connection to ${link.email}? Classroom summary access and center management will stop. Teaching records and student enrollments will be preserved.`,
      )
    )
      return;
    void mutate("withdraw", { targetId: link.id, expected: link.updatedAt });
  }
  if (screen === "overview") {
    if (!accountId) return <p role="alert">Sign in to open your learning center.</p>;
    return <CenterOverview key={accountId} accountId={accountId} name={name} navigate={navigate}
      links={approved} pending={pendingInvitations} loading={loading} error={error}
      loadFailed={loadFailed} refresh={refresh} />;
  }
  return (
    <div className="role-operation-page center-workspace">
      <header className="role-operation-header">
        <div>
          <h2>{LABELS[screen]}</h2>
          <p>
            {(
                {
                  instructors:
                    "Connect with instructors to propose classes. A connection alone shares no classroom data.",
                  students:
                    "Each enrollment counts once per classroom. A student in two classes counts twice.",
                  classrooms:
                    "Propose a class or manage enrollment, schedules and attendance in approved center classes.",
                  performance:
                    "Compare released grades, participation and attendance across shared classes.",
                  calendar:
                    "Review scheduled teaching dates and events from classrooms shared with your center.",
                  reports:
                    "Review and export classroom activity and attendance totals shared with your center.",
                  notifications:
                    "Track instructor invitations and changes to access.",
                } satisfies Record<Exclude<CenterScreen, "overview">, string>
              )[screen]}
          </p>
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={loading || busy}
          onClick={() => { refresh(); refreshOverview(version => version + 1); }}
        >
          <RefreshCcw size={16} /> Refresh
        </button>
      </header>
      {error && (
        <StudioError title={"Learning center records" + (loadFailed ? " unavailable" : " couldn’t update")}
          message={error} onRetry={loadFailed ? refresh : undefined} busy={busy || loading} />
      )}
      {loading && <StudioLoading>Loading your center records…</StudioLoading>}
      {!loading && !loadFailed && (
        <>
          {["reports","performance"].includes(screen) && (!!branches.size || !!branchId) && (
            <label className="field" style={{minWidth:0}}>
              Filter by branch
              <select
                ref={branchFilter}
                value={branchId}
                aria-invalid={ai ? unavailableBranch : undefined}
                onChange={event => {setBranch(event.target.value); setSelected("");}}
              >
                <option value="">All shared branches</option>
                {[...branches].map(([id,name])=><option key={id} value={id}>{name}</option>)}
                {branchId && !branches.has(branchId) && <option value={branchId}>No longer shared</option>}
              </select>
            </label>
          )}
          {ai && branchId && branches.has(branchId) && (
            <p className="center-scope" role="status">Selected branch · {branches.get(branchId)}</p>
          )}
          {screen==="notifications" && accountId &&
            <CenterAlerts key={accountId + ":" + overviewVersion} accountId={accountId} links={approved} overview={false} branch={branchId} />}
          {screen === "students" && <div className="role-operation-metrics">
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
                <GraduationCap size={15} /> Class enrollments
              </span>
              <strong>{students}</strong>
            </div>
          </div>}
          {screen === "instructors" && (
            <>
              {accountId && <StaffVerification accountId={accountId} links={linked} />}
              <section className="card family-link-form">
                <div>
                  <h3>Invite an instructor</h3>
                  <p>
                    Ask the instructor to open Center Invitations. Once connected, you can propose a class. Each classroom needs separate reporting approval.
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
                    {linked.length} accepted · {pendingInvitations} pending.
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
                      <span className="role-operation-avatar" aria-hidden={ai || undefined}>
                        {(item.name ?? item.email).slice(0, 2).toUpperCase()}
                      </span>
                      <div>
                        <strong>{item.name || item.email}</strong>
                        {item.name && <small>{item.email}</small>}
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
                              ).toLocaleTimeString("en-US")}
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
              {accountId&&<CenterManagedClassrooms key={accountId} accountId={accountId} instructors={linked} onToast={onToast} />}
              <div className="role-operation-section-head">
                <div>
                  <h3>Shared SAT classrooms</h3>
                  <p>
                    Summaries include only classes approved for reporting.
                    Instructors manage coursework and decide which enrollment,
                    scheduling and attendance tools your center may use.
                  </p>
                </div>
                <input
                  type="search"
                  ref={searchField}
                  className="center-class-search"
                  aria-label="Search center classrooms"
                  placeholder="Search classroom or instructor"
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                />
              </div>
              {filter.trim() && (
                <div className="role-operation-section-head">
                  <p role="status">
                    {visible.length
                      ? `Shared classrooms shown · ${visible.length} of ${classrooms.length}`
                      : "No shared classrooms match this search."}
                  </p>
                  <button type="button" className="btn ghost small" onClick={() => {
                    setFilter("");
                    searchField.current?.focus();
                  }}>Clear search</button>
                </div>
              )}
              <div className="center-class-grid">
                {visible.map((room) => (
                  <article className="card center-class-card" key={room.id}>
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
                  </article>
                ))}
                {!classrooms.length && !filter.trim() && (
                  <p className="card role-operation-status" role="status">
                    No classrooms have been shared by your approved instructors yet.
                  </p>
                )}
              </div>
            </>
          )}
          {screen === "performance" && (
            <>
              <label className="field" style={{minWidth:0}}>
                Filter by classroom
                <select
                  ref={roomFilter}
                  value={classroomId}
                  disabled={ai && !atBranch.length && !classroomId}
                  aria-invalid={ai ? unavailableRoom : undefined}
                  onChange={event => setSelected(event.target.value)}
                >
                  <option value="">All shared classrooms</option>
                  {atBranch.map(room => (
                    <option key={room.id} value={room.id}>
                      {room.name}
                      {ai && " · " + room.instructorName}
                      {ai && room.branch && !branchId && " · " + room.branch.name}
                    </option>
                  ))}
                  {unavailableRoom && <option value={classroomId}>No longer shared</option>}
                </select>
              </label>
              {classroomId && classrooms.length > 0 && (
                <p className={ai ? "center-scope" : undefined} role="status" style={{overflowWrap:"anywhere"}}>
                  Selected classroom · {classrooms[0].name}
                  {ai && " · " + classrooms[0].instructorName}
                  {ai && !branchId && classrooms[0].branch && " · " + classrooms[0].branch.name}
                </p>
              )}
              {ai && !classrooms.length ? (
                <section className="card role-operation-empty">
                  <h3>No shared performance data</h3>
                  <p role="status">
                    {unavailableBranch
                      ? "This branch no longer has shared classrooms."
                      : unavailableRoom
                        ? "This classroom is no longer shared."
                        : approved.length
                          ? "An instructor must approve reporting for each classroom before results appear here."
                          : "Connect with an instructor, then request reporting access for each classroom."}
                  </p>
                  {unavailableBranch || unavailableRoom ? (
                    <button type="button" className="btn secondary" onClick={() => {
                      setSelected("");
                      if (unavailableBranch) setBranch("");
                      (unavailableBranch ? branchFilter : roomFilter).current?.focus();
                    }}>
                      {unavailableBranch ? "Show all shared branches" : "Show all shared classrooms"}
                    </button>
                  ) : (
                    <button type="button" className="btn secondary"
                      onClick={() => navigate(approved.length ? "center-classrooms" : "center-instructors")}>
                      {approved.length ? "Open classrooms" : "Manage instructors"} <ArrowRight size={15} />
                    </button>
                  )}
                </section>
              ) : (
                <>
                  <ReleasedPerformance rooms={classrooms} />
                  <div className="family-stat-grid">
                    <div className="card">
                      <small>Published assignments</small>
                      <strong>{assignments}</strong>
                      <span>Shared classes only</span>
                    </div>
                    <div className="card">
                      <small>Recorded submissions</small>
                      <strong>{submissions}</strong>
                      <span>Across shared classes</span>
                    </div>
                    <div className="card">
                      <small>Shared classrooms</small>
                      <strong>{classrooms.length}</strong>
                      <span>Approved instructors only</span>
                    </div>
                    <div className="card">
                      <small>Class enrollments</small>
                      <strong>{students}</strong>
                      <span>Across the linked classes</span>
                    </div>
                  </div>
                  <section className="card role-operation-security">
                    <h3>Activity by instructor</h3>
                    <p className="muted">
                      Compare the number of classes, assignments and submissions
                      for each connected instructor.
                    </p>
                    {linked.map((item) => {
                      const items = item.classrooms ?? [];
                      return (
                        <div className="center-performance-row" key={item.id}>
                          <span>
                            <Building2 size={18} />
                            <span>
                              <strong dir="auto">{item.name || item.email}</strong>
                              {item.name && <small dir="ltr">{item.email}</small>}
                            </span>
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
                        No attendance marks have been recorded in the shared classrooms.
                      </p>
                    )}
                    <p className="muted">
                      These totals count recorded student/date attendance marks. Missing marks are not absences. They do not identify individual learners.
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
            </>
          )}
          {screen === "calendar" && (
            <> {accountId&&<RoomCalendar key={accountId} accountId={accountId} onScheduleChange={refresh}/>}
            <CenterSchedule accountId={accountId} rooms={classrooms} onToast={onToast} />
            </>
          )}
          {screen === "students" && (
            <>
              <div className="role-operation-section-head">
                <div>
                  <h3>Classroom enrollment</h3>
                  <p>
                    Each learner counts once per class. Review enrollment
                    requests in Center Classrooms if the instructor has granted
                    enrollment access for that class.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => navigate("center-classrooms")}
                >
                  Manage enrollment
                </button>
              </div>
              <div className="role-operation-cards">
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
                      style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}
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
                    No shared classrooms yet.
                  </p>
                )}
              </div>
            </>
          )}
          {screen === "reports" && (
            <CenterReports key={JSON.stringify([accountId,branchId])} branchId={branchId} accountId={accountId} links={linked} onToast={onToast} />
          )}
          {screen === "notifications" && (
            <>
              <section className="card family-insight">
                <h3>Instructor connection notices</h3>
                <p className="muted">
                  Instructors can end a connection at any time. Each classroom requires separate approval for reporting.
                </p>
                <div className="family-notices">
                  {links.map((link, i) => (
                    <div key={link.id || i}>
                      <span>
                        <strong dir="auto">{link.name || link.email}</strong>
                        {link.name && <small dir="ltr">{link.email}</small>}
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
