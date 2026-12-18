"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import {
  ArrowRight, BookOpen, CalendarDays, ClipboardList,
  FileCheck2, MessageCircle, Sparkles, Target, TrendingUp, PlayCircle, Calculator,
} from "lucide-react";
import { Fragment, type CSSProperties } from "react";
import { useDynamicPage } from "@/features/dynamic/DynamicPage";
import { DashboardPanel } from "./components/DashboardPanel";
import { DashboardStat } from "./components/DashboardStat";
import { StudentClassroomActions } from "./StudentClassroomActions";
import { StudentResultsPanel } from "./StudentResultsPanel";
import { ScoreChart, TestsTable, MistakeChart } from "@/features/studio/Charts";
import { buildDashboardSnapshot } from "@/lib/domain/dashboard-snapshot";
import { todaysStudyTasks } from "@/lib/domain/dashboard-tasks";
import { localDateKey, studyPreferences } from "@/lib/domain/study";
import { DIAGNOSTIC_QUESTION_COUNT } from "@/lib/domain/diagnostic";
import { accuracy, sumScore, RW_CATEGORIES, MATH_CATEGORIES } from "@/lib/core";
import type { WorkspaceAppearance } from "@/lib/domain/workspace-appearance";
import type { StudioViewProps } from "@/features/studio/useStudioController";

const aiOrder = [
  "heading", "focus", "score", "progress", "quickActions",
  "studyPlan", "activity", "performance", "classrooms", "classroomResults", "recentResults",
] as const;

const dynamicOrder: typeof aiOrder[number][] = [
  "focus", "score", "studyPlan", "quickActions", "progress", "activity",
  "performance", "classrooms", "classroomResults", "recentResults",
];

/**
 * The approved Hybrid student overview, connected to live student-owned data.
 * Unlike the static prototype, this intentionally never invents streaks,
 * scores, target progress, solved questions or classroom memberships.
 */
export function StudentDashboard({
  data, navigate, tests, total, weakest, totals, accountName,
  recommendation, focusPractice, openClassroom, toggleTask, openTutor,
  openDiagnostic, practiceBusy, examHistoryLoading, examHistoryError, dashboardLayout,
}: StudioViewProps & { dashboardLayout: WorkspaceAppearance["dashboard"] }) {
  const { t: ui } = useInterfaceLanguage();
  const dynamic = useDynamicPage();
  const snapshot = buildDashboardSnapshot(data, localDateKey());
  const firstName = (accountName || data.name).trim().split(/\s+/)[0] || "Student";
  const practiceAccuracy = accuracy(data);
  const correctAnswers = data.practices.reduce((sum, session) => sum + session.correct, 0);
  const activeDays = snapshot.activeDays;
  const pendingTasks = data.tasks.filter(task => !task.done).length;
  const {targetDate, weekdayMinutes} = studyPreferences(data);
  const weeklyTarget = weekdayMinutes.reduce((sum, minutes) => sum + minutes, 0);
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
  const completedTasks = data.tasks.filter(task => task.done).length;
  const taskProgress = data.tasks.length ? Math.round(completedTasks / data.tasks.length * 100) : 0;
  const previous = tests.at(-2);
  const scoreChange = total !== null && previous ? total - sumScore(previous) : null;
  const scoreProgress = total !== null ? Math.max(0, Math.min(100, Math.round(total / Math.max(data.target, 1) * 100))) : 0;
  const sectionAccuracy = (categories: readonly string[]) => {
    const counts = categories.reduce((acc, category) => {
      const result = totals?.[category];
      return { seen: acc.seen + (result?.seen ?? 0), right: acc.right + (result?.right ?? 0) };
    }, { seen: 0, right: 0 });
    return counts.seen ? Math.round(counts.right / counts.seen * 100) : null;
  };
  const subjectProgress = [
    { label: "Reading & Writing", value: sectionAccuracy(RW_CATEGORIES), Icon: BookOpen },
    { label: "Math", value: sectionAccuracy(MATH_CATEGORIES), Icon: Calculator },
  ];
  const focusMistakes = weakest ? totals?.[weakest]?.wrong : null;
  const needsSkillBaseline = !examHistoryLoading && !examHistoryError &&
    !data.practices.length && !data.mockExams?.length;
  const needsBaseline = needsSkillBaseline && !data.tests.length;

  const sections = {
    heading: <header className="hybrid-student-welcome">
      <div>
        <p className="student-welcome-eyebrow">{ui("Welcome back,")} {firstName}</p>
        <h2>{ui("Your SAT Journey")}</h2>
        <p>{snapshot.hasActiveExam ? ui("Your timed exam is still in progress.") : tasks.length ? ui("Check today’s tasks or pick a skill to practice.") : ui("Choose a skill or schedule your next study session.")}</p>
      </div>
      <button className="btn primary" type="button" onClick={() => navigate("exams")}>
        <FileCheck2 size={16} /> {snapshot.hasActiveExam ? ui("Resume exam") : ui("Browse exams")}
      </button>
    </header>,
    score: <section className="student-score-card" aria-label={ui("Your SAT progress")}>
      <div className="student-score-card__heading">
        <div><h3>{ui("Your SAT Progress")}</h3><div className="student-score-card__number">
          {total ?? <span className="student-score-placeholder">{ui("No score yet")}</span>}
          {scoreChange !== null && <span className="student-score-delta" data-positive={scoreChange >= 0}>{scoreChange > 0 ? "+" : ""}{scoreChange}</span>}
        </div><p>{total === null ? ui("Log a test result to see how close you are to your goal.") : ui("Latest recorded SAT result")}</p></div>
        <div className="student-score-card__target"><small>{ui("Target")}</small><strong>{data.target}</strong></div>
      </div>
      {total !== null && <progress value={scoreProgress} max={100} aria-label={`${scoreProgress}% of target score`} />}
      {targetDate && targetDate >= localDateKey() && (
        <p className="student-exam-date"><CalendarDays size={16} aria-hidden /> {ui("Planned SAT")}
          <time dateTime={targetDate}>{new Date(targetDate + "T12:00:00").toLocaleDateString("en", {month:"short", day:"numeric", year:"numeric"})}</time>
        </p>
      )}
      <div className="student-score-actions">
        <button type="button" className="student-score-card__link" onClick={() => navigate("settings")}>
          <Target size={16} aria-hidden /> {total === null ? ui("Set your SAT goal") : ui("Edit SAT goal")}
        </button>
        <button type="button" className="student-score-card__link" onClick={() => navigate(total === null ? "add-test" : "history")}>{total === null ? ui("Record a test") : ui("View score history")} <ArrowRight size={15}/></button>
      </div>
    </section>,
    progress: <section className="dash-panel student-overall-progress" aria-label={ui("Overall progress")}>
      <div className="dash-panel__head"><div><h3>{ui("Overall Progress")}</h3><p>{ui("Study plan completion and recorded practice accuracy")}</p></div></div>
      <div className="student-overall-progress__body">
        <div className="student-progress-ring" style={{"--student-task-progress": `${taskProgress}%`} as CSSProperties} role="img" aria-label={`${taskProgress}% of study tasks completed`}>
          <div><strong>{taskProgress}%</strong><small>{ui("Study plan")}<br />{ui("complete")}</small></div>
        </div>
        <div className="student-subject-progress">
          {subjectProgress.map(({label, value, Icon}) => (
            <div className="student-subject-row" key={label}>
              <span className="student-subject-row__icon"><Icon size={21} aria-hidden="true"/></span>
              <div><div className="student-subject-row__label"><strong>{ui(label)}</strong><span>{value === null ? "—" : `${value}%`}</span></div>
                <progress value={value ?? 0} max={100} aria-label={value === null ? `${ui(label)}: no recorded practice` : `${ui(label)}: ${value}% practice accuracy`} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>,
    quickActions: <section className="dash-panel student-quick-actions" aria-label={ui("Quick actions")}>
      <div className="dash-panel__head"><div><h3>{ui("Quick Actions")}</h3></div></div>
      <div className="student-quick-actions__grid">
        <button type="button" onClick={() => navigate("exams")}><FileCheck2 size={25}/><span>{snapshot.hasActiveExam ? ui("Resume Exam") : ui("Take a Practice Test")}</span><ArrowRight size={17}/></button>
        <button type="button" onClick={() => navigate("plan")}><ClipboardList size={25}/><span>{ui("Continue Study Plan")}</span><ArrowRight size={17}/></button>
        <button type="button" onClick={() => navigate("concepts")}><PlayCircle size={25}/><span>{ui("Continue Learning")}</span><ArrowRight size={17}/></button>
      </div>
    </section>,
    focus: <section className="hybrid-student-hero" aria-label={ui("Your personalized learning journey")}>
      <div className="hybrid-student-hero__copy">
        {!dynamic && <div className="student-focus-label"><Sparkles size={16} aria-hidden="true" />{ui("Personalized study")}</div>}
        <h3>{ui("Your next focus")}</h3>
        <p>{needsSkillBaseline
          ? `Start with ${DIAGNOSTIC_QUESTION_COUNT} Reading & Writing and Math questions. ${data.tests.length ? "Use your previous score as a starting point and see which skills need practice." : "Your results will help you choose what to practice first."}`
          : weakest
          ? `${weakest} has the most recorded mistakes${focusMistakes ? " (" + focusMistakes + ")" : ""}. Try a focused practice set, then review your answers.`
          : ui("Complete a practice set to see which skills may need more attention.")}</p>
        <div className="hybrid-student-hero__actions">
          {needsSkillBaseline ? <>
            <button className="btn hybrid-white-btn" type="button" disabled={practiceBusy} onClick={openDiagnostic}>
              {ui("Start SAT diagnostic")} <ArrowRight size={16}/>
            </button>
            <button className="btn hybrid-outline-btn" type="button" onClick={() => navigate("plan")}>
              {ui("Review your study plan")} <ClipboardList size={15}/>
            </button>
          </> : <>
            <button className="btn hybrid-white-btn" type="button" onClick={() => weakest ? focusPractice(weakest) : navigate("practice")}>
              {weakest ? ui("Set up focused practice") : ui("Open practice")} <ArrowRight size={16}/>
            </button>
            <button className="btn hybrid-outline-btn" type="button" onClick={() => openTutor("studio")}>
              {ui("Open AI Study Tutor")} <MessageCircle size={15}/>
            </button>
          </>}
        </div>
      </div>
      <div className="student-weekly-progress">
        <div className="hybrid-student-hero__ring" role="img"
          style={{"--hybrid-week-progress": `${weeklyProgress}%`} as CSSProperties}
          aria-label={`${weeklyProgress} percent of weekly practice goal completed`}>
          <span><strong>{weeklyProgress}%</strong><small>{ui("Weekly goal")}</small></span>
        </div>
        <span>{snapshot.weekMinutes} {ui("of")} {weeklyTarget} {ui("min")}</span>
      </div>
    </section>,
    studyPlan: <div className="dash-grid hybrid-student-top-panels">
      <DashboardPanel title={ui("Today's study plan")}
        action={<button type="button" className="btn ghost small" onClick={() => navigate("daily")}>
          <ClipboardList size={15}/> {ui("View suggested session")}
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
            <strong>{data.tasks.length ? ui("No tasks due today.") : ui("Build your first study plan")}</strong>
            <p>{data.tasks.length ? ui("Use your study calendar to schedule your next session.") : ui("Choose study times, then preview your week before adding tasks to Calendar.")}</p>
          </div>}
        </div>
        <div className="hybrid-task-footer">
          {data.tasks.length > 0 && <span>{completedTasks}/{data.tasks.length} {ui("total study tasks completed")}</span>}
          <button className="btn ghost small" type="button" onClick={() => navigate("plan")}>
            {ui("Open study planner")} <ArrowRight size={14}/>
          </button>
        </div>
      </DashboardPanel>
      <DashboardPanel title={ui("Skill performance")}
        action={<button className="btn ghost small" type="button" onClick={() => navigate("insights")}>
          {ui("View all insights")}
        </button>}>
        {focusAreas.length ? <div className="hybrid-focus-bars">
          {focusAreas.map(({category,percent,seen}) => (
            <div className="hybrid-focus-bar" key={category}>
              <div><span>{ui(category)}</span><strong>{percent}%</strong></div>
              <progress max={100} value={percent} aria-label={`${ui(category)}: ${percent}% correct from ${seen} attempted questions`}/>
            </div>
          ))}
        </div> : <div className="hybrid-dashboard-empty">
          <Target size={22} aria-hidden="true"/>
          <strong>{ui("Your skill profile starts here.")}</strong>
          <p>{ui("Complete questions to see topic-level accuracy based on your own answers.")}</p>
          <button type="button" className="btn ghost small" onClick={() => navigate("practice")}>
            {ui("Start a practice set")} <ArrowRight size={14}/>
          </button>
        </div>}
        {focusAreas.length > 0 && recommendation?.detail && <div className="hybrid-focus-suggestion">
          <Sparkles size={16} aria-hidden="true"/>
          <p>{recommendation.detail}</p>
        </div>}
      </DashboardPanel>
    </div>,
    activity: needsBaseline && !activeDays && !pendingTasks ? null : <div className="dash-stats hybrid-metric-row">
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
    </div>,
    performance: needsBaseline && !activeDays ? null : <div className="dash-grid dash-grid--wide student-performance-grid">
      <DashboardPanel title={ui("Your Performance")} detail="Results from saved practice tests"
        action={<button type="button" className="btn ghost small" onClick={() => navigate("history")}>
          {ui("View history")} <ArrowRight size={14}/>
        </button>}>
        <ScoreChart tests={tests} onAdd={() => navigate("add-test")}/>
      </DashboardPanel>
      <DashboardPanel title={ui("Study activity this week")} detail="Minutes logged during completed study activities">
        <div className="dash-week" role="img" aria-label={snapshot.week.map(day=>`${day.day}: ${day.minutes} minutes`).join("; ")}>
          {snapshot.week.map(day => <div className="dash-week__day" key={day.day}>
            <div className="dash-week__column">
              <span style={{height:`${Math.min(100,day.minutes / Math.max(snapshot.goalMinutes,...snapshot.week.map(d=>d.minutes),1)*100)}%`}}/>
            </div>
            <small>{new Date(day.day+"T12:00:00Z").toLocaleDateString("en",{weekday:"short",timeZone:"UTC"}).slice(0,2)}</small>
          </div>)}
        </div>
        <div className="dash-week__summary">
          <strong>{snapshot.weekMinutes} {ui("min")}</strong>
          <span>{activeDays} {ui("active")} {activeDays === 1 ? ui("day") : ui("days")} · {weeklyTarget} {ui("min weekly goal")}</span>
        </div>
        <button type="button" className="btn ghost small" onClick={() => navigate("calendar")}>
          <CalendarDays size={15}/> {ui("Open study calendar")}
        </button>
      </DashboardPanel>
    </div>,
    classrooms: <StudentClassroomActions navigate={navigate} openClassroom={openClassroom}/>,
    classroomResults: <StudentResultsPanel openClassroom={openClassroom}/>,
    recentResults: needsBaseline ? null : <div className="dash-grid">
      <DashboardPanel title={ui("Recent SAT results")}
        action={<button type="button" className="btn ghost small" onClick={() => navigate("add-test")}>{ui("Record a test")} <ArrowRight size={14}/></button>}>
        <TestsTable tests={[...tests].reverse().slice(0,4)} compact/>
      </DashboardPanel>
      <DashboardPanel title={ui("Reading & Writing insights")}
        detail="Mistakes recorded in your completed work">
        <MistakeChart totals={totals ?? {}}/>
      </DashboardPanel>
    </div>,
  };

  const standardOrder = dynamic ? dynamicOrder : aiOrder;
  const priority = dashboardLayout === "study" ? ["studyPlan", "focus", "quickActions"]
    : dashboardLayout === "progress" ? ["score", "progress", "performance"] : [];
  const sectionOrder = priority.length
    ? [
        ...standardOrder.filter(section => section === "heading"),
        ...standardOrder.filter(section => priority.includes(section)).sort((a, b) => priority.indexOf(a) - priority.indexOf(b)),
        ...standardOrder.filter(section => section !== "heading" && !priority.includes(section)),
      ]
    : standardOrder;

  return (
    <div className="dash-page dash-page--student hybrid-student-dashboard" data-dashboard-layout={dashboardLayout}>
      {sectionOrder.map(section => (
        <Fragment key={section}>{sections[section]}</Fragment>
      ))}
    </div>
  );
}
