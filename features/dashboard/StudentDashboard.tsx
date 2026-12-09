"use client";

import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardCheck,
  Compass,
  FileCheck2,
  ListChecks,
  Plus,
  RotateCcw,
  Timer,
} from "lucide-react";
import { displayDate } from "@/lib/client/format";
import { accuracy, sumScore, validScore } from "@/lib/core";
import { buildDashboardSnapshot } from "@/lib/domain/dashboard-snapshot";
import { todaysStudyTasks } from "@/lib/domain/dashboard-tasks";
import { DIAGNOSTIC_QUESTION_COUNT } from "@/lib/domain/diagnostic";
import { localDateKey } from "@/lib/domain/study";
import { ScoreTrend } from "@/features/studio/ScoreTrend";
import type { StudioViewProps } from "@/features/studio/useStudioController";
import { DashboardGrid } from "./components/DashboardGrid";
import { DashboardHeader } from "./components/DashboardHeader";
import { DashboardPanel } from "./components/DashboardPanel";
import { DashboardShortcut } from "./components/DashboardShortcut";
import { DashboardStat } from "./components/DashboardStat";
import { StudentClassroomActions } from "./StudentClassroomActions";
import { StudentResultsPanel } from "./StudentResultsPanel";

const weekday = new Intl.DateTimeFormat("en", {
  weekday: "short",
  timeZone: "UTC",
});
const dashboardDate = new Intl.DateTimeFormat("en", {
  weekday: "long",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});

export function StudentDashboard({
  data,
  navigate,
  tests,
  weakest,
  accountName,
  focusPractice,
  openClassroom,
  toggleTask,
  openDiagnostic,
  practiceBusy,
  examHistoryLoading,
  examHistoryError,
  cloudConflict,
}: StudioViewProps) {
  const today = localDateKey();
  const snapshot = buildDashboardSnapshot(data, today);
  const firstName = (accountName || data.name).trim().split(/\s+/)[0];
  const tasks = todaysStudyTasks(data.tasks, today);
  const scores = tests.filter(
    (test) =>
      validScore(test.rw) &&
      validScore(test.math) &&
      Number.isFinite(Date.parse(test.date)),
  );
  const latest = scores.at(-1);
  const previous = scores.at(-2);
  const change =
    latest && previous ? sumScore(latest) - sumScore(previous) : null;
  const practiceAccuracy = accuracy(data);
  const maxMinutes = Math.max(
    snapshot.goalMinutes,
    ...snapshot.week.map((day) => day.minutes),
  );
  const needsBaseline =
    !examHistoryLoading &&
    !examHistoryError &&
    !data.practices.length &&
    !data.tests.length &&
    !data.mockExams?.length;
  const focusTitle = needsBaseline
    ? "Find your starting point"
    : weakest || "Build your practice history";
  const focusDetail = needsBaseline
    ? `Take a ${DIAGNOSTIC_QUESTION_COUNT}-question diagnostic across Reading & Writing and Math to see what to study first.`
    : weakest
      ? "Work through a targeted set to check your understanding of this topic."
      : "Complete a practice set to see which SAT skills could use more attention.";

  return (
    <div className="dash-page workspace-dashboard student-dashboard">
      <DashboardHeader
        title={firstName ? `Welcome back, ${firstName}` : "Welcome back"}
        context={
          <time dateTime={today}>
            {dashboardDate.format(new Date(today + "T12:00:00Z"))}
          </time>
        }
        actions={
          <>
            <button
              className="btn secondary"
              type="button"
              onClick={() => navigate("add-test")}
            >
              <Plus size={16} aria-hidden="true" /> Record a score
            </button>
            <button
              className="btn primary"
              type="button"
              onClick={() => navigate("exams")}
            >
              <FileCheck2 size={16} aria-hidden="true" />
              {snapshot.hasActiveExam ? "Resume exam" : "SAT exams"}
            </button>
          </>
        }
      />

      <DashboardGrid
        columns="three"
        className="dash-stats"
        label="Study summary"
      >
        <DashboardStat
          icon={<ChartNoAxesCombined size={19} />}
          label="Latest SAT score"
          value={latest ? sumScore(latest) : "—"}
          detail={
            change === null
              ? latest
                ? `Target: ${data.target}`
                : `No scores yet · Target: ${data.target}`
              : `${change > 0 ? "+" : ""}${change} pts vs. previous test`
          }
        />
        <DashboardStat
          icon={<Timer size={19} />}
          label="Study time"
          value={`${snapshot.weekMinutes} min`}
          detail="Logged in the last 7 days"
        />
        <DashboardStat
          icon={<ClipboardCheck size={19} />}
          label="Practice accuracy"
          value={practiceAccuracy === null ? "—" : `${practiceAccuracy}%`}
          detail={
            practiceAccuracy === null
              ? "Complete a practice set to see accuracy"
              : "Across completed practice sets"
          }
        />
      </DashboardGrid>

      <DashboardGrid columns="split">
        <DashboardPanel
          title="Today’s study plan"
          detail={
            snapshot.taskDueCount
              ? `${snapshot.taskDueCount} ${snapshot.taskDueCount === 1 ? "task" : "tasks"} due today or overdue`
              : undefined
          }
          action={
            <button
              type="button"
              className="btn ghost small"
              onClick={() => navigate("plan")}
            >
              Study planner <ArrowRight size={15} aria-hidden="true" />
            </button>
          }
        >
          {tasks.length ? (
            <ul className="dashboard-agenda">
              {tasks.map(({ task, status }) => (
                <li key={task.id}>
                  <label data-done={task.done}>
                    <input
                      type="checkbox"
                      checked={task.done}
                      disabled={Boolean(cloudConflict)}
                      aria-label={task.title}
                      onChange={(event) =>
                        toggleTask(task.id, event.target.checked)
                      }
                    />
                    <span>
                      <strong>{task.title}</strong>
                      {task.category && <small>{task.category}</small>}
                    </span>
                    <span
                      className="dashboard-agenda__status"
                      data-overdue={status === "Overdue"}
                    >
                      {status}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <div className="dashboard-empty">
              <CalendarDays size={21} aria-hidden="true" />
              <div>
                <strong>No study tasks due today</strong>
                <p>Schedule your next session in the study planner.</p>
              </div>
            </div>
          )}
          <button
            type="button"
            className="btn ghost small dashboard-agenda__action"
            onClick={() => navigate("daily")}
          >
            <ListChecks size={16} aria-hidden="true" /> View suggested session{" "}
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </DashboardPanel>

        <DashboardPanel title="Your next focus" className="dashboard-focus">
          <Compass
            size={22}
            className="dashboard-focus__icon"
            aria-hidden="true"
          />
          <strong className="dashboard-focus__title">{focusTitle}</strong>
          <p>{focusDetail}</p>
          <div className="dashboard-focus__actions">
            {needsBaseline ? (
              <>
                <button
                  type="button"
                  className="btn primary"
                  disabled={practiceBusy}
                  onClick={openDiagnostic}
                >
                  Start SAT diagnostic{" "}
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn ghost small"
                  onClick={() => navigate("settings")}
                >
                  Set your SAT goal
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn primary"
                onClick={() =>
                  weakest ? focusPractice(weakest) : navigate("practice")
                }
              >
                {weakest ? "Start focused practice" : "Open practice"}{" "}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </DashboardPanel>
      </DashboardGrid>

      <DashboardGrid columns="split">
        <DashboardPanel
          title="SAT score progress"
          detail={
            scores.length > 8
              ? "Last 8 recorded tests"
              : "Recorded practice test scores"
          }
          action={
            <button
              type="button"
              className="btn ghost small"
              onClick={() => navigate("history")}
            >
              Score history <ArrowRight size={15} aria-hidden="true" />
            </button>
          }
        >
          {scores.length ? (
            <ScoreTrend
              records={scores.slice(-8)}
              target={data.target}
              mode="total"
            />
          ) : (
            <div className="dashboard-empty dashboard-empty--chart">
              <ChartNoAxesCombined size={21} aria-hidden="true" />
              <div>
                <strong>No SAT scores recorded yet</strong>
                <p>Record a practice test score to start your timeline.</p>
              </div>
            </div>
          )}
        </DashboardPanel>

        <DashboardPanel
          title="Study activity"
          detail={`Daily goal: ${snapshot.goalMinutes} min`}
        >
          <div className="dashboard-activity">
            <div
              className="dashboard-activity__chart"
              role="img"
              aria-label={snapshot.week
                .map(
                  ({ day, minutes }) =>
                    `${displayDate(day)}: ${minutes} minutes`,
                )
                .join(", ")}
            >
              {snapshot.week.map(({ day, minutes, goalMet }) => (
                <div
                  key={day}
                  className="dashboard-activity__day"
                  data-today={day === today}
                  aria-hidden="true"
                  title={`${displayDate(day)} · ${minutes} min`}
                >
                  <div className="dashboard-activity__track">
                    <span
                      style={{ height: `${(minutes / maxMinutes) * 100}%` }}
                      data-goal-met={goalMet}
                    />
                  </div>
                  <span>{weekday.format(new Date(day + "T12:00:00Z"))}</span>
                </div>
              ))}
            </div>
            <div className="dashboard-activity__footer">
              <span>{snapshot.activeDays} of 7 days active</span>
              <button
                type="button"
                className="btn ghost small"
                onClick={() => navigate("calendar")}
              >
                Study calendar <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        </DashboardPanel>
      </DashboardGrid>

      <DashboardGrid columns="three" label="Study tools">
        <DashboardShortcut
          icon={BookOpen}
          label="Lessons"
          detail="Review concepts by topic"
          onClick={() => navigate("concepts")}
        />
        <DashboardShortcut
          icon={RotateCcw}
          label="Mistake notebook"
          detail="Retry missed questions"
          onClick={() => navigate("mistakes")}
        />
        <DashboardShortcut
          icon={ChartNoAxesCombined}
          label="Analytics"
          detail="See practice accuracy by skill"
          onClick={() => navigate("insights")}
        />
      </DashboardGrid>

      <StudentClassroomActions
        navigate={navigate}
        openClassroom={openClassroom}
      />
      <StudentResultsPanel openClassroom={openClassroom} />
    </div>
  );
}
