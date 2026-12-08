"use client";

import {
  ArrowRight, BookOpen, CalendarDays, ChartNoAxesCombined, ClipboardList,
  FileCheck2, MessageCircle, Sparkles, Target, TrendingUp,
} from "lucide-react";
import type { CSSProperties } from "react";
import { DashboardPanel } from "./components/DashboardPanel";
import { DashboardStat } from "./components/DashboardStat";
import { StudentClassroomActions } from "./StudentClassroomActions";
import { StudentResultsPanel } from "./StudentResultsPanel";
import { ScoreChart, TestsTable, MistakeChart } from "@/features/studio/Charts";
import { buildDashboardSnapshot } from "@/lib/domain/dashboard-snapshot";
import { todaysStudyTasks } from "@/lib/domain/dashboard-tasks";
import { localDateKey } from "@/lib/domain/study";
import { DIAGNOSTIC_QUESTION_COUNT } from "@/lib/domain/diagnostic";
import { accuracy } from "@/lib/core";
import type { StudioViewProps } from "@/features/studio/useStudioController";

/**
 * The approved Hybrid student overview, connected to live student-owned data.
 * Unlike the static prototype, this intentionally never invents streaks,
 * scores, target progress, solved questions or classroom memberships.
 */
export function StudentDashboard({
  data, navigate, tests, total, current, weakest, totals, accountName,
  recommendation, focusPractice, openClassroom, toggleTask, openTutor,
  openDiagnostic, practiceBusy, examHistoryLoading, examHistoryError,
}: StudioViewProps) {
  const snapshot = buildDashboardSnapshot(data, localDateKey());
  const firstName = (accountName || data.name).trim().split(/\s+/)[0] || "Student";
  const practiceAccuracy = accuracy(data);
  const correctAnswers = data.practices.reduce((sum, session) => sum + session.correct, 0);
  const activeDays = snapshot.activeDays;
  const pendingTasks = data.tasks.filter(task => !task.done).length;
  const weeklyTarget = snapshot.goalMinutes * 7;
  const weeklyProgress = weeklyTarget > 0
    ? Math.min(100, Math.round(snapshot.weekMinutes / weeklyTarget * 100))
    : 0;
  const focusAreas = Object.entries(totals ?? {})
    .filter(([, values]) => values.seen > 0)
    .map(([category, values]) => ({
      category, seen: values.seen,
      percent: Math.round(100 * values.right / Math.max(1, values.seen)),
    }))
    .sort((a,b) => b.seen - a.seen || a.category.localeCompare(b.category))
    .slice(0,4);
  const tasks = todaysStudyTasks(data.tasks, localDateKey());
  const needsBaseline = !examHistoryLoading && !examHistoryError &&
    !data.practices.length && !data.tests.length && !data.mockExams?.length;

  return <div className="dash-page dash-page--student hybrid-student-dashboard">
    <header className="hybrid-student-welcome">
      <div>
        <h2>Welcome back, {firstName}</h2>
      </div>
      <button className="btn primary" type="button" onClick={() => navigate("exams")}>
        <FileCheck2 size={16} /> {snapshot.hasActiveExam ? "Resume exam" : "Launch exam"}
      </button>
    </header>

    <section className="hybrid-student-hero" aria-label="Your personalized learning journey">
      <div className="hybrid-student-hero__copy">
        <h3>Your next focus</h3>
        <p>{needsBaseline
          ? `Take a ${DIAGNOSTIC_QUESTION_COUNT}-question diagnostic across Reading & Writing and Math. Use your results to build a study plan.`
          : weakest
          ? `${weakest} — revisit the concept, then check your understanding with new questions.`
          : "Complete a practice set to see which skills may need more attention."}</p>
        <div className="hybrid-student-hero__actions">
          {needsBaseline ? <>
            <button className="btn hybrid-white-btn" type="button" disabled={practiceBusy} onClick={openDiagnostic}>
              Start SAT diagnostic <ArrowRight size={16}/>
            </button>
            <button className="btn hybrid-outline-btn" type="button" onClick={() => navigate("settings")}>
              Set your SAT goal <Target size={15}/>
            </button>
          </> : <>
            <button className="btn hybrid-white-btn" type="button" onClick={() => weakest ? focusPractice(weakest) : navigate("practice")}>
              {weakest ? "Start focused practice" : "Open practice"} <ArrowRight size={16}/>
            </button>
            <button className="btn hybrid-outline-btn" type="button" onClick={() => openTutor("studio")}>
              Ask your AI Tutor <MessageCircle size={15}/>
            </button>
          </>}
        </div>
      </div>
      <div className="hybrid-student-hero__ring"
        style={{"--hybrid-week-progress": `${weeklyProgress}%`} as CSSProperties}
        aria-label={`${weeklyProgress} percent of weekly practice goal completed`}>
        <span><strong>{weeklyProgress}%</strong><small>Weekly goal</small></span>
      </div>
    </section>

    <div className="dash-grid hybrid-student-top-panels">
      <DashboardPanel title="Today's study plan"
        action={<button type="button" className="btn ghost small" onClick={() => navigate("daily")}>
          <ClipboardList size={15}/> View suggested session
        </button>}>
        <div className="hybrid-task-list">
          {tasks.length ? tasks.map(({task, status}) => (
            <label key={task.id} className={`hybrid-task-row ${task.done ? "is-done" : ""}`}>
              <input type="checkbox" checked={task.done}
                onChange={event => toggleTask(task.id, event.target.checked)}/>
              <span><strong>{task.title}</strong>
                <small>{task.category}{task.scheduledFor ? ` · ${task.scheduledFor}` : ""}</small>
              </span>
              <em>{status}</em>
            </label>
          )) : <div className="hybrid-dashboard-empty">
            <CalendarDays size={22} aria-hidden="true"/>
            <strong>No tasks due today.</strong>
            <p>Use your study calendar to schedule your next session.</p>
          </div>}
        </div>
        <div className="hybrid-task-footer">
          <span>{data.tasks.filter(task => task.done).length}/{data.tasks.length} total study tasks completed</span>
          <button className="btn ghost small" type="button" onClick={() => navigate("plan")}>
            Open study planner <ArrowRight size={14}/>
          </button>
        </div>
      </DashboardPanel>
      <DashboardPanel title="Skill performance"
        action={<button className="btn ghost small" type="button" onClick={() => navigate("insights")}>
          View all insights
        </button>}>
        {focusAreas.length ? <div className="hybrid-focus-bars">
          {focusAreas.map(({category,percent,seen}) => (
            <div className="hybrid-focus-bar" key={category}>
              <div><span>{category}</span><strong>{percent}%</strong></div>
              <progress max={100} value={percent} aria-label={`${category}: ${percent}% correct from ${seen} attempted questions`}/>
            </div>
          ))}
        </div> : <div className="hybrid-dashboard-empty">
          <Target size={22} aria-hidden="true"/>
          <strong>Your skill profile starts here.</strong>
          <p>Complete questions to see topic-level accuracy based on your own answers.</p>
          <button type="button" className="btn ghost small" onClick={() => navigate("practice")}>
            Start a practice set <ArrowRight size={14}/>
          </button>
        </div>}
        <div className="hybrid-focus-suggestion">
          <Sparkles size={16} aria-hidden="true"/>
          <p>{recommendation?.detail || "Your next completed set will help refine this recommendation."}</p>
        </div>
      </DashboardPanel>
    </div>

    <div className="dash-stats hybrid-metric-row">
      <DashboardStat tone="blue" icon={<TrendingUp size={20}/>}
        label="Active days" value={activeDays}
        detail="Days with recorded study activity"/>
      <DashboardStat tone="lime" icon={<BookOpen size={20}/>}
        label="Correct answers" value={correctAnswers}
        detail="Across saved practice sessions"/>
      <DashboardStat tone="violet" icon={<Target size={20}/>}
        label="Practice accuracy" value={practiceAccuracy === null ? "—" : `${practiceAccuracy}%`}
        detail={practiceAccuracy === null ? "Complete a set to see your accuracy" : "Based on recorded attempts"}/>
      <DashboardStat tone="amber" icon={<CalendarDays size={20}/>}
        label="Open study tasks" value={pendingTasks}
        detail="Tasks not yet completed"/>
    </div>

    <div className="dash-grid dash-grid--wide">
      <DashboardPanel title="Recorded test results" detail="Results from saved practice tests"
        action={<button type="button" className="btn ghost small" onClick={() => navigate("history")}>
          View history <ArrowRight size={14}/>
        </button>}>
        <ScoreChart tests={tests} onAdd={() => navigate("add-test")}/>
      </DashboardPanel>
      <DashboardPanel title="Study activity this week" detail="Minutes logged during completed study activities">
        <div className="dash-week" role="img" aria-label={snapshot.week.map(day=>`${day.day}: ${day.minutes} minutes`).join("; ")}>
          {snapshot.week.map(day => <div className="dash-week__day" key={day.day}>
            <div className="dash-week__column">
              <span style={{height:`${Math.min(100,day.minutes / Math.max(snapshot.goalMinutes,...snapshot.week.map(d=>d.minutes),1)*100)}%`}}/>
            </div>
            <small>{new Date(day.day+"T12:00:00Z").toLocaleDateString("en",{weekday:"short",timeZone:"UTC"}).slice(0,2)}</small>
          </div>)}
        </div>
        <div className="dash-week__summary">
          <strong>{snapshot.weekMinutes} min</strong>
          <span>{activeDays} active {activeDays === 1 ? "day" : "days"} · {snapshot.goalMinutes} min daily goal</span>
        </div>
        <button type="button" className="btn ghost small" onClick={() => navigate("calendar")}>
          <CalendarDays size={15}/> Open study calendar
        </button>
      </DashboardPanel>
    </div>

    <StudentClassroomActions navigate={navigate} openClassroom={openClassroom}/>
    <StudentResultsPanel openClassroom={openClassroom}/>

    <div className="dash-grid">
      <DashboardPanel title="Recent SAT results"
        action={<button type="button" className="btn ghost small" onClick={() => navigate("add-test")}>Record a test <ArrowRight size={14}/></button>}>
        <TestsTable tests={[...tests].reverse().slice(0,4)} compact/>
      </DashboardPanel>
      <DashboardPanel title="Reading & Writing insights"
        detail="Mistakes recorded in your completed work">
        <MistakeChart totals={totals ?? {}}/>
      </DashboardPanel>
    </div>
  </div>;
}
