"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { WeeklyReminder } from "./CalendarReminder";
import { FamilyMeetings } from "@/features/parent/FamilyMeetings";
import { FamilyReminders } from "./FamilyReminders";
import {ReviewedDraft} from "@/features/academy/ReviewedDraft";
import { StudioError, StudioLoading } from "@/components/atoms/StudioStatus";
import { useEffect, useMemo, useState, type FormEvent } from "react";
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
export function ParentWorkspace({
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
  const { t: ui } = useInterfaceLanguage();
  const { links, loading, loadFailed, error, busy, refresh, mutate, generation } = useConsentLinks(
    "parent",
    onToast,
    accountId ?? undefined,
    true,
  );
  const [email, setEmail] = useState("");
  const [exporting, setExporting] = useState(false);
  const connected = useMemo(
    () => links.filter((item) => item.status === "approved" && item.progress), [links],
  );
  useEffect(() => {
    if (!loading && !loadFailed && !connected.some((item) => item.id === selectedId))
      setSelectedId(connected[0]?.id ?? "");
  }, [connected, loading, loadFailed, selectedId, setSelectedId]);
  const child =
    connected.find((item) => item.id === selectedId) ?? connected[0] ?? null;
  const progress = child?.progress;
  const scores = progress?.recordedTests !== undefined;
  const activity = progress?.practiceSessions !== undefined;
  async function exportProgress(studentId: string) {
    if (exporting) return;
    const started = generation.current;
    setExporting(true);
    try {
      const report = await request<{ csv: string }>("/api/account/report", "POST", { studentId }, {
        accountId: accountId ?? undefined,
      });
      const original = connected.find(item => item.id === studentId);
      if (!original || !(await familyViewCurrent([original], accountId ?? undefined)) || started !== generation.current) {
        refresh();
        throw new Error("Sharing changed. Reopen this report.");
      }
      fileDownload("sat-studio-shared-progress.csv", report.csv, "text/csv;charset=utf-8");
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Could not export shared progress.", true);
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
        "Remove this connection? Access to the learner's progress will stop immediately.",
      )
    )
      return;
    void mutate("withdraw", { targetId: link.id });
  }
  const tracked = connected.reduce(
    (count, item) => count + (item.progress?.practiceSessions ?? 0),
    0,
  );
  return (
    <div className="role-operation-page family-workspace">
      <header className="role-operation-header">
        <div>
          <h2>{ui(TITLE[screen])}</h2>
          <p>
            {ui(
              (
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
                    "Review classroom assignments the selected learner has agreed to share separately.",
                  notifications:
                    "Track invitations and changes to sharing permissions.",
                } satisfies Record<ParentScreen, string>
              )[screen]
            )}
          </p>
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={busy || loading}
          onClick={refresh}
        >
          <RefreshCcw size={16} /> {ui("Refresh")}
        </button>
      </header>
      {error && (
        <StudioError title={"Family connections" + (loadFailed ? " unavailable" : " couldn’t update")}
          message={error} onRetry={loadFailed ? refresh : undefined} busy={busy || loading} />
      )}
      {loading && <StudioLoading>{ui("Loading family connections…")}</StudioLoading>}
      {!loading && !loadFailed &&
        (screen === "overview" ||
          screen === "progress" ||
          screen === "calendar" ||
          screen === "assignments") && (
          <>
            {screen === "overview" && connected.length > 0 && (
              <div className="role-operation-metrics family-overview-metrics">
                <div className="card">
                  <span><Users size={15} /> {ui("Approved learners")}</span>
                  <strong>{connected.length}</strong>
                </div>
                <div className="card">
                  <span><BookOpen size={15} /> {ui("Saved practice sessions")}</span>
                  <strong>{tracked}</strong>
                </div>
              </div>
            )}
            {connected.length > 0 && (
              <div className="card role-operation-select">
                <label className="field" htmlFor="family-child-selection">
                  <span>{ui("Choose a connected learner")}</span>
                  <select
                    id="family-child-selection"
                    value={child?.id ?? ""}
                    onChange={(e) => setSelectedId(e.target.value)}
                  >
                    {connected.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name ?? "Connected learner"}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => navigate("parent-children")}
                >
                  {ui("Connection settings")} <ArrowRight size={15} />
                </button>
              </div>
            )}
            {!connected.length && (
              <section className="card role-operation-empty">
                <Users size={26} />
                <h3>{ui("No approved learner connections yet")}</h3>
                <p>
                  {ui("After a student approves your connection, their study summary will appear here. Their answers and private notes stay hidden.")}
                </p>
                <button
                  className="btn primary"
                  onClick={() => navigate("parent-children")}
                >
                  {ui("Link a child")} <ArrowRight size={16} />
                </button>
              </section>
            )}
            {child?.attendance && (screen === "overview" || screen === "progress") && <section className="card family-insight"><h3>{ui("Attendance")}</h3>
              {child.attendance.length===0 ? ui("No attendance recorded.") : child.attendance.map((mark,i)=><p key={i}>{mark.date} · {mark.roomName} · {mark.status}</p>)}
            </section>}
            {child && !scores && !activity && (screen === "overview" || screen === "progress") && <p>{ui("Scores and activity are private.")}</p>}
            {child && !progress?.calendar && screen === "calendar" && <p>{ui("Calendar sharing is off.")}</p>}
            {progress?.practiceWeek && (screen === "overview" || screen === "progress") && (
              <section className="card family-insight" aria-label={ui("Weekly practice summary")}>
                <h3>{ui("Weekly practice for")} {child?.name || "your learner"}</h3>
                <p><time dateTime={progress.practiceWeek.from}>{progress.practiceWeek.from}</time> {ui("to")} <time dateTime={progress.practiceWeek.through}>{progress.practiceWeek.through}</time> {ui("(UTC)")}</p>
                {progress.practiceWeek.sessions ? (
                  <p>
                    {progress.practiceWeek.sessions} {progress.practiceWeek.sessions === 1 ? ui("session") : ui("sessions")} · {progress.practiceWeek.questions} {progress.practiceWeek.questions === 1 ? ui("question") : ui("questions")} {ui("attempted ·")} {progress.practiceWeek.minutes} {ui("min")}
                  </p>
                ) : <p>{ui("No practice sessions recorded in the last seven days.")}</p>}
              </section>
            )}
            {progress && screen === "overview" && (
              <>
                <div className="role-operation-section-head">
                  <div>
                    <h3>
                      {child?.name ?? "Connected learner"} {ui("· Learning snapshot")}
                    </h3>
                    <p>
                      {ui("Based on the learner's saved SAT activity and refreshed when this page loads.")}
                    </p>
                  </div>
                </div>
                <div className="family-stat-grid">
                  {scores && <div className="card">
                    <small>{ui("Latest recorded test")}</small>
                    <strong>{progress.latestScore?.score ?? "—"}</strong>
                    <span>
                      {progress.latestScore
                        ? "Recorded " + progress.latestScore.date
                        : ui("No test recorded")}
                    </span>
                  </div>}
                  {activity && <div className="card">
                    <small>{ui("Questions practiced")}</small>
                    <strong>{progress.questionsAttempted}</strong>
                    <span>{progress.practiceSessions} {ui("sessions")}</span>
                  </div>}
                  {activity && <div className="card">
                    <small>{ui("Open study tasks")}</small>
                    <strong>{progress.tasksOpen}</strong>
                    <span>{progress.tasksCompleted} {ui("completed")}</span>
                  </div>}
                  {activity && <div className="card">
                    <small>{ui("Completed SAT exams")}</small>
                    <strong>{progress.completedExams}</strong>
                    <span>
                      {progress.examAccuracy == null
                        ? ui("No completed exam yet")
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
                    <span>{ui("Progress overview")}</span>
                    <ArrowRight size={16} />
                  </button>
                  <button
                    type="button"
                    className="card"
                    onClick={() => navigate("parent-calendar")}
                  >
                    <CalendarDays size={20} />
                    <span>{ui("Study calendar")}</span>
                    <ArrowRight size={16} />
                  </button>
                </div>
              </>
            )}
            {child && progress && (scores || activity) && screen === "progress" && (
              <>
                {accountId&&<ReviewedDraft key={[accountId,child.id,child.updatedAt,JSON.stringify(child.permissions)].join(":")} accountId={accountId} kind="family" subject={child.id}/>}
                <button type="button" className="btn secondary small" disabled={exporting} onClick={() => void exportProgress(child.id)}>
                  <Download size={16} /> {exporting ? ui("Preparing report…") : ui("Export progress report")}
                </button>
                <div className="family-stat-grid">
                  {scores && <div className="card">
                    <small>{ui("Latest recorded result")}</small>
                    <strong>{progress.latestScore?.score ?? "—"}</strong>
                    <span>
                      {progress.latestScore?.date ?? "No test scores yet"}
                    </span>
                  </div>}
                  {scores && <div className="card">
                    <small>{ui("Observed practice accuracy")}</small>
                    <strong>
                      {progress.practiceAccuracy === null
                        ? "—"
                        : progress.practiceAccuracy + "%"}
                    </strong>
                    <span>
                      {activity && <>{progress.questionsAttempted} {ui("answered questions")}</>}
                    </span>
                  </div>}
                  {activity && <div className="card">
                    <small>{ui("Total practice time")}</small>
                    <strong>{progress.minutesPracticed} {ui("min")}</strong>
                    <span>
                      {progress.practiceSessions} {ui("completed practice sessions")}
                    </span>
                  </div>}
                  {scores && <div className="card">
                    <small>{ui("Goal score")}</small>
                    <strong>{progress.target}</strong>
                    <span>{ui("Set by the learner")}</span>
                  </div>}
                </div>
                {scores && <section className="card family-insight">
                  <h3>{ui("Completed examination practice")}</h3>
                  {progress.latestExam ? (
                    <p>
                      {activity && <>{progress.completedExams} {ui("completed exams ·")} {progress.examQuestionsAttempted} {ui("graded questions ·")} </>}
                      {progress.examAccuracy}{ui("% overall accuracy. Latest result:")}{" "}
                      {progress.latestExam.correct} /{" "}
                      {progress.latestExam.total} {ui("correct on")}{" "}
                      {new Date(
                        progress.latestExam.completedAt,
                      ).toLocaleDateString()}
                      .
                    </p>
                  ) : (
                    <p>{ui("No completed examination results have been saved yet.")}</p>
                  )}
                  <p className="muted">
                    {ui("These percentages summarize practice answers. They are separate from recorded SAT scores and do not expose examination questions.")}
                  </p>
                </section>}
                {scores && <section className="card family-insight">
                  <h3>
                    <GraduationCap size={19} /> {ui("What to focus on next")}
                  </h3>
                  {progress.weakestTopic ? (
                    <p>
                      {ui("The lowest observed practice accuracy is in")}
                      <strong> {progress.weakestTopic.category}</strong>:
                      {" " + progress.weakestTopic.accuracy + "%"}
                      {" across " +
                        progress.weakestTopic.attempted +
                        " practice questions"}
                      {ui(". Encourage another session and a review of the explanations.")}
                    </p>
                  ) : (
                    <p>
                      {ui("There is not enough category-level practice evidence to identify a weak topic yet.")}
                    </p>
                  )}
                  <p className="muted">
                    {ui("This is a learning summary, not an official SAT score forecast or a comparison with other students.")}
                  </p>
                </section>}
                {activity && <section className="card family-insight">
                  <h3>
                    <CheckCircle2 size={19} /> {ui("Study consistency")}
                  </h3>
                  <p>
                    {progress.tasksCompleted} {ui("completed tasks ·")}{" "}
                    {progress.tasksOpen} {ui("open tasks.")}
                  </p>
                  <button
                    className="btn secondary"
                    onClick={() => navigate("parent-calendar")}
                  >
                    {ui("Review calendar")} <ArrowRight size={15} />
                  </button>
                </section>}
              </>
            )}
            {accountId && screen === "calendar" && child?.permissions?.calendar && child.permissions.assignments &&
              <FamilyMeetings key={accountId+child.id+child.updatedAt} accountId={accountId} learner={child.id}/>}
            {progress?.calendar && screen === "calendar" && (
              <>
                <section className="card family-insight">
                  <h3>
                    <CalendarDays size={19} /> {child?.name ?? "Learner"}{ui("'s planned study dates")}
                  </h3>
                  <p>
                    {ui("Tasks are grouped by their planned date. Completion counts reflect tasks the learner marked done; they are not attendance records.")}
                  </p>
                  {progress.calendar.length > 0 ? (
                    <div className="family-agenda">
                      {progress.calendar.map((day) => (
                        <div key={day.day} className="family-agenda-row">
                          <time dateTime={day.day}>
                            {new Date(day.day + "T12:00:00").toLocaleDateString(
                              undefined,
                              {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              },
                            )}
                          </time>
                          <span>{day.scheduled} {ui("scheduled")}</span>
                          <strong>{day.completed} {ui("marked done")}</strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="muted">{ui("No dated study tasks shared yet.")}</p>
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
          {connected.map(learner => <FamilyReminders key={learner.id} learner={learner} />)}
          <section className="card family-insight">
            <h3>
              <ShieldCheck size={19} /> {ui("Family privacy & connection notices")}
            </h3>
            <p>
              {ui("Students control progress access and can separately allow assignment summaries. These notices show the current connection state, including revoked or declined access.")}
            </p>
            <div style={{ display: "grid", gap: 10, marginTop: 14 }}>
              {connected.map((c) => (
                <div
                  key={c.id}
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
                    {ui("Active connection with")} <strong>{c.name || c.email}</strong>
                  </span>
                  <span className="tag lime">{ui("Approved & sharing")}</span>
                </div>
              ))}
              {links
                .filter((l) => l.status !== "approved")
                .map((l) => (
                  <div
                    key={l.id || l.email}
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
                      {ui("Connection request for")} <strong>{l.email}</strong>
                    </span>
                    <span className="tag amber">
                      {l.status === "pending"
                        ? ui("Awaiting student approval")
                        : l.status === "unavailable"
                          ? ui("Not connected")
                          : l.status}
                    </span>
                  </div>
                ))}
              {!links.length && (
                <p className="muted">{ui("No connection notifications.")}</p>
              )}
            </div>
            <button
              type="button"
              className="btn secondary"
              onClick={() => navigate("parent-children")}
            >
              {ui("Manage connection requests")}
            </button>
          </section>
        </>
      )}
      {screen === "children" && !loading && !loadFailed && (
        <>
          <section className="card family-link-form">
            <div>
              <h3>{ui("Connect a student")}</h3>
              <p>
                {ui("The student receives an in-app request, with an email notification attempted when available. They must approve it; no progress data is shared automatically.")}
              </p>
            </div>
            <form onSubmit={invite}>
              <label className="field" htmlFor="family-invite-email">
                <span>{ui("Student's SAT Studio email")}</span>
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
                {ui("Request connection")} <ArrowRight size={15} />
              </button>
            </form>
          </section>
          <div className="role-operation-section-head">
            <div>
              <h3>{ui("Connection requests")}</h3>
              <p>
                {ui("Students choose whether to share scores, activity, assignments, attendance and calendar details.")}
              </p>
            </div>
          </div>
          {!links.length && (
            <p className="card role-operation-status">
              {ui("No invitations sent yet.")}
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
                    <strong>{item.name ?? item.email}</strong>
                    <small>{item.email}</small>
                    <small>
                      {ui("Requested")}{" "}
                      {new Date(item.requestedAt).toLocaleDateString()}
                    </small>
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
                {item.status === "approved" && (
                  <p className="muted">
                    {item.shareAssignments
                      ? ui("Assignment summaries shared by the learner.")
                      : ui("Assignment sharing is off.")}
                  </p>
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
                      {ui("Remove from list")}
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
                        ? ui("Withdraw invitation")
                        : ui("Remove connection")}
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
                      {ui("Retry request")}
                    </button>
                    <button
                      className="btn ghost small"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void mutate("forget-unavailable", { email: item.email })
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
    </div>
  );
}
