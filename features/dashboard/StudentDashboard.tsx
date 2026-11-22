"use client";

import {
  ArrowRight, BookOpen, CalendarDays, ChartNoAxesCombined, ClipboardList,
  FileCheck2, MessageCircle, Sparkles, Target, Timer, TrendingUp, Users,
} from "lucide-react";
import type { CSSProperties } from "react";
import { DashboardPanel } from "./components/DashboardPanel";
import { DashboardStat } from "./components/DashboardStat";
import { DashboardWorkflow } from "./components/DashboardWorkflow";
import { StudentWorkflowHub } from "@/components/organisms/StudentWorkflowHub";
import { StudentClassroomActions } from "./StudentClassroomActions";
import { StudentResultsPanel } from "./StudentResultsPanel";
import { ScoreChart, TestsTable, MistakeChart } from "@/features/studio/Charts";
import { buildDashboardSnapshot } from "@/lib/domain/dashboard-snapshot";
import { localDateKey } from "@/lib/domain/study";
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
}: StudioViewProps) {
  const snapshot = buildDashboardSnapshot(data, localDateKey());
  const firstName = (accountName || data.name).trim().split(/\s+/)[0] || "Student";
  const practiceAccuracy = accuracy(data);
  const solved = data.practices.reduce((sum, session) => sum + session.total, 0);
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
  const tasks = [...data.tasks]
    .sort((a,b) => Number(a.done) - Number(b.done)
      || (a.scheduledFor || "9999").localeCompare(b.scheduledFor || "9999"))
    .slice(0,4);

  return <div className="dash-page dash-page--student hybrid-student-dashboard">
    <header className="hybrid-student-welcome">
      <div>
        <h2>Welcome back, {firstName} <span aria-hidden="true">✨</span></h2>
        <p>Here is what matters today. Keep your SAT progress moving.</p>
      </div>
      <button className="btn primary" type="button" onClick={() => navigate("exams")}>
        <FileCheck2 size={16} /> {snapshot.hasActiveExam ? "Resume exam" : "Launch exam"}
      </button>
    </header>

    <section className="hybrid-student-hero" aria-label="Your personalized learning journey">
      <div className="hybrid-student-hero__copy">
        <span>YOUR PERSONALIZED LEARNING JOURNEY</span>
        <h3>Build confidence, one<br/>strong session at a time.</h3>
        <p>{weakest
          ? `Your next focus: ${weakest}. Review, practice and measure real improvement.`
          : "Start with targeted practice. Your learning focus will grow from your actual results."}</p>
        <div className="hybrid-student-hero__actions">
          <button className="btn hybrid-white-btn" type="button" onClick={() => navigate("practice")}>
            Continue practice <ArrowRight size={16}/>
          </button>
          <button className="btn hybrid-outline-btn" type="button" onClick={() => openTutor("studio")}>
            Ask your AI Tutor <MessageCircle size={15}/>
          </button>
        </div>
      </div>
      <div className="hybrid-student-hero__ring"
        style={{"--hybrid-week-progress": `${weeklyProgress}%`} as CSSProperties}
        aria-label={`${weeklyProgress} percent of weekly practice goal completed`}>
        <span><strong>{weeklyProgress}%</strong><small>Weekly goal</small></span>
      </div>
    </section>

    <div className="dash-stats hybrid-metric-row">
      <DashboardStat tone="blue" icon={<TrendingUp size={20}/>}
        label="Active days" value={activeDays}
        detail="Studied in the last 7 days"/>
      <DashboardStat tone="lime" icon={<BookOpen size={20}/>}
        label="Questions solved" value={solved}
        detail={`${data.practices.length} saved practice sessions`}/>
      <DashboardStat tone="violet" icon={<Target size={20}/>}
        label="Practice accuracy" value={practiceAccuracy === null ? "—" : `${practiceAccuracy}%`}
        detail={practiceAccuracy === null ? "Complete practice to begin" : "From your recorded attempts"}/>
      <DashboardStat tone="amber" icon={<CalendarDays size={20}/>}
        label="Study tasks" value={pendingTasks}
        detail="Not yet completed"/>
    </div>

    <div className="dash-grid hybrid-student-top-panels">
      <DashboardPanel title="Your learning focus"
        action={<button className="btn ghost small" type="button" onClick={() => navigate("insights")}>
          View analytics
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
          <strong>Your skill map starts with practice.</strong>
          <p>Complete questions to reveal accuracy by topic, without estimated or invented percentages.</p>
          <button type="button" className="btn ghost small" onClick={() => navigate("practice")}>
            Start practice <ArrowRight size={14}/>
          </button>
        </div>}
        <div className="hybrid-focus-suggestion">
          <Sparkles size={16} aria-hidden="true"/>
          <p>{recommendation?.detail || "Your next practice result will help refine this recommendation."}</p>
        </div>
      </DashboardPanel>
      <DashboardPanel title="Today's study plan"
        action={<button type="button" className="btn ghost small" onClick={() => navigate("plan")}>
          <ClipboardList size={15}/> Add task
        </button>}>
        <div className="hybrid-task-list">
          {tasks.length ? tasks.map(task => (
            <label key={task.id} className={`hybrid-task-row ${task.done ? "is-done" : ""}`}>
              <input type="checkbox" checked={task.done}
                onChange={event => toggleTask(task.id, event.target.checked)}/>
              <span><strong>{task.title}</strong>
                <small>{task.category}{task.scheduledFor ? ` · ${task.scheduledFor}` : ""}</small>
              </span>
              <em>{task.done ? "Done" : "Planned"}</em>
            </label>
          )) : <div className="hybrid-dashboard-empty">
            <CalendarDays size={22} aria-hidden="true"/>
            <strong>Nothing on the planner yet.</strong>
            <p>Add your next learning task to organize a real study session.</p>
          </div>}
        </div>
        <div className="hybrid-task-footer">
          <span>{data.tasks.filter(task => task.done).length}/{data.tasks.length} activities complete</span>
          <button className="btn ghost small" type="button" onClick={() => navigate("plan")}>
            Open planner <ArrowRight size={14}/>
          </button>
        </div>
      </DashboardPanel>
    </div>

    <div className="hybrid-quick-links">
      <article>
        <div className="hybrid-quick-links__icon"><FileCheck2 size={22}/></div>
        <h3>SAT exam simulator</h3>
        <p>Practice the Digital SAT structure in a dedicated, distraction-reduced examination screen.</p>
        <button className="btn hybrid-soft-btn" type="button" onClick={() => navigate("exams")}>
          Choose an exam <ArrowRight size={14}/>
        </button>
      </article>
      <article>
        <div className="hybrid-quick-links__icon is-teal"><Target size={22}/></div>
        <h3>Mistake-to-Mastery</h3>
        <p>Understand incorrect answers, revisit the skill and test your improvement.</p>
        <button className="btn hybrid-soft-btn" type="button" onClick={() => navigate("mistakes")}>
          Review mistakes <ArrowRight size={14}/>
        </button>
      </article>
      <article>
        <div className="hybrid-quick-links__icon is-amber"><Users size={22}/></div>
        <h3>Classroom learning</h3>
        <p>Manage approved classes, assignments, lessons and feedback from your teachers.</p>
        <button className="btn hybrid-soft-btn" type="button" onClick={() => navigate("classrooms")}>
          My classrooms <ArrowRight size={14}/>
        </button>
      </article>
    </div>

    <StudentWorkflowHub data={data} navigate={navigate}/>

    <DashboardPanel title="Your SAT workflow"
      detail="Practice, review and plan with your real saved work">
      <DashboardWorkflow steps={[
        {id:"practice",title:"Build accuracy with focused practice",
          description:"Choose a Reading & Writing or Math skill and work at your own pace.",
          context:`${data.practices.length} saved practice session(s)`,
          actionLabel:"Open practice",onAction:()=>navigate("practice")},
        {id:"exam",title:"Measure progress in SAT Exams",
          description:"Start or resume a timed practice exam with server-verified answers.",
          context:"Original SAT-style practice",
          actionLabel:"Open SAT Exams",onAction:()=>navigate("exams")},
        {id:"review",title:"Use mistakes to choose the next step",
          description:"Review errors and build your upcoming study plan.",
          context:weakest ? `Current focus: ${weakest}` : "Complete practice to identify your next focus",
          actionLabel:"Review mistakes",onAction:()=>navigate("mistakes")},
      ]}/>
    </DashboardPanel>

    <div className="dash-grid dash-grid--wide">
      <DashboardPanel title="Score progression" detail="Results from saved practice tests"
        action={<button type="button" className="btn ghost small" onClick={() => navigate("history")}>
          History <ArrowRight size={14}/>
        </button>}>
        <ScoreChart tests={tests} onAdd={() => navigate("add-test")}/>
      </DashboardPanel>
      <DashboardPanel title="This week" detail="Recorded study minutes—not a prediction">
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
          <span>{activeDays} active days · {snapshot.goalMinutes} min daily goal</span>
        </div>
        <button type="button" className="btn ghost small" onClick={() => navigate("calendar")}>
          <CalendarDays size={15}/> Open calendar
        </button>
      </DashboardPanel>
    </div>

    <StudentClassroomActions navigate={navigate} openClassroom={openClassroom}/>
    <StudentResultsPanel openClassroom={openClassroom}/>

    <div className="dash-grid">
      <DashboardPanel title="Recent SAT results"
        action={<button type="button" className="btn ghost small" onClick={() => navigate("add-test")}>Log test <ArrowRight size={14}/></button>}>
        <TestsTable tests={[...tests].reverse().slice(0,4)} compact/>
      </DashboardPanel>
      <DashboardPanel title="Reading & Writing insights"
        detail="Observed mistakes from your own work">
        <MistakeChart totals={totals ?? {}}/>
      </DashboardPanel>
    </div>
  </div>;
}
