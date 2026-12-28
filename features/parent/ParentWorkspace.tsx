"use client";
import { RoleStart } from "@/features/dashboard/components/RoleStart";
import {DateInput} from "@/components/molecules/DateInput";

import { guardianScopes } from "@/lib/domain/consent-links";
import { CaseDesk } from "@/features/help/CaseDesk";
import { displayDateTime, displayDate } from "@/lib/client/format";
import { WeeklyReminder } from "./CalendarReminder";
import { FamilyMeetings } from "@/features/parent/FamilyMeetings";
import { FamilyBoard, FamilyGuide } from "./FamilyBoard";
import { CenterOrientation } from "@/features/center/CenterOrientation";
import { FamilyPasses } from "./FamilyPasses";
import { FamilyReminders } from "./FamilyReminders";
import {ReviewedDraft} from "@/features/academy/ReviewedDraft";
import { StudioError, StudioLoading } from "@/components/atoms/StudioStatus";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCircle2,
  Download,
  GraduationCap,
  RefreshCcw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { request } from "@/lib/client/api";
import { fileDownload } from "@/lib/client/download";
import { familyViewCurrent, useConsentLinks } from "@/features/connections/useConsentLinks";
import type { ConsentLink } from "@/features/connections/types";
import type { Page } from "@/features/studio/model";
import { FamilyResultsPanel, MonthlyReports } from "./AcademicFamily";
import { ParentAssignments } from "./ParentAssignments";

export type ParentScreen =
  | "overview"
  | "children"
  | "progress"
  | "calendar"
  | "assignments"
  | "notifications";
const TITLE: Record<ParentScreen, string> = {
  overview: "Your family overview",
  children: "My Children",
  progress: "Child Progress",
  calendar: "Study Calendar",
  assignments: "Assignment Overview",
  notifications: "Family Notifications",
};
export function ParentWorkspace(props: Parameters<typeof FamilyView>[0]) {
  // An account change must discard invitation drafts, filters, and pending exports.
  return <FamilyView key={props.accountId} {...props} />;
}
function FamilyView({
  accountId,
  screen,
  selectedId,
  setSelectedId,
  navigate,
  onToast,
}: {
  accountId: string | null;
  screen: ParentScreen;
  selectedId: string;
  setSelectedId: (id: string) => void;
  navigate: (page: Page) => void;
  onToast: (message: string, error?: boolean) => void;
}) {
  const { links, loading, loadFailed, error, busy, refresh, mutate, generation } = useConsentLinks(
    "parent",
    onToast,
    accountId ?? undefined,
    true,
  );
  const [email, setEmail] = useState("");
  const selection = useRef(0);
  useEffect(() => () => { selection.current++; }, [selectedId, accountId]);
  const [exporting, setExporting] = useState(false);
  const connected = useMemo(
    () => links.filter((item) => item.status === "approved" && item.progress), [links],
  );
  useEffect(() => {
    if (!loading && !loadFailed && !selectedId && connected.length)
      setSelectedId(connected[0].id);
  }, [connected, loading, loadFailed, selectedId, setSelectedId]);
  // Never silently replace a revoked learner with a sibling in an open report.
  const child = selectedId
    ? connected.find((item) => item.id === selectedId)
    : connected[0];
  const progress = child?.progress;
  const scores = progress?.recordedTests !== undefined;
  const activity = progress?.practiceSessions !== undefined;
  async function exportProgress(studentId: string) {
    if (exporting) return;
    const started = generation.current;
    const view = selection.current;
    setExporting(true);
    try {
      const report = await request<{ csv: string }>("/api/account/report", "POST", { studentId }, {
        accountId: accountId ?? undefined, timeoutMs: 15000,
      });
      const original = connected.find(item => item.id === studentId);
      const current = original && await familyViewCurrent([original], accountId ?? undefined);
      if (view !== selection.current) return;
      if (!current || started !== generation.current) {
        refresh();
        throw new Error("Sharing changed. Reopen this report.");
      }
      fileDownload("sat-studio-shared-progress.csv", report.csv, "text/csv;charset=utf-8");
    } catch (error) {
      if (view === selection.current) onToast(error instanceof Error ? error.message : "Could not export shared progress.", true);
    } finally {
      setExporting(false);
    }
  }
  async function invite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (await mutate("request", { email })) setEmail("");
  }
  function withdraw(link: ConsentLink) {
    if (!link.id) return;
    if (
      !window.confirm(
        link.status === "pending"
          ? `Withdraw the invitation to ${link.email}? The learner has not granted access.`
          : `Remove the connection to ${link.email}? You will lose access to progress and any shared assignments.`,
      )
    )
      return;
    void mutate("withdraw", { targetId: link.id,expected:link.updatedAt });
  }
  const sharingActivity = connected.filter(item => item.progress?.practiceSessions !== undefined);
  const tracked = sharingActivity.reduce(
    (count, item) => count + (item.progress?.practiceSessions ?? 0),
    0,
  );
  return (
    <div className="role-operation-page family-workspace">
      <header className="role-operation-header">
        <div>
          <h2>{TITLE[screen]}</h2>
          <p>
            {(
                {
                  overview:
                    "Choose a learner to review shared progress and upcoming study dates.",
                  children:
                    "Request a student connection, manage approved links and review invitation status.",
                  progress:
                    "Review saved practice, scores and exam activity shared by the selected learner.",
                  calendar:
                    "See the study dates and task schedule your learner has agreed to share.",
                  assignments:
                    "Assignment summaries require separate permission from the selected learner.",
                  notifications:
                    "Review updates and reminders for the selected learner and track family connection requests.",
                } satisfies Record<ParentScreen, string>
              )[screen]}
          </p>
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={busy || loading}
          onClick={refresh}
        >
          <RefreshCcw size={16} /> Refresh
        </button>
      </header>
      {error && (
        <StudioError title={"Family connections" + (loadFailed ? " unavailable" : " couldn’t update")}
          message={error} onRetry={loadFailed ? refresh : undefined} busy={busy || loading} />
      )}
      {screen==="children" && accountId && <section className="card family-insight">
        <h3>Privacy and corrections</h3>
        <p>Remove a connection to end access. Purchases do not grant permission to view study records. For a link you do not recognize, remove it first and select Relationship dispute below. Reporting an issue does not change permissions. Choose Academic correction for incorrect study records.</p>
        <CaseDesk key={accountId} accountId={accountId} admin={false}/>
      </section>}
      {loading && <StudioLoading>Loading family connections…</StudioLoading>}
      {!loading && !loadFailed &&
        (screen === "overview" ||
          screen === "progress" ||
          screen === "calendar" ||
          screen === "assignments" ||
          screen === "notifications") && (
          <>
            {screen === "overview" && connected.length > 0 && (
              <div className="role-operation-metrics family-overview-metrics">
                <div className="card">
                  <span><Users size={15} /> Approved learners</span>
                  <strong>{connected.length}</strong>
                </div>
                <div className="card">
                  <span><BookOpen size={15} /> Shared practice sessions</span>
                  <strong>{sharingActivity.length ? tracked : "—"}</strong>
                  <small>{sharingActivity.length} of {connected.length} sharing activity</small>
                </div>
              </div>
            )}
            {connected.length > 0 && (
              <div className="card role-operation-select">
                <div className="field" style={{gridTemplateColumns:"minmax(0, 1fr)"}}>
                  <label htmlFor="family-child-selection"><span>Choose a connected learner</span></label>
                  <select
                    id="family-child-selection"
                    value={child?.id ?? ""}
                    onChange={(e) => { selection.current++; setSelectedId(e.target.value); }}
                  >
                    {!child && <option value="" disabled>Choose another learner</option>}
                    {connected.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name ? `${item.name} · ${item.email}` : item.email}
                      </option>
                    ))}
                  </select>
                  {child && (
                    <p aria-live="polite" style={{overflowWrap:"anywhere",minWidth:0}}>
                      Selected learner · <strong dir="auto">{child.name || child.email}</strong>{" "}
                      {child.name && <span dir="ltr">{child.email}</span>}
                    </p>
                  )}
                </div>
                {!child && <p role="status">The previous connection is no longer available. Select a learner to continue.</p>}
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => navigate("parent-children")}
                >
                  Connection settings <ArrowRight size={15} />
                </button>
              </div>
            )}
            {!connected.length && screen === "overview" && accountId && (
              <RoleStart role="parent" accountId={accountId} navigate={navigate}
                pending={links.some((link) => link.status === "pending")} />
            )}
            {!connected.length && screen !== "overview" && screen !== "notifications" && (
              <section className="card role-operation-empty">
                <Users size={26} />
                <h3>No approved learner connections yet</h3>
                <p>
                  After a student approves your connection, their study summary will appear here. Their answers and private notes stay hidden.
                </p>
                <button
                  className="btn primary"
                  onClick={() => navigate("parent-children")}
                >
                  Link a child <ArrowRight size={16} />
                </button>
              </section>
            )}
            {screen === "overview" && <FamilyGuide />}
            {screen === "notifications" && accountId && child?.updatedAt && (
              <FamilyBoard
                key={[accountId, child.id, child.updatedAt, JSON.stringify(child.permissions)].join(":")}
                accountId={accountId}
                guardian={accountId}
                learner={child.id}
                revision={child.updatedAt}
              />
            )}
            {screen === "notifications" && accountId && child && (
              <FamilyPasses key={accountId+child.id+child.updatedAt} accountId={accountId} learner={child.id} />
            )}
            {child?.attendance && (screen === "overview" || screen === "progress" || screen === "calendar") && <section className="card family-insight"><h3>Attendance</h3>
              <p>Only recorded marks appear here. An unmarked date does not mean the learner was absent.</p>
              {child.attendance.length===0 ? "No attendance recorded." : child.attendance.map((mark,i)=><p key={i}>{displayDate(mark.date)} · {mark.roomName} · {mark.status}</p>)}
            </section>}
            {child && !scores && !activity && (screen === "overview" || screen === "progress") && <p>Scores and activity are private.</p>}
            {child && !progress?.calendar && screen === "calendar" && <p>Calendar sharing is off.</p>}
            {progress?.practiceWeek && (screen === "overview" || screen === "progress") && (
              <section className="card family-insight" aria-label="Weekly practice summary">
                <h3>Weekly practice for {child?.name || "your learner"}</h3>
                <p><time dateTime={progress.practiceWeek.from}>{displayDate(progress.practiceWeek.from)}</time> to <time dateTime={progress.practiceWeek.through}>{displayDate(progress.practiceWeek.through)}</time> (UTC)</p>
                {progress.practiceWeek.sessions ? (
                  <p>
                    {progress.practiceWeek.sessions} {progress.practiceWeek.sessions === 1 ? "session" : "sessions"} · {progress.practiceWeek.questions} {progress.practiceWeek.questions === 1 ? "question" : "questions"} attempted · {progress.practiceWeek.minutes} min
                  </p>
                ) : <p>No practice sessions recorded in the last seven days.</p>}
              </section>
            )}
            {progress && screen === "overview" && (
              <>
                <div className="role-operation-section-head">
                  <div>
                    <h3>
                      {child?.name ?? "Connected learner"} · Learning snapshot
                    </h3>
                    <p>{child?.shareAssignments ? "Classroom assignment summaries shared." : "Assignment sharing is off."}</p>
                  </div>
                </div>
                <div className="family-stat-grid">
                  {scores && <div className="card">
                    <small>Latest recorded test</small>
                    <strong>{progress.latestScore?.score ?? "—"}</strong>
                    <span>
                      {progress.latestScore
                        ? "Recorded " + displayDate(progress.latestScore.date)
                        : "No test recorded"}
                    </span>
                  </div>}
                  {activity && <div className="card">
                    <small>Questions practiced</small>
                    <strong>{progress.questionsAttempted}</strong>
                    <span>{progress.practiceSessions} sessions</span>
                  </div>}
                  {activity && <div className="card">
                    <small>Open study tasks</small>
                    <strong>{progress.tasksOpen}</strong>
                    <span>{progress.tasksCompleted} completed</span>
                  </div>}
                  {activity && <div className="card">
                    <small>Completed SAT exams</small>
                    <strong>{progress.completedExams}</strong>
                    <span>
                      {!scores ? "Exam accuracy is private" : progress.examAccuracy == null
                        ? "No completed exam yet"
                        : progress.examAccuracy + "% overall answer accuracy"}
                    </span>
                  </div>}
                </div>
                <div className="family-shortcuts">
                  <button
                    type="button"
                    className="card"
                    onClick={() => navigate("parent-progress")}
                  >
                    <ChartNoAxesCombined size={20} />
                    <span>Progress overview</span>
                    <ArrowRight size={16} />
                  </button>
                  <button
                    type="button"
                    className="card"
                    onClick={() => navigate("parent-calendar")}
                  >
                    <CalendarDays size={20} />
                    <span>Study calendar</span>
                    <ArrowRight size={16} />
                  </button>
                </div>
              </>
            )}
            {child?.updatedAt && accountId && (scores || activity || child.permissions?.assignments) && screen === "progress" && (
              <div style={{display:"grid",gap:"1rem",minWidth:0}} key={[accountId,child.id,child.updatedAt,JSON.stringify(child.permissions)].join(":")}>
                {(scores||child.permissions?.assignments)&&<FamilyResultsPanel accountId={accountId} link={child}/>}
                <section className="card family-insight"><MonthlyReports accountId={accountId} link={child}/></section>
              </div>
            )}
            {child && progress && (scores || activity) && screen === "progress" && (
              <>
                {accountId&&<ReviewedDraft key={[accountId,child.id,child.updatedAt,JSON.stringify(child.permissions)].join(":")} accountId={accountId} kind="family" subject={child.id}/>}
                <button type="button" className="btn secondary small" disabled={exporting} onClick={() => void exportProgress(child.id)}>
                  <Download size={16} /> {exporting ? "Preparing report…" : "Export progress report"}
                </button>
                <div className="family-stat-grid">
                  {scores && <div className="card">
                    <small>Latest recorded result</small>
                    <strong>{progress.latestScore?.score ?? "—"}</strong>
                    <span>
                      {progress.latestScore?.date ? displayDate(progress.latestScore.date) : "No test scores yet"}
                    </span>
                  </div>}
                  {scores && <div className="card">
                    <small>Practice accuracy</small>
                    <strong>
                      {progress.practiceAccuracy === null
                        ? "—"
                        : progress.practiceAccuracy + "%"}
                    </strong>
                    <span>
                      {activity && <>{progress.questionsAttempted} answered questions</>}
                    </span>
                  </div>}
                  {activity && <div className="card">
                    <small>Total practice time</small>
                    <strong>{progress.minutesPracticed} min</strong>
                    <span>
                      {progress.practiceSessions} completed practice sessions
                    </span>
                  </div>}
                  {scores && <div className="card">
                    <small>Goal score</small>
                    <strong>{progress.target}</strong>
                    <span>Set by the learner</span>
                  </div>}
                </div>
                {scores && (
                  <section className="card family-insight" aria-label="Recorded score history">
                    <h3>Recorded score history</h3>
                    <p>These totals come from the learner’s records. SAT Studio does not verify official results.</p>
                    {progress.scoreHistory?.length ? (
                      <ol>
                        {progress.scoreHistory.map(({ date, score }, index) => (
                          <li key={date + ":" + index}>
                            <time dateTime={date}>{displayDate(date)}</time> · {score} points
                          </li>
                        ))}
                      </ol>
                    ) : <p>No recorded scores yet.</p>}
                  </section>
                )}
                {scores && <section className="card family-insight">
                  <h3>Practice exam results</h3>
                  {progress.latestExam ? (
                    <p>
                      {activity && <>{progress.completedExams} completed exams · {progress.examQuestionsAttempted} graded questions · </>}
                      {progress.examAccuracy}% overall accuracy. Latest result:{" "}
                      {progress.latestExam.correct} /{" "}
                      {progress.latestExam.total} correct on{" "}
                      {new Date(
                        progress.latestExam.completedAt,
                      ).toLocaleDateString("en-US")}
                      .
                    </p>
                  ) : (
                    <p>No completed practice exams yet.</p>
                  )}
                  {progress.latestExam && (
                    <p className="muted">
                      Practice accuracy measures the share of correct answers.
                      Recorded SAT scores appear separately.
                    </p>
                  )}
                </section>}
                {scores && <section className="card family-insight">
                  <h3>
                    <GraduationCap size={19} /> What to focus on next
                  </h3>
                  {progress.weakestTopic ? (
                    <p>
                      The lowest observed practice accuracy is in
                      <strong> {progress.weakestTopic.category}</strong>:
                      {" " + progress.weakestTopic.accuracy + "%"}
                      {" across " +
                        progress.weakestTopic.attempted +
                        " practice questions"}
                      . Encourage another session and a review of the explanations.
                    </p>
                  ) : (
                    <p>
                      A suggested topic will appear after more practice.
                    </p>
                  )}
                  {progress.weakestTopic && (
                    <p className="muted">Topic accuracy cannot predict an official SAT score.</p>
                  )}
                </section>}
                {activity && <section className="card family-insight">
                  <h3>
                    <CheckCircle2 size={19} /> Study consistency
                  </h3>
                  <p>
                    {progress.tasksCompleted} completed tasks ·{" "}
                    {progress.tasksOpen} open tasks.
                  </p>
                  <button
                    className="btn secondary"
                    onClick={() => navigate("parent-calendar")}
                  >
                    Review calendar <ArrowRight size={15} />
                  </button>
                </section>}
              </>
            )}
            {accountId && screen === "calendar" && child?.permissions?.calendar && (
              <CenterOrientation key={"orientation:"+accountId+child.id+child.updatedAt} accountId={accountId} studentId={child.id} />
            )}
            {screen === "calendar" && child?.permissions?.calendar && !child.permissions.assignments && (
              <p>Assignment deadlines, family meetings and instructor contact also require assignment sharing.</p>
            )}
            {accountId && screen === "calendar" && child?.permissions?.calendar && child.permissions.assignments &&
              <FamilyMeetings key={"meetings:"+accountId+child.id+child.updatedAt+JSON.stringify(child.permissions)} accountId={accountId} learner={child.id}/>}
            {screen==="calendar"&&child?.permissions?.calendar&&<section className="card family-insight"><h3>Shared class dates</h3>
            {child.classDates?.map((e,i)=><p key={i}>{e.room} · {e.title} · {displayDateTime(e.startsAt)}</p>)}
            {child.assignments?.filter(a=>a.dueAt).map(a=><p key={a.roomId+a.assignmentId}>{a.title} due {displayDateTime(a.dueAt!)}</p>)}
            {!child.classDates?.length && !child.assignments?.some(a => a.dueAt) && <p>No class dates or deadlines shared yet.</p>}
            </section>}
            {progress?.calendar && screen === "calendar" && (
              <>
                <section className="card family-insight">
                  <h3>
                    <CalendarDays size={19} /> {child?.name ?? "Learner"}'s planned study dates
                  </h3>
                  <p>
                    Each date shows how many tasks the learner planned and
                    how many they marked done.
                  </p>
                  {progress.calendar.length > 0 ? (
                    <div className="family-agenda">
                      {progress.calendar.map((day) => (
                        <div key={day.day} className="family-agenda-row">
                          <time dateTime={day.day}>
                            {new Date(day.day + "T12:00:00").toLocaleDateString("en-US",
                              {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              },
                            )}
                          </time>
                          <span>{day.scheduled} scheduled</span>
                          <strong>{day.completed} marked done</strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="muted">No dated study tasks shared yet.</p>
                  )}
                </section>
              </>
            )}
            {child && screen === "assignments" && (
              <ParentAssignments key={child.id} child={child} />
            )}
          </>
        )}

      {screen === "notifications" && !loading && !loadFailed && (
        <>
          {connected.length>0&&<WeeklyReminder/>}
          {child && (
            <>
              <FamilyReminders key={child.id} learner={child} />
              <section className="card family-insight">
                <h3>Classroom updates · {child.name || child.email}</h3>
                {child.updates?.length ? child.updates.map(u => (
                  <p key={u.id}>{u.title} · {u.body} · {displayDateTime(u.at)}</p>
                )) : <p>No classroom updates shared.</p>}
              </section>
            </>
          )}
          <section className="card family-insight">
            <h3>
              <ShieldCheck size={19} /> Family privacy & connection notices
            </h3>
            <p>
              Students can change sharing in Parent Connections. See My Children for all permissions and expiry dates.
            </p>
            <div className="family-notices">
              {connected.map((c) => (
                <div
                  key={c.id}
                >
                  <span>
                    <strong dir="auto">{c.name || c.email}</strong>
                    {c.name && <small dir="ltr">{c.email}</small>}
                  </span>
                  <span className="tag lime">
                    {c.permissions?.scores || c.permissions?.activity
                      ? c.shareAssignments ? "Progress and assignments" : "Progress only"
                      : c.shareAssignments ? "Assignments shared" : "Assignments off"}
                  </span>
                </div>
              ))}
              {child?.permissions?.scores && <form key={child.id} className="field"
                onSubmit={e=>{e.preventDefault();void mutate("score-reminder",{targetId:child.id,expected:child.updatedAt,at:child.scoreReminder?null:Date.parse(String(new FormData(e.currentTarget).get("due")))});}}>
                <strong>Score reminder · {child.name}</strong>
                {child.scoreReminder ? <p role="status">{child.reminderDue?"Latest score: "+(child.progress?.latestScore?.score??"No score recorded"):"Scheduled for "+displayDateTime(child.scoreReminder)}</p> :
                <label>Show in Family Notifications at (local time)<DateInput withTime name="due" required /></label>}
                <button type="submit" disabled={busy} className="btn secondary small">{child.scoreReminder?"Clear reminder":"Schedule reminder"}</button>
              </form>}
              {links
                .filter((l) => l.status !== "approved")
                .map((l) => (
                  <div
                    key={l.id || l.email}
                  >
                    <span>
                      Connection request for <strong>{l.email}</strong>
                    </span>
                    <span className="tag amber">
                      {l.status === "pending"
                        ? "Awaiting student approval"
                        : l.status === "unavailable"
                          ? "Not connected"
                          : l.status}
                    </span>
                  </div>
                ))}
              {!links.length && (
                <p className="muted">No connection notifications.</p>
              )}
            </div>
            <button
              type="button"
              className="btn secondary"
              onClick={() => navigate("parent-children")}
            >
              Manage connection requests
            </button>
          </section>
        </>
      )}
      {screen === "children" && !loading && !loadFailed && (
        <>
          <section className="card family-insight">
            <h3>Family passes</h3>
            <p>Check the status of gift orders you placed. A learner’s own purchases stay private.</p>
            <button type="button" className="btn secondary small" onClick={() => navigate("billing")}>
              Review gift orders <ArrowRight size={15} />
            </button>
            {connected.length > 0 && (
              <button type="button" className="btn secondary small" onClick={() => navigate("parent-notifications")}>
                Gift passes and notifications <ArrowRight size={15} />
              </button>
            )}
          </section>
          <section className="card family-link-form">
            <div>
              <h3>Connect a student</h3>
              <p>
                The student reviews your request in Parent Connections. They choose
                which scores, activities, assignments, attendance and calendar details to share.
              </p>
            </div>
            <form onSubmit={invite}>
              <label className="field" htmlFor="family-invite-email">
                <span>Student's SAT Studio email</span>
                <input
                  id="family-invite-email"
                  type="email"
                  required
                  maxLength={180}
                  placeholder="student@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <button className="btn primary" type="submit" disabled={busy}>
                Request connection <ArrowRight size={15} />
              </button>
            </form>
          </section>
          <div className="role-operation-section-head">
            <div>
              <h3>Connection requests</h3>
              <p>
                Students choose whether to share scores, activity, assignments, attendance and calendar details.
              </p>
            </div>
          </div>
          {!links.length && (
            <p className="card role-operation-status">
              No invitations sent yet.
            </p>
          )}
          <div className="role-operation-cards">
            {links.map((item, index) => (
              <article
                className="card consent-link-card"
                key={item.id || item.email + index}
              >
                <div className="consent-link-primary">
                  <span className="role-operation-avatar" aria-hidden="true">
                    {(item.name ?? item.email).slice(0, 2).toUpperCase()}
                  </span>
                  <div>
                    <strong>{item.name || item.email}</strong>
                    {item.name && <small>{item.email}</small>}
                    <small>
                      Requested{" "}
                      {new Date(item.requestedAt).toLocaleDateString("en-US")}
                    </small>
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
                      className="btn secondary small"
                      type="button"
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
                {item.status === "approved" && (
                  <div className="connection-summary">
                    <p className="muted">
                      Shared · {guardianScopes.filter(scope=>item.permissions?.[scope]).map(scope=>scope+(item.expires?.[scope]?" until "+displayDateTime(item.expires[scope]!):"")).join(", ")||"No learning records"}.{" "}
                      {item.shareAssignments
                        ? "Assignment summaries shared by the learner."
                        : "Assignment sharing is off."}
                    </p>
                    {item.progress && (
                      <div className="consent-link-actions">
                        <button type="button" className="btn secondary small" onClick={() => {
                          setSelectedId(item.id);
                          navigate("parent-progress");
                        }}>View progress</button>
                        {item.shareAssignments && (
                          <button type="button" className="btn secondary small" onClick={() => {
                            setSelectedId(item.id);
                            navigate("parent-assignments");
                          }}>View assignments</button>
                        )}
                      </div>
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
                        void mutate("forget-inactive", { targetId: item.id })
                      }
                    >
                      Remove from list
                    </button>
                  )}
                {item.id &&
                  (item.status === "pending" || item.status === "approved") && (
                    <button
                      className="btn secondary small"
                      type="button"
                      disabled={busy}
                      onClick={() => withdraw(item)}
                    >
                      {item.status === "pending"
                        ? "Withdraw invitation"
                        : "Remove connection"}
                    </button>
                  )}
                {!item.id && item.status === "unavailable" && (
                  <div className="consent-link-actions">
                    <button
                      className="btn secondary small"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void mutate("request", { email: item.email })
                      }
                    >
                      Retry request
                    </button>
                    <button
                      className="btn ghost small"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void mutate("forget-unavailable", { email: item.email })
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
    </div>
  );
}
