"use client";

import { displayDate } from "@/lib/client/format";
import {
  ArrowRight, BookOpen, Bookmark, CalendarDays,
  FileCheck2, MessageCircle, Sparkles, Target, TrendingUp, Calculator,
  ChevronRight, Library, RotateCcw, CheckCircle2,
} from "lucide-react";
import { Fragment, useMemo, useState, type CSSProperties } from "react";
import { useDynamicPage } from "@/features/dynamic/DynamicPage";
import { DashboardPanel } from "./components/DashboardPanel";
import { DashboardStat } from "./components/DashboardStat";
import { StudentClassroomActions } from "./StudentClassroomActions";
import { StudentResultsPanel } from "./StudentResultsPanel";
import { ScoreChart, TestsTable, MistakeChart } from "@/features/studio/Charts";
import { buildDashboardSnapshot } from "@/lib/domain/dashboard-snapshot";
import { todaysStudyTasks } from "@/lib/domain/dashboard-tasks";
import { localDateKey, studyPreferences } from "@/lib/domain/study";
import { DIAGNOSTIC_QUESTION_COUNT, latestDiagnostic } from "@/lib/domain/diagnostic";
import { accuracy, sumScore, RW_CATEGORIES, MATH_CATEGORIES } from "@/lib/core";
import { SlopeIllustration, StudentTrend, WeeklyGoal } from "./StudentVisuals";
import "./student-overview.css";
import { StudentCards } from "./StudentCards";
import type { useStudentAppearance } from "@/features/studio/appearance/useStudentAppearance";
import type { StudioViewProps } from "@/features/studio/useStudioController";

import { Overview } from "./components/Overview";
import { overviewOrder } from "@/lib/domain/overview";

/**
 * The approved Hybrid student overview, connected to live student-owned data.
 * Unlike the static prototype, this intentionally never invents streaks,
 * scores, target progress, solved questions or classroom memberships.
 */
export function StudentDashboard({
  data, navigate, tests, total, weakest, totals, accountId,
  recommendation, focusPractice, openClassroom, toggleTask, openTutor, cloudConflict,
  openDiagnostic, resumePractice, openReview, openPlanSetup, settings, practiceBusy, examHistoryLoading, examHistoryError,
}: StudioViewProps & {
  settings: ReturnType<typeof useStudentAppearance>;
  openPlanSetup: () => void;

}) {
  const dynamic = useDynamicPage();
  const {access, appearance:{dashboard:dashboardLayout}} = settings;
  const today = localDateKey();
  const snapshot = useMemo(() => buildDashboardSnapshot(data, today), [data, today]);
  const practiceAccuracy = accuracy(data);
  const correctAnswers = data.practices.reduce((sum, session) => sum + session.correct, 0);
  const activeDays = snapshot.activeDays;
  const pendingTasks = data.tasks.filter(task => !task.done).length;
  const {targetDate, weekdayMinutes} = studyPreferences(data);
  const weeklyTarget = weekdayMinutes.reduce((sum, minutes) => sum + minutes, 0);
  const focusAreas = Object.entries(totals ?? {})
    .filter(([, values]) => values.seen > 0)
    .map(([category, values]) => ({
      category, seen: values.seen,
      percent: Math.round(100 * values.right / Math.max(1, values.seen)),
    }))
    .sort((a,b) => b.seen - a.seen || a.category.localeCompare(b.category, "en-US"))
    .slice(0,4);
  const tasks = todaysStudyTasks(data.tasks, today, data.tasks.length);
  const [showAll, showTasks] = useState(false);
  const todayTasks = tasks.filter(({task}) => task.scheduledFor === today);
  const doneToday = todayTasks.filter(({task}) => task.done).length;
  const completedTasks = data.tasks.filter(task => task.done).length;
  const taskProgress = data.tasks.length ? Math.round(completedTasks / data.tasks.length * 100) : 0;
  const previous = tests.at(-2);
  const scoreChange = total !== null && previous ? total - sumScore(previous) : null;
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
  const diagnostic = latestDiagnostic(data.practices);
  const canPractice = access?.features["practice.sets"].allowed;
  const canPlan = access?.features["study.adaptive"].allowed;
  const resume = Boolean(data.activePractice);
  function continuePractice() {
    navigate("practice");
    void resumePractice();
  }
  const diagnosticActive = data.activePractice?.kind === "diagnostic";
  const baselineLabel = diagnostic
    ? `Diagnostic · ${diagnostic.correct} of ${diagnostic.total} correct`
    : data.practices.length || data.mockExams?.length ? "Question results recorded"
    : diagnosticActive ? "Diagnostic in progress" : "Optional diagnostic";

  const { sections: sectionOrder, customized } = overviewOrder(dynamic, dashboardLayout,
    access?.features["personalization.dashboard"].allowed ? access.preferences.values.dashboardLayout : undefined);
  const standard = dashboardLayout === "default" && !customized;
  const exam = snapshot.hasActiveExam;
  const practice = data.activePractice;
  const focusTitle = exam ? "Finish your SAT exam" : practice
    ? diagnosticActive ? "SAT diagnostic" : practice.category === "all" ? "Practice in progress" : practice.category
    : canPractice === false ? "Plan your study week"
    : needsSkillBaseline ? "SAT diagnostic" : weakest ?? "Mixed practice";
  const focusDetail = exam ? "Your timed exam is in progress." : practice
    ? `Question ${practice.index+1} of ${practice.questionIds.length} · ${practice.timerMinutes ? practice.timerMinutes+" min timer" : "Untimed"}`
    : canPractice === false ? "Check your plan to see available practice tools."
    : needsSkillBaseline ? `${DIAGNOSTIC_QUESTION_COUNT} questions · About ${Math.ceil(DIAGNOSTIC_QUESTION_COUNT*1.5)} min`
    : "Up to 8 questions · About 12 min";
  const sections = {
    heading: null,
    score: <section className="student-score-card ov-card" aria-label="Your SAT progress">
      <header className="study-card-heading">
        <h3>Score progress</h3>
        <button type="button" onClick={() => navigate(total === null ? "add-test" : "history")}>{total === null ? "Record a test" : "History"} <ChevronRight size={16}/></button>
      </header>
      <div className="study-score-total">
        <strong>{total?.toLocaleString("en-US") ?? "No score yet"}</strong>
        {scoreChange !== null && <span data-change={Math.sign(scoreChange)}>{scoreChange > 0 ? "↑ " : scoreChange < 0 ? "↓ " : ""}{Math.abs(scoreChange)} pts</span>}
        <button type="button" onClick={() => navigate("settings")} title={total === null ? "Set your SAT goal" : "Edit SAT goal"}>
          {total === null ? "Set your SAT goal" : "Goal"} {data.target.toLocaleString("en-US")}
        </button>
      </div>
      {total === null ? <p>Log your Reading &amp; Writing and Math scores to start tracking your progress.</p> : <StudentTrend tests={tests}/>}
      {targetDate && targetDate >= today && (
        <p className="student-exam-date"><CalendarDays size={16} aria-hidden /> Planned SAT
          <time dateTime={targetDate}>{displayDate(targetDate)}</time>
        </p>
      )}
    </section>,
    progress: <section className="dash-panel student-overall-progress" aria-label="Overall progress">
      <div className="dash-panel__head"><div><h3>Overall Progress</h3><p>Study tasks and accuracy across practice and exams</p></div></div>
      <div className="student-overall-progress__body">
        <div className="student-progress-ring" style={{"--student-task-progress": `${taskProgress}%`} as CSSProperties} role="img" aria-label={data.tasks.length ? `${taskProgress}% of study tasks completed` : "No study tasks"}>
          <div><strong>{data.tasks.length ? taskProgress + "%" : "—"}</strong><small>{data.tasks.length ? "Tasks done" : "No tasks"}</small></div>
        </div>
        <div className="student-subject-progress">
          {subjectProgress.map(({label, value, Icon}) => (
            <div className="student-subject-row" key={label}>
              <span className="student-subject-row__icon"><Icon size={21} aria-hidden="true"/></span>
              <div><div className="student-subject-row__label"><strong>{label}</strong><span>{value === null ? "—" : `${value}%`}</span></div>
                <progress value={value ?? 0} max={100} aria-label={value === null ? `${label}: no recorded practice` : `${label}: ${value}% accuracy`} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>,
    quickActions: <section className="student-quick-actions" aria-label="Quick actions">
      <h3>Quick actions</h3>
      <div className="study-shortcuts">
        <button type="button" aria-label="Open Question Bank" onClick={() => navigate("question-bank")}><Library size={19}/>Question Bank</button>
        <button type="button" aria-label={exam ? "Resume exam" : "SAT Exams library"} onClick={() => navigate("exams")}><FileCheck2 size={19}/>{exam ? "Resume exam" : "SAT Exams"}</button>
        <button type="button" onClick={() => navigate("mistakes")}><RotateCcw size={19}/>Mistake review</button>
        <button type="button" aria-label="Review saved questions" onClick={() => navigate("bookmarks")}><Bookmark size={19}/>Saved questions</button>
      </div>
    </section>,
    focus: <section className="hybrid-student-hero study-focus" aria-label="Your personalized learning journey">
      <div className="study-focus-copy">
        <h3>Your next focus</h3>
        <strong>{focusTitle}</strong>
        <p>{focusDetail}</p>
        <div className="ov-actions">
          {exam ? <>
            <button type="button" className="btn primary" onClick={() => navigate("exams")}>Continue timed exam</button>
            <button type="button" className="study-link" onClick={() => navigate("daily")}>See other priorities</button>
          </> : <>
            {canPractice === false ?
              <button className="btn primary" type="button" onClick={() => navigate("billing")}>Check practice access</button> :
              <button className="btn primary" type="button" disabled={practiceBusy || !canPractice}
                onClick={resume ? continuePractice : needsSkillBaseline ? openDiagnostic : () => focusPractice(weakest ?? "Mixed practice", 8)}>
                {resume ? diagnosticActive ? "Continue diagnostic" : "Resume practice" : needsSkillBaseline ? "Start SAT diagnostic" : weakest ? "Set up focused practice" : "Start practice"} <ArrowRight size={16}/>
              </button>}
            {(needsSkillBaseline && !data.tasks.length) || canPractice === false ?
              <button className="study-link" type="button" onClick={canPlan ? openPlanSetup : () => navigate("plan")}>Review your study plan</button> :
              <button className="study-link" type="button" onClick={() => navigate("mistakes")}>View mistakes</button>}
          </>}
        </div>
      </div>
      {dynamic ? <SlopeIllustration/> : <WeeklyGoal minutes={snapshot.weekMinutes} target={weeklyTarget}/>}
    </section>,
    studyPlan: <section className="hybrid-student-top-panels ov-card">
        <header className="study-card-heading">
          <h3>Today’s plan</h3>
          <button type="button" onClick={() => navigate("daily")} title="View suggested session">
            {todayTasks.length ? `${doneToday} of ${todayTasks.length} done` : "Suggested session"} <ChevronRight size={16}/>
          </button>
        </header>
        {cloudConflict && tasks.length > 0 && <p className="notice">Resolve the save conflict before updating tasks.</p>}
        <div className="study-tasks">
          {tasks.length ? tasks.slice(0,showAll ? tasks.length : 3).map(({task, status}) => (
            <label key={task.id} className={`hybrid-task-row ${task.done ? "is-done" : ""}`}>
              <input type="checkbox" checked={task.done} disabled={Boolean(cloudConflict)}
                onChange={event => toggleTask(task.id, event.target.checked)}/>
              {task.done ? <CheckCircle2 aria-hidden size={20}/> : <Target aria-hidden size={20}/>}
              <span><strong>{task.title}</strong>
                <small>{task.category}{status==="Overdue" && task.scheduledFor ? ` · ${displayDate(task.scheduledFor)}` : ""}</small>
              </span>
              <em>{task.done ? "Done" : status === "Due today" && task.estimatedMinutes ? task.estimatedMinutes+" min" : status}</em>
            </label>
          )) : data.tasks.length ? <div className="hybrid-dashboard-empty">
            <CalendarDays size={22} aria-hidden="true"/>
            <strong>No tasks due today.</strong>
            <p>Add a task in Study Planner or try a suggested session.</p>
          </div> : <ol aria-label="First study plan checklist" className="student-first-plan">
            <li>
              <button type="button" className="btn ghost small" onClick={() => navigate("settings")}>
                Review goal · {data.target}{targetDate && " · " + displayDate(targetDate)}
              </button>
            </li>
            <li>{diagnostic?.review?.length ?
              <button type="button" className="btn ghost small" onClick={() => openReview(diagnostic)}>{baselineLabel} · Review answers</button>
              : <span>{canPractice === false && needsSkillBaseline ? "Check practice access for the diagnostic" : baselineLabel}</span>}
            </li>
            <li>
              <button type="button" className="btn ghost small" onClick={openPlanSetup}>
                {data.studyPreferences ? `Review availability · ${weeklyTarget} min/week` : "Set weekly availability"}
              </button>
            </li>
            <li>{canPlan ? "Preview your week and approve tasks." : "Add your first task in Study Planner."}</li>
          </ol>}
        </div>
        {tasks.length > 3 && <button type="button" className="study-link" aria-expanded={showAll}
          onClick={()=>showTasks(!showAll)}>{showAll ? "Show fewer tasks" : `Show all ${tasks.length} tasks`}</button>}
    </section>,
    activity: needsBaseline && !activeDays && !pendingTasks ? null : <div className="dash-stats hybrid-metric-row">
      <DashboardStat tone="blue" icon={<TrendingUp size={20}/>}
        label="Active days" value={activeDays}
        detail="Days with practice or exams in the last 7 days"/>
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
    performance: <div className="dash-grid student-performance-grid">
      {tests.length > 0 && <section className="study-section-trends ov-card">
        <h3>Score trends by section</h3>
        <ScoreChart tests={tests} onAdd={() => navigate("add-test")}/>
      </section>}
      <DashboardPanel title="Most practiced topics"
        action={<button className="btn ghost small" type="button" onClick={() => navigate("insights")}>
          View Analytics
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
        {focusAreas.length > 0 && recommendation?.detail && <div className="hybrid-focus-suggestion">
          <Sparkles size={16} aria-hidden="true"/>
          <p>{recommendation.detail}</p>
        </div>}
      </DashboardPanel>
      <DashboardPanel title="Last 7 days" detail="Minutes from completed practice sets and exams">
        <div className="dash-week" role="img" aria-label={snapshot.week.map(day=>`${displayDate(day.day)}: ${day.minutes} minutes`).join("; ")}>
          {snapshot.week.map(day => <div className="dash-week__day" key={day.day}>
            <div className="dash-week__column">
              <span style={{height:`${Math.min(100,day.minutes / Math.max(snapshot.goalMinutes,...snapshot.week.map(d=>d.minutes),1)*100)}%`}}/>
            </div>
            <small>{new Date(day.day+"T12:00:00Z").toLocaleDateString("en-US",{weekday:"short",timeZone:"UTC"}).slice(0,2)}</small>
          </div>)}
        </div>
        <div className="dash-week__summary">
          <strong>{snapshot.weekMinutes} min</strong>
          <span>{activeDays} active {activeDays === 1 ? "day" : "days"}{weeklyTarget > 0 && ` · ${weeklyTarget} min weekly goal`}</span>
        </div>
        <button type="button" className="btn ghost small" onClick={() => navigate("calendar")}>
          <CalendarDays size={15}/> Open study calendar
        </button>
      </DashboardPanel>
    </div>,
    classrooms: <StudentClassroomActions navigate={navigate} openClassroom={openClassroom}/>,
    classroomResults: <StudentResultsPanel openClassroom={openClassroom}/>,
    recentResults: needsBaseline ? null : <div className="dash-grid">
      <DashboardPanel title="Recent recorded scores"
        action={total !== null && <button type="button" className="btn ghost small" onClick={() => navigate("add-test")}>Record a test <ArrowRight size={14}/></button>}>
        <TestsTable tests={tests.slice(-4).reverse()} compact/>
      </DashboardPanel>
      <DashboardPanel title="Reading & Writing insights"
        detail="Mistakes recorded in your completed work">
        <MistakeChart totals={totals ?? {}}/>

      </DashboardPanel>
    </div>,
  };

  const insights = sectionOrder.filter(section => ["progress","activity","performance","recentResults"].includes(section) && sections[section]);
  const next = exam ? "exams" : resume && canPractice ? "practice" : tasks.some(({task}) => !task.done) ? "plan"
    : weakest && focusMistakes ? "mistakes" : canPractice ? "practice" : "plan";
  const suggestion = {
    exams: ["Resume exam", "Finish your timed exam before returning to study tools."],
    practice: ["Open practice", resume ? "Your unfinished set is saved. Return to the next question." :
      "Start a short practice set to find the skills worth reviewing."],
    mistakes: ["Open mistake log", `Review ${weakest} first. You have ${focusMistakes} recorded mistakes in this topic.`],
    plan: ["Open Study Planner", snapshot.taskDueCount ? `${snapshot.taskDueCount} ${snapshot.taskDueCount === 1 ? "task is" : "tasks are"} due today or overdue. Start with the earliest one.` : "Set a weekly goal and choose a time to study."],
  }[next];
  return (
    <Overview assistant={{
      scope: [accountId, exam, access?.features["ai.tutoring"].allowed].join(":"),
      tutorAccount: !exam && access?.features["ai.tutoring"].allowed ? accountId : null,
      insight: suggestion[1],
      action: { label: suggestion[0], onClick: next === "practice" && resume ? continuePractice : () => navigate(next) },
      prompts: exam ? [{label:"How do I resume?",answer:"Open Exams and continue your saved attempt. Study assistance is paused during the exam."}] : [
        { label: "How is my weekly progress?", answer: weeklyTarget
          ? `You logged ${snapshot.weekMinutes} of ${weeklyTarget} planned minutes in the last seven days. Review your calendar to adjust your next session.`
          : "Choose your weekly availability to track your study minutes against a goal.",
          action:{label:"Check study plan", onClick:()=>navigate("plan")} },
        { label: "Which mistakes should I review?", answer: weakest && focusMistakes
          ? `Start with ${weakest}. Try a missed question again and explain which step changed your answer.`
          : "Your mistake log collects missed questions from completed work. Look for a repeated pattern before choosing a new skill.",
          action:{ label:"View mistake log", onClick:()=>navigate("mistakes") } },
      ],
    }}>
      <div className="ov-stack">
      {!access && settings.error && <p className="notice" role="alert">{settings.error} <button type="button" className="btn ghost" disabled={settings.busy} onClick={()=>void settings.load()}>Retry access</button></p>}
      <header className="ov-title">
        <h2>Student overview</h2>
        <div className="ov-actions">
          {!sectionOrder.includes("quickActions") && <button type="button" className="btn ghost" onClick={()=>navigate("exams")}><FileCheck2 size={16}/>{exam ? "Resume exam" : "Browse exams"}</button>}
          <button type="button" className="btn ghost" onClick={()=>navigate("plan")}><CalendarDays size={16}/> My study plan</button>
        </div>
      </header>
      <div className="dash-page dash-page--student hybrid-student-dashboard" data-dashboard-layout={dashboardLayout}
        data-custom-order={customized || undefined}>
        {sectionOrder.filter(section => !standard || !insights.includes(section)).map(section => (
          <Fragment key={section}>{sections[section]}</Fragment>
        ))}
      </div>
      {standard && <details className="ov-card student-insights">
        <summary>Study activity, accuracy and score trends</summary>
        <div className="ov-stack">
          {insights.map(key=><Fragment key={key}>{sections[key]}</Fragment>)}
        </div>
      </details>}
      <div className="ov-actions student-tools">
        <button type="button" className="btn ghost" onClick={()=>navigate("concepts")}><BookOpen size={16}/>Continue learning</button>
        {!exam && access?.features["ai.tutoring"].allowed && <button type="button" className="btn ghost" onClick={()=>openTutor("study")}><MessageCircle size={16}/>Open AI Study Tutor</button>}
        {!sectionOrder.includes("quickActions") && <button type="button" className="btn ghost" onClick={()=>navigate("mistakes")}><RotateCcw size={16}/>Review mistakes</button>}
      </div>
      <StudentCards settings={settings} dynamic={dynamic}/>
      </div>
    </Overview>
  );
}
