"use client";

import { displayDate } from "@/lib/client/format";
import {
  ArrowRight, BookOpen, Bookmark, CalendarDays, ClipboardList,
  FileCheck2, MessageCircle, Sparkles, Target, TrendingUp, PlayCircle, Calculator,
} from "lucide-react";
import { Fragment, useMemo, type CSSProperties } from "react";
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
  data, navigate, tests, total, weakest, totals, accountName, accountId,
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
    .sort((a,b) => b.seen - a.seen || a.category.localeCompare(b.category, "en-US"))
    .slice(0,4);
  const tasks = todaysStudyTasks(data.tasks, today);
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

  const sections = {
    heading: <header className="hybrid-student-welcome">
      <div>
        <p className="student-welcome-eyebrow">Welcome back, {firstName}</p>
        <h2>Your SAT Journey</h2>
        <p>{snapshot.hasActiveExam ? "Your timed exam is still in progress." : tasks.length ? "Check today’s tasks or pick a skill to practice." : "Choose a skill or schedule your next study session."}</p>
      </div>
      <button className="btn primary" type="button" onClick={() => navigate("exams")}>
        <FileCheck2 size={16} /> {snapshot.hasActiveExam ? "Resume exam" : "Browse exams"}
      </button>
    </header>,
    score: <section className="student-score-card" aria-label="Your SAT progress">
      <div className="student-score-card__heading">
        <div><h3>Your SAT Progress</h3><div className="student-score-card__number">
          {total ?? <span className="student-score-placeholder">No score yet</span>}
          {scoreChange !== null && <span className="student-score-delta" data-positive={scoreChange >= 0}>{scoreChange > 0 ? "+" : ""}{scoreChange}</span>}
        </div><p>{total === null ? "Log a test result to see how close you are to your goal." : "Latest recorded SAT result"}</p></div>
        <div className="student-score-card__target"><small>Target</small><strong>{data.target}</strong></div>
      </div>
      {total !== null && <progress value={scoreProgress} max={100} aria-label={`${scoreProgress}% of target score`} />}
      {targetDate && targetDate >= today && (
        <p className="student-exam-date"><CalendarDays size={16} aria-hidden /> Planned SAT
          <time dateTime={targetDate}>{displayDate(targetDate)}</time>
        </p>
      )}
      <div className="student-score-actions">
        <button type="button" className="student-score-card__link" onClick={() => navigate("settings")}>
          <Target size={16} aria-hidden /> {total === null ? "Set your SAT goal" : "Edit SAT goal"}
        </button>
        <button type="button" className="student-score-card__link" onClick={() => navigate(total === null ? "add-test" : "history")}>{total === null ? "Record a test" : "View score history"} <ArrowRight size={15}/></button>
      </div>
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
    quickActions: <section className="dash-panel student-quick-actions" aria-label="Quick actions">
      <div className="dash-panel__head"><div><h3>Quick Actions</h3></div></div>
      <div className="student-quick-actions__grid">
        <button type="button" onClick={() => navigate("exams")}><FileCheck2 size={25}/><span>{snapshot.hasActiveExam ? "Resume Exam" : "Take a Practice Test"}</span><ArrowRight size={17}/></button>
        <button type="button" onClick={() => navigate("bookmarks")}><Bookmark size={25}/><span>Review saved questions</span><ArrowRight size={17}/></button>
        <button type="button" onClick={() => navigate("concepts")}><PlayCircle size={25}/><span>Continue Learning</span><ArrowRight size={17}/></button>
      </div>
    </section>,
    focus: <section className="hybrid-student-hero" aria-label="Your personalized learning journey">
      <div className="hybrid-student-hero__copy">
        {!dynamic && <div className="student-focus-label"><Sparkles size={16} aria-hidden="true" />Personalized study</div>}
        <h3>Your next focus</h3>
        <p>{snapshot.hasActiveExam ? "Finish your timed exam first. Your other study options will be here when you return." : resume ? "Your practice is saved. Pick up where you left off before starting another set." : needsSkillBaseline
          ? canPractice === false ? "Set your goals and choose study times. Check your plan to see which practice tools you can use."
          : `Start with ${DIAGNOSTIC_QUESTION_COUNT} Reading & Writing and Math questions. ${data.tests.length ? "Use your previous score as a starting point and see which skills need practice." : "Your results will help you choose what to practice first."}`
          : weakest
          ? `${weakest} has the most recorded mistakes${focusMistakes ? " (" + focusMistakes + ")" : ""}. Try a focused practice set, then review your answers.`
          : "Complete a practice set to see which skills may need more attention."}</p>
        <div className="hybrid-student-hero__actions">
          {snapshot.hasActiveExam ? <>
            <button className="btn hybrid-white-btn" onClick={() => navigate("exams")}>Continue timed exam</button>
            <button className="btn hybrid-outline-btn" onClick={() => navigate("daily")}>See other priorities</button>
          </> : needsSkillBaseline || resume ? <>
            {canPractice === false ?
              <button className="btn hybrid-white-btn" type="button" onClick={() => navigate("billing")}>Check practice access</button> :
              <button className="btn hybrid-white-btn" type="button" disabled={practiceBusy || !canPractice} onClick={resume ? continuePractice : openDiagnostic}>
                {resume ? diagnosticActive ? "Continue diagnostic" : "Resume practice" : "Start SAT diagnostic"} <ArrowRight size={16}/>
              </button>}
            <button className="btn hybrid-outline-btn" type="button" onClick={canPlan ? openPlanSetup : () => navigate("plan")}>
              Review your study plan <ClipboardList size={15}/>
            </button>
          </> : <>
            {canPractice === false ?
              <button className="btn hybrid-white-btn" type="button" onClick={() => navigate("billing")}>Check practice access</button> :
            <button className="btn hybrid-white-btn" type="button" onClick={() => weakest ? focusPractice(weakest) : navigate("practice")}>
              {weakest ? "Set up focused practice" : "Open practice"} <ArrowRight size={16}/>
            </button>}
            {access?.features["ai.tutoring"].allowed ?
              <button className="btn hybrid-outline-btn" type="button" onClick={() => openTutor("study")}>
                Open AI Study Tutor <MessageCircle size={15}/>
              </button> :
              <button className="btn hybrid-outline-btn" type="button" onClick={() => navigate("plan")}>Review your study plan</button>}
          </>}
        </div>
      </div>
      <div className="student-weekly-progress">
        <div className="hybrid-student-hero__ring" role="img"
          style={{"--hybrid-week-progress": `${weeklyProgress}%`} as CSSProperties}
          aria-label={weeklyTarget ? `${weeklyProgress} percent of your practice goal for the last 7 days` : "No weekly goal set"}>
          <span><strong>{weeklyTarget ? weeklyProgress + "%" : "—"}</strong><small>Weekly goal</small></span>
        </div>
        <span>{weeklyTarget ? `${snapshot.weekMinutes} of ${weeklyTarget} min` : `${snapshot.weekMinutes} min in 7 days`}</span>
      </div>
    </section>,
    studyPlan: <div className="dash-grid hybrid-student-top-panels">
      <DashboardPanel title="Today's study plan"
        action={<button type="button" className="btn ghost small" onClick={() => navigate("daily")}>
          <ClipboardList size={15}/> View suggested session
        </button>}>
        {cloudConflict && tasks.length > 0 && <p className="notice">Resolve the save conflict before updating tasks.</p>}
        <div className="hybrid-task-list">
          {tasks.length ? tasks.map(({task, status}) => (
            <label key={task.id} className={`hybrid-task-row ${task.done ? "is-done" : ""}`}>
              <input type="checkbox" checked={task.done} disabled={Boolean(cloudConflict)}
                onChange={event => toggleTask(task.id, event.target.checked)}/>
              <span><strong>{task.title}</strong>
                <small>{task.category}{task.scheduledFor ? ` · ${displayDate(task.scheduledFor)}` : ""}</small>
              </span>
              <em>{status}</em>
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
        <div className="hybrid-task-footer">
          {snapshot.taskDueCount > 0 && <span>{snapshot.taskDueCount} due today or overdue</span>}
          <button className="btn ghost small" type="button" onClick={() => navigate("plan")}>
            Open Study Planner <ArrowRight size={14}/>
          </button>
        </div>
      </DashboardPanel>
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
    </div>,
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
    performance: needsBaseline && !activeDays ? null : <div className="dash-grid dash-grid--wide student-performance-grid">
      <DashboardPanel title="Score trend" detail="SAT scores you recorded"
        action={<button type="button" className="btn ghost small" onClick={() => navigate("history")}>
          View history <ArrowRight size={14}/>
        </button>}>
        <ScoreChart tests={tests} onAdd={() => navigate("add-test")}/>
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
        <button className="btn ghost small" type="button" onClick={() => navigate("mistakes")}>Review mistakes <ArrowRight size={14}/></button>
      </DashboardPanel>
    </div>,
  };

  const { sections: sectionOrder, customized } = overviewOrder(dynamic, dashboardLayout,
    access?.features["personalization.dashboard"].allowed ? access.preferences.values.dashboardLayout : undefined);
  const exam = snapshot.hasActiveExam;
  const next = exam ? "exams" : resume && canPractice ? "practice" : tasks.some(({task}) => !task.done) ? "plan"
    : weakest && focusMistakes ? "mistakes" : canPractice ? "practice" : "plan";
  const suggestion = {
    exams: ["Resume exam", "Finish your timed exam before returning to study tools."],
    practice: ["Open practice", resume ? "Your unfinished set is saved. Return to the next question." :
      "Start a short practice set to find the skills worth reviewing."],
    mistakes: ["Review mistakes", `Review ${weakest} first. You have ${focusMistakes} recorded mistakes in this topic.`],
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
      {!access && settings.error && <p className="notice" role="alert">{settings.error} <button type="button" className="btn ghost" disabled={settings.busy} onClick={()=>void settings.load()}>Retry access</button></p>}
      <div className="dash-page dash-page--student hybrid-student-dashboard" data-dashboard-layout={dashboardLayout}
        data-custom-order={customized || undefined}>
        {sectionOrder.map(section => (
          <Fragment key={section}>{sections[section]}</Fragment>
        ))}
      </div>
      <StudentCards settings={settings} dynamic={dynamic}/>
    </Overview>
  );
}
