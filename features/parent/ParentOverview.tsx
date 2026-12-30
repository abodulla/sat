"use client";
import { useCallback, useContext } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  BookOpen,
  PencilRuler,
  ArrowUpRight,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Users,
  RefreshCcw,
  ShieldCheck,
} from "lucide-react";
import { displayDate } from "@/lib/client/format";
import { Overview, OverviewAI } from "@/features/dashboard/components/Overview";
import { RoleStart } from "@/features/dashboard/components/RoleStart";
import {
  dashboardJson,
  useDashboardResource,
} from "@/features/dashboard/hooks/useDashboardResource";
import { StudioLoading, StudioError } from "@/components/atoms/StudioStatus";
import type { ConsentLink } from "@/features/connections/types";
import type { Page } from "@/features/studio/model";
import type { FamilyResults } from "@/lib/domain/family-results";
import type { Office } from "@/lib/domain/family-meetings";
import {
  familyOverviewScope,
  learnerLabels,
  learnerSummary,
  learnerAgenda,
} from "@/lib/domain/parent-overview";
import { FamilyGuide } from "./FamilyBoard";
import { FamilyContact } from "./FamilyContact";
import "./parent-overview.css";

type Props = {
  accountId: string | null;
  connected: ConsentLink[];
  pending: boolean;
  child?: ConsentLink;
  select: (id: string) => void;
  navigate: (page: Page) => void;
  error: string;
  loading: boolean;
  refresh: () => void;
};

export function ParentOverview({
  accountId,
  connected,
  pending,
  child,
  select,
  navigate,
  error,
  loading,
  refresh,
}: Props) {
  const ai = useContext(OverviewAI);
  const scope = familyOverviewScope(accountId, child);
  const labels = learnerLabels(connected);
  const initials = (child?.name || child?.email || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const summary = learnerSummary(child);
  const { latest, target, change, activity, assignments, completed } = summary;
  const progressAction = {
    label: "Review shared progress",
    onClick: () => navigate("parent-progress"),
  };
  const connections = {
    label: "Manage connections",
    onClick: () => navigate("parent-children"),
  };
  const homework = {
    label: "Check deadlines",
    onClick: () => navigate("parent-assignments"),
  };
  const dates = {
    label: "Review calendar",
    onClick: () => navigate("parent-calendar"),
  };
  const action =
    latest || activity || summary.attendance?.length
      ? progressAction
      : assignments
        ? homework
        : summary.calendar
          ? dates
          : connections;
  const bannerAction =
    ai && child && !child.permissions?.scores && !child.permissions?.activity
      ? action
      : null;
  const scoreText = latest
    ? `The latest recorded total is ${latest.score}.${change === undefined ? "" : change === 0 ? " It matches the previous result." : ` That is ${Math.abs(change)} points ${change > 0 ? "above" : "below"} the previous result.`}`
    : "";
  const activityText = activity
    ? `In the last seven days, your learner recorded ${activity.sessions} practice ${activity.sessions === 1 ? "session" : "sessions"} totaling ${activity.minutes} minutes.`
    : "";
  const assignmentText = assignments
    ? `Your learner submitted ${completed?.length} of ${assignments.length} shared ${assignments.length === 1 ? "assignment" : "assignments"}.`
    : "";
  const insight =
    scoreText ||
    activityText ||
    assignmentText ||
    (summary.attendance
      ? "Attendance records include only marked dates."
      : summary.calendar
        ? "Check shared dates together and choose a study time."
        : loading
          ? "Checking sharing permissions…"
          : error
            ? "Refresh to check sharing permissions."
            : "Each learner controls what appears here. Check your connections to see what is shared.");
  const assistant = {
    scope,
    insight,
    action,
    draft:
      accountId && child && (latest || activity)
        ? { accountId, kind: "family" as const, subject: child.id }
        : null,
    prompts: [
      ...(latest
        ? [
            {
              label: "Explain this score",
              answer:
                scoreText +
                (target !== undefined
                  ? ` The learner’s goal is ${target}. `
                  : " ") +
                "Compare results from similar tests and ask which section felt hardest.",
              action: progressAction,
            },
          ]
        : []),
      ...(activity
        ? [
            {
              label: "Review study habits",
              answer:
                activityText +
                " Ask which session felt most useful and choose one habit to repeat.",
              action: progressAction,
            },
          ]
        : []),
      ...(assignments
        ? [
            {
              label: "Check classroom work",
              answer:
                assignmentText +
                " Consider checking pending deadlines together.",
              action: homework,
            },
          ]
        : []),
      {
        label: "What can I see?",
        answer:
          "Each learner can share scores, activity, assignments, attendance and calendar dates separately. Answers and private notes stay private.",
        action: connections,
      },
    ],
  };
  return (
    <Overview assistant={assistant}>
      <div className="family-workspace family-home ov-stack">
        <header className="ov-title">
          <h2>Parent overview</h2>
          {!loading && !error && accountId && connected.length > 0 && (
            <div className="family-overview-metrics ov-actions">
              <label htmlFor="family-child-selection">
                Choose a connected learner
              </label>
              {initials && (
                <span className="family-avatar" aria-hidden>
                  {initials}
                </span>
              )}
              <select
                title={
                  labels[connected.findIndex((item) => item.id === child?.id)]
                }
                id="family-child-selection"
                value={child?.id ?? ""}
                onChange={(e) => select(e.target.value)}
              >
                {!child && (
                  <option value="" disabled>
                    Choose another learner
                  </option>
                )}
                {connected.map((item, index) => (
                  <option key={item.id} value={item.id}>
                    {labels[index]}
                  </option>
                ))}
              </select>
            </div>
          )}
        </header>
        {error && (
          <StudioError
            title="Family connections unavailable"
            message={error}
            onRetry={refresh}
            busy={loading}
          />
        )}
        {loading && <StudioLoading>Loading family connections…</StudioLoading>}
        {!loading && !error && accountId && (
          <>
            {connected.length > 0 ? (
              <>
                {!child && (
                  <p role="status">
                    The previous connection is no longer available. Select a
                    learner to continue.
                  </p>
                )}
              </>
            ) : (
              <RoleStart
                role="parent"
                accountId={accountId}
                navigate={navigate}
                pending={pending}
              />
            )}
            {(child || !connected.length) && (
              <section
                className="ov-banner family-banner"
                aria-label="Shared progress"
              >
                <img
                  className="ov-art"
                  src="/overview/parent-desk.svg"
                  alt=""
                />
                <div className="ov-copy">
                  <span className="ov-kicker">
                    {latest
                      ? "Latest score · " + displayDate(latest.date)
                      : child
                        ? "Test scores"
                        : "Family workspace"}
                  </span>
                  {!child && <h3>Learn together</h3>}
                  {latest ? (
                    <>
                      <div className="family-total">
                        <strong>{latest.score.toLocaleString("en-US")}</strong>
                        {change !== undefined && (
                          <span
                            className="family-change"
                            data-direction={Math.sign(change)}
                          >
                            {change !== 0 && (
                              <ArrowUpRight size={15} aria-hidden />
                            )}
                            {change === 0 ? "No change" : change + " pts"}
                          </span>
                        )}
                      </div>
                      <p>
                        {target !== undefined ? (
                          <>
                            Target {target.toLocaleString("en-US")} ·{" "}
                            {latest.score >= target
                              ? "Goal reached"
                              : target - latest.score + " points to go"}
                          </>
                        ) : (
                          "Total out of 1,600"
                        )}
                      </p>
                    </>
                  ) : (
                    <p>
                      {!child
                        ? "Learners choose the progress they share."
                        : !child.permissions?.scores
                          ? "Test scores are private."
                          : latest === null
                            ? "No test recorded yet."
                            : "Score information unavailable."}
                      {target !== undefined && " Target " + target}
                    </p>
                  )}
                  <button
                    type="button"
                    className="btn primary"
                    onClick={
                      bannerAction?.onClick ?? (child ? progressAction.onClick : connections.onClick)
                    }
                  >
                    {bannerAction?.label ?? (child ? "View progress" : "Connection settings")}{" "}
                    <ArrowRight size={16} />
                  </button>
                </div>
              </section>
            )}
            {child && (
              <div key={scope} className="ov-stack">
                {latest && child.updatedAt && (
                  <SectionResults
                    key={latest.date + ":" + latest.score}
                    account={accountId}
                    learner={child.id}
                    consent={child.updatedAt}
                    date={latest.date}
                    score={latest.score}
                  />
                )}
                <div className="ov-grid family-panels">
                  <Agenda
                    account={accountId}
                    learner={child.id}
                    summary={summary}
                    navigate={navigate}
                  />
                  <section className="ov-card family-note">
                    <h3>Instructor note</h3>
                    {summary.note ? (
                      <>
                        <p>
                          <strong>{summary.note.roomName}</strong> ·{" "}
                          {summary.note.title}
                        </p>
                        <blockquote>{summary.note.summary}</blockquote>
                      </>
                    ) : (
                      <p>
                        {assignments
                          ? "No released feedback summaries yet."
                          : "Assignment sharing is off."}
                      </p>
                    )}
                    {summary.meetings ? (
                      summary.note ? (
                        <FamilyContact
                          accountId={accountId}
                          learner={child.id}
                          roomId={summary.note.roomId}
                        />
                      ) : (
                        <button
                          type="button"
                          className="btn secondary"
                          onClick={dates.onClick}
                        >
                          Meetings &amp; messages <ArrowRight size={15} />
                        </button>
                      )
                    ) : (
                      <p>
                        Messaging requires both calendar and assignment sharing.
                      </p>
                    )}
                  </section>
                </div>
                <div className="ov-card family-status">
                  <section>
                    <ClipboardCheck size={20} aria-hidden />
                    <div>
                      <h3>Assignments</h3>
                      {assignments ? (
                        assignments.length ? (
                          <p>
                            <strong>
                              {completed?.length} of {assignments.length}
                            </strong>{" "}
                            submitted
                          </p>
                        ) : (
                          <p>No classroom assignments yet.</p>
                        )
                      ) : (
                        <p>Assignment sharing is off.</p>
                      )}
                    </div>
                    {assignments && (
                      <button
                        type="button"
                        aria-label="Review assignments"
                        title="Review assignments"
                        onClick={homework.onClick}
                      >
                        <ChevronRight size={19} />
                      </button>
                    )}
                  </section>
                  <section>
                    <GraduationCap size={21} aria-hidden />
                    <div>
                      <h3>Attendance</h3>
                      {summary.attendance ? (
                        summary.attendance.length ? (
                          <p>
                            <strong>
                              {
                                summary.attendance.filter(
                                  (mark) =>
                                    mark.status === "present" ||
                                    mark.status === "late",
                                ).length
                              }{" "}
                              of {summary.attendance.length}
                            </strong>{" "}
                            marked present or late
                          </p>
                        ) : (
                          <p>No attendance recorded.</p>
                        )
                      ) : (
                        <p>Attendance sharing is off.</p>
                      )}
                    </div>
                    {summary.attendance && (
                      <button
                        type="button"
                        aria-label="Review attendance"
                        title="Review attendance"
                        onClick={progressAction.onClick}
                      >
                        <ChevronRight size={19} />
                      </button>
                    )}
                  </section>
                </div>
                {activity && (
                  <section
                    className="ov-card family-practice"
                    aria-label="Weekly practice summary"
                  >
                    <h3>Weekly practice for {child.name || "your learner"}</h3>
                    <p>
                      {displayDate(activity.from)} to{" "}
                      {displayDate(activity.through)} (UTC)
                    </p>
                    <p>
                      {activity.sessions
                        ? `${activity.sessions} ${activity.sessions === 1 ? "session" : "sessions"} · ${activity.questions} ${activity.questions === 1 ? "question" : "questions"} attempted · ${activity.minutes} min`
                        : "No practice sessions recorded in the last seven days."}
                    </p>
                    <details>
                      <summary>All activity</summary>
                      <p>
                        Total sessions {child.progress?.practiceSessions} · Open
                        tasks {child.progress?.tasksOpen} · Completed exams{" "}
                        {child.progress?.completedExams}
                      </p>
                    </details>
                  </section>
                )}
              </div>
            )}
          </>
        )}
        <div className="family-secondary ov-actions">
          <button
            type="button"
            className="btn ghost"
            onClick={refresh}
            disabled={loading}
          >
            <RefreshCcw size={15} /> Refresh
          </button>
          {connected.length > 0 && (
            <button
              type="button"
              className="btn ghost"
              onClick={connections.onClick}
            >
              <ShieldCheck size={16} /> Connection settings
            </button>
          )}
        </div>
        {!loading && !error && <FamilyGuide />}
      </div>
    </Overview>
  );
}

function SectionResults({
  account,
  learner,
  consent,
  date,
  score,
}: {
  account: string;
  learner: string;
  consent: string;
  date: string;
  score: number;
}) {
  const load = useCallback(
    async (signal: AbortSignal) => {
      const { report } = await dashboardJson<{ report: FamilyResults }>(
        "/api/family-results?" +
          new URLSearchParams({ learner, consent, month: "" }),
        signal,
        account,
      );
      return (
        report.scores?.find(
          (item) => item.date === date && item.rw + item.math === score,
        ) ?? null
      );
    },
    [account, learner, consent, date, score],
  );
  const { data, error, loading, refresh } = useDashboardResource(load);
  if (loading) return <StudioLoading>Loading section scores…</StudioLoading>;
  if (error || !data)
    return (
      <StudioError
        title="Section scores unavailable"
        message={error || "This total has no matching section breakdown."}
        onRetry={refresh}
      />
    );
  return (
    <div className="ov-grid family-subjects">
      {(["math", "rw"] as const).map((section) => (
        <section
          key={section}
          className="ov-card family-subject"
          data-section={section}
        >
          <span aria-hidden>
            {section === "math" ? <PencilRuler /> : <BookOpen />}
          </span>
          <div>
            <h3>{section === "math" ? "Math" : "Reading & Writing"}</h3>
            <p>
              <strong>{data[section]}</strong> / 800
            </p>
            <div
              role="meter"
              aria-label={
                section === "math" ? "Math score" : "Reading and Writing score"
              }
              aria-valuemin={0}
              aria-valuemax={800}
              aria-valuenow={data[section]}
            >
              <span style={{ width: (100 * data[section]) / 800 + "%" }} />
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}

function Agenda({
  account,
  learner,
  summary,
  navigate,
}: {
  account: string;
  learner: string;
  summary: ReturnType<typeof learnerSummary>;
  navigate: Props["navigate"];
}) {
  const load = useCallback(
    async (signal: AbortSignal) =>
      summary.meetings
        ? (
            await dashboardJson<{ offices: Office[] }>(
              "/api/family-meetings?learner=" + encodeURIComponent(learner),
              signal,
              account,
            )
          ).offices
        : [],
    [account, learner, summary.meetings],
  );
  const { data, error, loading, refresh } = useDashboardResource(load);
  const items = learnerAgenda(summary, data ?? [], Date.now());
  return (
    <section className="ov-card family-agenda">
      <header>
        <h3 title="Next seven days">This week</h3>
        {summary.dates && (
          <button
            type="button"
            className="btn ghost"
            onClick={() => navigate("parent-calendar")}
          >
            Calendar <ArrowRight size={15} />
          </button>
        )}
      </header>
      {summary.meetings && loading && <p role="status">Checking meetings…</p>}
      {error && (
        <StudioError
          title="Meetings unavailable"
          message={error}
          onRetry={refresh}
        />
      )}
      {!items.length && !loading && !error && (
        <p>
          {summary.calendar || summary.assignments || summary.dates
            ? "No upcoming shared dates."
            : "Calendar and assignment sharing are off."}
        </p>
      )}
      <div className="family-timeline">
        {items.map((entry, i) => (
          <button key={i} type="button" onClick={() => navigate(entry.page)}>
            <span
              className="family-event-icon"
              data-event={
                entry.page === "parent-assignments"
                  ? "assignment"
                  : entry.title === "Family meeting"
                    ? "meeting"
                    : "study"
              }
            >
              {entry.page === "parent-assignments" ? (
                <FileText size={17} />
              ) : entry.title === "Family meeting" ? (
                <Users size={17} />
              ) : (
                <CalendarDays size={17} />
              )}
            </span>
            <span>
              <strong>{entry.title}</strong>
              <small>{entry.detail}</small>
            </span>
            <time dateTime={new Date(entry.time).toISOString()}>
              {new Date(entry.time).toLocaleDateString("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
              })}
              {!entry.allDay && (
                <small>
                  {new Date(entry.time).toLocaleTimeString("en-US", {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </small>
              )}
            </time>
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
    </section>
  );
}
