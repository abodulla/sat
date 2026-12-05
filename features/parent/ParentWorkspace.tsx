"use client";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCircle2,
  GraduationCap,
  RefreshCcw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useConsentLinks } from "@/features/connections/useConsentLinks";
import type { ConsentLink } from "@/features/connections/types";
import type { Page } from "@/features/studio/model";
import { ParentAssignments } from "./ParentAssignments";

type ParentScreen =
  | "overview"
  | "children"
  | "progress"
  | "calendar"
  | "assignments"
  | "notifications"
  | "requests";
const TITLE: Record<ParentScreen, string> = {
  overview: "Your family overview",
  children: "My Children",
  progress: "Child Progress",
  calendar: "Study Calendar",
  assignments: "Assignment Overview",
  notifications: "Family Notifications",
  requests: "Connection Requests",
};
export function ParentWorkspace({
  screen,
  name,
  navigate,
  onToast,
}: {
  screen: ParentScreen;
  name: string;
  navigate: (page: Page) => void;
  onToast: (message: string, error?: boolean) => void;
}) {
  const { links, loading, error, busy, refresh, mutate } = useConsentLinks(
    "parent",
    onToast,
  );
  const [email, setEmail] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const connected = links.filter(
    (item) => item.status === "approved" && item.progress,
  );
  useEffect(() => {
    if (!connected.some((item) => item.id === selectedId))
      setSelectedId(connected[0]?.id ?? "");
  }, [links, selectedId]);
  const child =
    connected.find((item) => item.id === selectedId) ?? connected[0] ?? null;
  const progress = child?.progress;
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
          <span className="role-operation-eyebrow">
            SAT STUDIO / FAMILY WORKSPACE
          </span>
          <h2>{TITLE[screen]}</h2>
          <p>
            {
              (
                {
                  overview:
                    "Help learners stay organized while respecting their independent SAT study workspace.",
                  children:
                    "Request a student connection, manage approved links and review invitation status.",
                  progress:
                    "View only the aggregate practice and score information your learner agreed to share.",
                  calendar:
                    "See the study dates and task schedule your learner has agreed to share.",
                  assignments:
                    "Review shared assignment status and completion without accessing private student work.",
                  notifications:
                    "Stay informed about connection requests, approvals and family workspace updates.",
                  requests:
                    "Review and resend pending connection requests, withdraw invitations and remove approved access.",
                } satisfies Record<ParentScreen, string>
              )[screen]
            }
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
      {screen === "overview" && (
        <section className="family-greeting card">
          <span className="role-operation-eyebrow">PARENT DASHBOARD</span>
          <h3>Welcome, {name || "SAT Studio parent"}</h3>
          <p>
            Connected students stay in control of what you can view. Begin by
            sending a request to their registered email.
          </p>
          <button
            className="btn primary"
            type="button"
            onClick={() => navigate("parent-children")}
          >
            Manage child connections <ArrowRight size={16} />
          </button>
        </section>
      )}
      {error && (
        <p className="dash-warning" role="alert">
          {error}
        </p>
      )}
      {loading && (
        <p className="card role-operation-status" role="status">
          Loading family connections…
        </p>
      )}
      {!loading &&
        (screen === "overview" ||
          screen === "progress" ||
          screen === "calendar" ||
          screen === "assignments") && (
          <>
            <div className="role-operation-metrics">
              <div className="card">
                <span>
                  <Users size={15} /> Approved children
                </span>
                <strong>{connected.length}</strong>
              </div>
              <div className="card">
                <span>
                  <BookOpen size={15} /> Saved practice sessions
                </span>
                <strong>{tracked}</strong>
              </div>
              <div className="card">
                <span>
                  <ShieldCheck size={15} /> Sharing
                </span>
                <strong>Shared with permission</strong>
              </div>
            </div>
            {connected.length > 0 && (
              <div className="card role-operation-select">
                <label className="field" htmlFor="family-child-selection">
                  <span>Choose a connected learner</span>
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
                  Connection settings <ArrowRight size={15} />
                </button>
              </div>
            )}
            {!connected.length && (
              <section className="card role-operation-empty">
                <Users size={26} />
                <h3>No approved learner connections yet</h3>
                <p>
                  After a student approves your connection, their study summary
                  will appear here. Their answers and private notes stay hidden.
                </p>
                <button
                  className="btn primary"
                  onClick={() => navigate("parent-children")}
                >
                  Link a child <ArrowRight size={16} />
                </button>
              </section>
            )}
            {progress && screen === "overview" && (
              <>
                <div className="role-operation-section-head">
                  <div>
                    <h3>
                      {child?.name ?? "Connected learner"} · Learning snapshot
                    </h3>
                    <p>
                      Based on the learner's saved SAT activity and refreshed
                      when this page loads.
                    </p>
                  </div>
                  <button
                    className="btn secondary"
                    onClick={() => navigate("parent-progress")}
                  >
                    Explore progress <ArrowRight size={15} />
                  </button>
                </div>
                <div className="family-stat-grid">
                  <div className="card">
                    <small>Latest recorded test</small>
                    <strong>{progress.latestScore?.score ?? "—"}</strong>
                    <span>
                      {progress.latestScore
                        ? "Recorded " + progress.latestScore.date
                        : "No test recorded"}
                    </span>
                  </div>
                  <div className="card">
                    <small>Questions practiced</small>
                    <strong>{progress.questionsAttempted}</strong>
                    <span>{progress.practiceSessions} sessions</span>
                  </div>
                  <div className="card">
                    <small>Open study tasks</small>
                    <strong>{progress.tasksOpen}</strong>
                    <span>{progress.tasksCompleted} completed</span>
                  </div>
                  <div className="card">
                    <small>Completed SAT exams</small>
                    <strong>{progress.completedExams}</strong>
                    <span>
                      {progress.examAccuracy === null
                        ? "No completed exam yet"
                        : progress.examAccuracy + "% overall answer accuracy"}
                    </span>
                  </div>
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
            {progress && screen === "progress" && (
              <>
                <div className="family-stat-grid">
                  <div className="card">
                    <small>Latest recorded result</small>
                    <strong>{progress.latestScore?.score ?? "—"}</strong>
                    <span>
                      {progress.latestScore?.date ?? "No test scores yet"}
                    </span>
                  </div>
                  <div className="card">
                    <small>Observed practice accuracy</small>
                    <strong>
                      {progress.practiceAccuracy === null
                        ? "—"
                        : progress.practiceAccuracy + "%"}
                    </strong>
                    <span>
                      {progress.questionsAttempted} answered questions
                    </span>
                  </div>
                  <div className="card">
                    <small>Total practice time</small>
                    <strong>{progress.minutesPracticed} min</strong>
                    <span>
                      {progress.practiceSessions} completed practice sessions
                    </span>
                  </div>
                  <div className="card">
                    <small>Goal score</small>
                    <strong>{progress.target}</strong>
                    <span>Set by the learner</span>
                  </div>
                </div>
                <section className="card family-insight">
                  <h3>Completed examination practice</h3>
                  {progress.latestExam ? (
                    <p>
                      {progress.completedExams} completed exams ·{" "}
                      {progress.examQuestionsAttempted} graded questions ·{" "}
                      {progress.examAccuracy}% overall accuracy. Latest result:{" "}
                      {progress.latestExam.correct} /{" "}
                      {progress.latestExam.total} correct on{" "}
                      {new Date(
                        progress.latestExam.completedAt,
                      ).toLocaleDateString()}
                      .
                    </p>
                  ) : (
                    <p>No completed examination results have been saved yet.</p>
                  )}
                  <p className="muted">
                    These percentages summarize practice answers. They are
                    separate from recorded SAT scores and do not expose
                    examination questions.
                  </p>
                </section>
                <section className="card family-insight">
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
                      . Encourage another session and a review of the
                      explanations.
                    </p>
                  ) : (
                    <p>
                      There is not enough category-level practice evidence to
                      identify a weak topic yet.
                    </p>
                  )}
                  <p className="muted">
                    This is a learning summary, not an official SAT score
                    forecast or a comparison with other students.
                  </p>
                </section>
                <section className="card family-insight">
                  <h3>
                    <CheckCircle2 size={19} /> Study consistency
                  </h3>
                  <p>
                    {progress.tasksCompleted} completed tasks ·{" "}
                    {progress.tasksOpen} open tasks. Test results recorded:{" "}
                    {progress.recordedTests}.
                  </p>
                  <button
                    className="btn secondary"
                    onClick={() => navigate("parent-calendar")}
                  >
                    Review calendar <ArrowRight size={15} />
                  </button>
                </section>
              </>
            )}
            {progress && screen === "calendar" && (
              <>
                <section className="card family-insight">
                  <h3>
                    <CalendarDays size={19} /> {child?.name ?? "Learner"}'s
                    planned study dates
                  </h3>
                  <p>
                    Tasks are grouped by their planned date. Completion counts
                    reflect tasks the learner marked done; they are not
                    attendance records.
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
      {screen === "notifications" && !loading && (
        <>
          <section className="card family-insight">
            <h3>
              <ShieldCheck size={19} /> Family privacy & connection notices
            </h3>
            <p>
              Students control progress access and can separately allow
              assignment summaries. These notices show the current connection
              state, including revoked or declined access.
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
                    Active connection with <strong>{c.name || c.email}</strong>
                  </span>
                  <span className="tag lime">Approved & sharing</span>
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
              onClick={() => navigate("parent-requests")}
            >
              Manage connection requests
            </button>
          </section>
        </>
      )}
      {(screen === "children" || screen === "requests") && !loading && (
        <>
          <section className="card family-link-form">
            <div>
              <h3>Connect another student</h3>
              <p>
                The student receives an in-app request, with an email
                notification attempted when available. They must approve it; no
                progress data is shared automatically.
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
                Only approved connections can share an aggregate progress
                summary.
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
                    <strong>{item.name ?? item.email}</strong>
                    <small>{item.email}</small>
                    <small>
                      Requested{" "}
                      {new Date(item.requestedAt).toLocaleDateString()}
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
                          ).toLocaleTimeString()}
                        </small>
                      )}
                  </div>
                )}
                {item.status === "approved" && (
                  <p className="muted">
                    {item.shareAssignments
                      ? "Progress and assignment summaries shared by the learner."
                      : "Progress shared. Assignment summaries need the learner's separate permission."}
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
