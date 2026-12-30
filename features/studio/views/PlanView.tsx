"use client";

import type { EntitlementDecision } from "@/lib/domain/entitlements";
import { DateInput } from "@/components/molecules/DateInput";
import { OverviewAI } from "@/features/dashboard/components/Overview";
import { useContext, useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, CalendarClock, CalendarDays, ChevronDown, Clock3, ListChecks, Plus, Trash2 } from "lucide-react";
import { RW_CATEGORIES, type StudyTask } from "@/lib/core";
import { STUDY_TOPICS } from "../model";
import { spacedReviewSchedule } from "@/lib/domain/revision";
import { ScorePlannerPanel } from "@/features/study/ScorePlannerPanel";
import { ReadinessMapPanel } from "@/features/study/ReadinessMapPanel";
import { AdaptiveStudyPlanPanel } from "@/features/study/AdaptiveStudyPlanPanel";
import { CourseworkList } from "@/features/study/CourseworkList";
import { useStudyCommitments } from "@/features/study/useStudyCommitments";
import { StudySchedule, MissedSessions, StudyAction } from "@/features/study/StudySchedule";
import { duplicateTask, insertStudyTask } from "@/lib/domain/study-recovery";
import { useStudyCalendar } from "@/features/study/useStudyCalendar";
import { commitmentDate, commitmentOccursOnDate } from "@/lib/domain/study-commitments";
import { isDateKey, localDateKey, practiceMinutesOnDate, studyPreferences } from "@/lib/domain/study";
import { displayDate } from "@/lib/client/format";
import type { StudioViewProps } from "../useStudioController";

type TaskFilter = "day" | "upcoming" | "overdue" | "unscheduled" | "completed" | "all";
const dateAt = (day: string) => new Date(day + "T12:00:00");
const shiftDay = (day: string, offset: number) => {
  const date = dateAt(day);
  date.setDate(date.getDate() + offset);
  return localDateKey(date);
};
const minutesFor = (tasks: readonly StudyTask[]) => tasks.reduce((sum, task) => sum + (task.estimatedMinutes ?? 0), 0);
const duration = (minutes: number) => minutes >= 60
  ? Math.floor(minutes / 60) + "h" + (minutes % 60 ? " " + minutes % 60 + "m" : "")
  : minutes + "m";
const filters: { id: TaskFilter; label: string }[] = [
  { id: "day", label: "Selected day" },
  { id: "upcoming", label: "Upcoming" },
  { id: "overdue", label: "Overdue" },
  { id: "unscheduled", label: "Unscheduled" },
  { id: "completed", label: "Completed" },
  { id: "all", label: "All tasks" },
];

export function PlanView({
  accountId, planSetup, access, openLessonForMistake, addTask, navigate, focusPractice, data, taskText, taskCategory, showExamTask, alertTaskId,
  setTaskText, setTaskCategory, toggleTask, deleteTask, changeData,
  showToast, mode, cloudConflict, openClassroom, examHistoryLoading, examHistoryError,
}: Pick<StudioViewProps,
  | "accountId" | "openLessonForMistake" | "addTask" | "navigate" | "focusPractice" | "data" | "taskText"
  | "taskCategory" | "setTaskText" | "setTaskCategory" | "toggleTask"
  | "deleteTask" | "changeData" | "showToast" | "mode" | "cloudConflict"
  | "openClassroom" | "examHistoryLoading" | "examHistoryError"
> & { showExamTask: boolean; alertTaskId?: string; planSetup: boolean; access?: EntitlementDecision }) {
  const ai = useContext(OverviewAI);
  const coursework = useStudyCommitments(mode === "cloud", accountId);
  const today = localDateKey();
  // Resolve the alert against the account's current schedule only on entry.
  const [target] = useState(() => alertTaskId
    ? data.tasks.find(task => task.id === alertTaskId && !task.done)
    : undefined);
  const [selectedDay, setSelectedDay] = useState(target?.scheduledFor ?? today);
  const [filter, setFilter] = useState<TaskFilter>(
    (target ? !target.scheduledFor : showExamTask) ? "unscheduled" : "day",
  );
  const [taskDate, setTaskDate] = useState(selectedDay);
  const targetRow = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = targetRow.current;
    if (!row) return;
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: "center" });
  }, []);
  const [taskMinutes, setTaskMinutes] = useState("20");
  const plannerRef = useRef<HTMLDivElement>(null);
  function focusPlanSetup() {
    plannerRef.current?.focus({ preventScroll: true });
    plannerRef.current?.scrollIntoView({ block: "start" });
  }
  useEffect(() => {
    if (planSetup) focusPlanSetup();
  }, [planSetup]);
  const checklistHeading = useRef<HTMLHeadingElement>(null);
  const taskTitle = useRef<HTMLInputElement>(null);
  const focusChecklist = useRef(false);
  const calendar = useStudyCalendar({ data, onChange: changeData, onToast: showToast, onFocus: focusPractice }, coursework.items);
  const preferences = studyPreferences(data);
  const locked = Boolean(cloudConflict);
  const week = Array.from({ length: 7 }, (_, offset) => shiftDay(today, offset));
  const weekEnd = week[6];
  const weekTasks = data.tasks.filter(task => task.scheduledFor && task.scheduledFor >= today && task.scheduledFor <= weekEnd);
  const weekDone = weekTasks.filter(task => task.done).length;
  const weekRatio = weekTasks.length ? 100 * weekDone / weekTasks.length : 0;
  const weekMinutes = week.reduce((sum, day) => sum + preferences.weekdayMinutes[dateAt(day).getDay()], 0);
  const todayTasks = data.tasks.filter(task => task.scheduledFor === today);
  const todayDone = todayTasks.filter(task => task.done).length;
  const practicedToday = practiceMinutesOnDate(data, today);
  const availableToday = preferences.weekdayMinutes[dateAt(today).getDay()];
  const overdue = data.tasks.filter(task => !task.done && task.scheduledFor && task.scheduledFor < today);
  const unscheduled = data.tasks.filter(task => !task.done && !task.scheduledFor);
  const upcomingTasks = data.tasks.filter(task => !task.done && task.scheduledFor && task.scheduledFor > today);
  const visibleTasks = [...data.tasks].filter(task => {
    if (filter === "day") return task.scheduledFor === selectedDay;
    if (filter === "upcoming") return !task.done && Boolean(task.scheduledFor && task.scheduledFor > today);
    if (filter === "overdue") return !task.done && Boolean(task.scheduledFor && task.scheduledFor < today);
    if (filter === "unscheduled") return !task.done && !task.scheduledFor;
    if (filter === "completed") return task.done;
    return true;
  }).sort((a, b) => Number(a.done) - Number(b.done)
    || (a.scheduledFor ?? "9999-12-31").localeCompare(b.scheduledFor ?? "9999-12-31")
    || a.createdAt.localeCompare(b.createdAt));
  const upcoming = coursework.items.filter(item => {
    const day = commitmentDate(item);
    return (day === null && item.status === "open") || (day !== null && day >= today) || commitmentOccursOnDate(item, today);
  });
  const selectedCommitments = coursework.items.filter(item => commitmentOccursOnDate(item, selectedDay));
  const dueReviews = spacedReviewSchedule(data).filter(r => r.status === "due");
  const filterCount = (id: TaskFilter) => id === "day" ? data.tasks.filter(t => t.scheduledFor === selectedDay).length
    : id === "upcoming" ? upcomingTasks.length : id === "overdue" ? overdue.length
    : id === "unscheduled" ? unscheduled.length : id === "completed" ? data.tasks.filter(t => t.done).length : data.tasks.length;

  useEffect(() => {
    if (!focusChecklist.current) return;
    focusChecklist.current = false;
    checklistHeading.current?.focus();
  }, [filter]);

  function selectDay(day: string) {
    setSelectedDay(day);
    setTaskDate(day);
    setFilter("day");
  }

  function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked) return showToast("Resolve the workspace sync conflict before editing tasks.", true);
    const title = taskText.trim();
    const minutes = taskMinutes.trim() === "" ? undefined : Number(taskMinutes);
    if (title.length < 3 || title.length > 120) return showToast("Use a task title of 3–120 characters.", true);
    if (taskDate && !isDateKey(taskDate)) return showToast("Choose a valid study date.", true);
    if (minutes !== undefined && (!Number.isInteger(minutes) || minutes < 1 || minutes > 240)) return showToast("Choose 1–240 minutes or leave the duration blank.", true);
    if (data.tasks.length >= 5000) return showToast("Your checklist has reached its 5,000-task limit.", true);
    const task: StudyTask = {
      id: crypto.randomUUID(), title, category: taskCategory, done: false, createdAt: new Date().toISOString(),
      ...(taskDate ? { scheduledFor: taskDate } : {}),
      ...(minutes !== undefined ? { estimatedMinutes: minutes } : {}),
    };
    if (duplicateTask(data.tasks, task)) return showToast("This task is already on your checklist for that date.", true);
    changeData(previous => insertStudyTask(previous, task));
    setTaskText("");
    if (taskDate) selectDay(taskDate);
    else setFilter("unscheduled");
    checklistHeading.current?.focus();
    showToast("Study task added. Account save pending.");
  }

  return <div className="student-planner student-analytics">
    <header className="analytics-header">
      <div><h2>Study Planner</h2><p>Choose a day to review or add tasks.</p></div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn secondary" onClick={() => navigate("calendar")}><CalendarDays size={16} aria-hidden="true" /> Calendar</button>
        <button type="button" className="btn primary" onClick={focusPlanSetup}><CalendarClock size={16} aria-hidden="true" /> Build study plan</button>
      </div>
    </header>

    <section className="card analytics-card planner-agenda" aria-label="Next seven days">
      <div className="analytics-card-heading">
        <span className="analytics-icon"><CalendarDays size={21} aria-hidden="true" /></span>
        <div><h3>Weekly agenda</h3><p>{displayDate(today)} – {displayDate(weekEnd)}</p></div>
        <button type="button" className="btn ghost small" onClick={() => selectDay(today)}>Today</button>
      </div>
      <div className="planner-week">
        {week.map(day => {
          const tasks = weekTasks.filter(task => task.scheduledFor === day);
          const finished = tasks.filter(task => task.done).length;
          const date = dateAt(day);
          const available = preferences.weekdayMinutes[date.getDay()];
          const scheduled = minutesFor(tasks);
          const selected = filter === "day" && day === selectedDay;
          const weekday = date.toLocaleDateString("en-US", { weekday: "short" });
          const progress = `${finished}/${tasks.length} done`;
          const minutes = `${scheduled}/${available} min`;
          return <button key={day} type="button" aria-current={day === today ? "date" : undefined} aria-pressed={selected}
            aria-label={`${weekday} ${date.getDate()} ${progress} ${minutes}, ${displayDate(day)}. ${finished} of ${tasks.length} tasks complete, ${scheduled} minutes planned, ${available} minutes available.`}
            className="planner-day" onClick={() => selectDay(day)}>
            <small>{weekday}</small>{" "}
            <strong>{date.getDate()}</strong>{" "}
            <span>{progress}</span>{" "}
            <span data-overbooked={scheduled > available}>{minutes}</span>
            <span className="planner-day-progress" aria-hidden="true">
              <span style={{ width: (tasks.length ? 100 * finished / tasks.length : 0) + "%" }} />
            </span>
          </button>;
        })}
      </div>
      {filter === "day" && <p className="analytics-note planner-day-summary">
        {visibleTasks.filter(task => task.done).length}/{visibleTasks.length} done · {minutesFor(visibleTasks)} of {preferences.weekdayMinutes[dateAt(selectedDay).getDay()]} min planned
      </p>}
      <details className="analytics-note">
        <summary>How is time counted?</summary>
        The agenda compares personal tasks with your available minutes. The plan builder also considers class sessions and completed practice.
        {!data.studyPreferences && " Your daily goal sets your availability until you save a weekly schedule."}
      </details>
    </section>

    <MissedSessions data={data} onChange={changeData} onToast={showToast} locked={locked} coursework={coursework} />
    <div className="student-planner-grid">
      <section className="card analytics-card planner-checklist" aria-label="Study tasks">
        <div className="analytics-card-heading">
          <span className="analytics-icon"><ListChecks size={21} aria-hidden="true" /></span>
          <div><h3 ref={checklistHeading} tabIndex={-1}>{filter === "day" ? selectedDay === today ? "Today's study tasks" : displayDate(selectedDay) : filters.find(item => item.id === filter)?.label}</h3>
            <p>{visibleTasks.length} {visibleTasks.length === 1 ? "task" : "tasks"} · {visibleTasks.filter(t => t.done).length} complete</p></div>
        </div>
        <div className="analytics-controls">
          <label className="analytics-source"><span>Show</span><span><select value={filter} onChange={event => setFilter(event.target.value as TaskFilter)} aria-label="Study task filter">
            {filters.map(item => <option value={item.id} key={item.id}>{item.label} ({filterCount(item.id)})</option>)}
          </select><ChevronDown size={15} aria-hidden="true" /></span></label>
          {visibleTasks.length > 0 && <button type="button" className="btn secondary small" disabled={locked}
            onClick={() => taskTitle.current?.focus()}>
            <Plus size={16} aria-hidden="true" /> New task
          </button>}
        </div>
        {locked && <p className="notice" role="alert">Resolve the workspace sync conflict before editing tasks.</p>}
        <StudySchedule accountId={accountId} day={selectedDay} data={data} onChange={changeData} onToast={showToast} locked={locked} />
        {visibleTasks.length === 0 ? <p className="student-planner-empty">
          {filter === "day" ? "Nothing scheduled for this day. Add a task below or build a study plan." : "No tasks in this view."}
        </p> :
          <div style={{ display: "grid", gap: 8 }}>
            {visibleTasks.map(task => {
              const assignment = task.generatedPlan?.kind === "assignment" ? task.generatedPlan : null;
              const roomId = assignment?.roomId;
              const late = !task.done && Boolean(task.scheduledFor && task.scheduledFor < today);
              return <article key={task.id} className="analytics-topic"
                ref={task.id === target?.id ? targetRow : undefined}
                tabIndex={task.id === target?.id ? -1 : undefined}
                style={{ padding: 12, border: "1px solid var(--v2-border)", borderRadius: 11, background: "var(--v2-surface)" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                  <input type="checkbox" style={{ width: 17, height: 17, margin: "3px 0", flex: "none", accentColor: "var(--v2-accent)" }}
                    aria-label={task.done ? "Mark " + task.title + " incomplete" : "Complete " + task.title} checked={task.done} disabled={locked} onChange={event => toggleTask(task.id, event.target.checked)} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ display: "block", textDecoration: task.done ? "line-through" : "none", overflowWrap: "anywhere" }}>{task.title}</strong>
                    <small style={{ display: "block", marginTop: 4, color: "var(--v2-muted)", lineHeight: 1.5, overflowWrap: "anywhere" }}>{task.category} · {task.scheduledFor ? displayDate(task.scheduledFor) : "Unscheduled"}{task.estimatedMinutes ? " · " + duration(task.estimatedMinutes) : ""}{task.generatedPlan ? " " + "· Adaptive plan" : ""}</small>
                    {late && <small style={{ color: "var(--analytics-amber)" }}>Overdue</small>}
                  </div>
                  <button type="button" className="text-btn danger" disabled={locked} aria-label={"Remove " + task.title} onClick={() => { if (window.confirm("Remove this study task?")) deleteTask(task.id); }}><Trash2 size={15} aria-hidden="true" /></button>
                </div>
                {!task.done && <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                  <label style={{ display: "grid", gap: 4, color: "var(--v2-muted)", fontSize: 11, flex: "1 1 125px" }}>
                    Move to date
                    <DateInput aria-label={"Move " + task.title + " to date"} min="1900-01-01" max="2200-12-31" disabled={locked} value={task.scheduledFor ?? ""} onChange={date => calendar.rescheduleTask(task.id, date)} />
                  </label>
                  {task.studyLink ? <StudyAction task={task} onOpenLesson={openLessonForMistake} onFocus={focusPractice} /> :
                  <button type="button" className="btn ghost small" onClick={() => roomId
                    ? openClassroom(roomId, assignment.assignmentId, "activities")
                    : focusPractice(task.category)}>
                    {roomId ? "Open assignment" : "Practice topic"} <ArrowRight size={14} aria-hidden="true" />
                  </button>}
                </div>}
                {task.done && roomId && <button type="button" className="btn ghost small" onClick={() => openClassroom(roomId, assignment.assignmentId, "activities")}>Open classroom activity <ArrowRight size={14} aria-hidden="true" /></button>}
              </article>;
            })}
          </div>}
        <form onSubmit={createTask} className="planner-task-form">
          <label className="field"><span>New study task</span>
            <input ref={taskTitle} id="task-new" required minLength={3} maxLength={120} disabled={locked} placeholder="e.g. Review linear equations" value={taskText} onChange={event => setTaskText(event.target.value)} />
          </label>
          <label className="field"><span>Topic</span>
            <select aria-label="Task category" disabled={locked} value={taskCategory} onChange={event => setTaskCategory(event.target.value)}>
              {STUDY_TOPICS.map(category => <option key={category}>{category}</option>)}
            </select>
          </label>
          <label className="field"><span>Study date (optional)</span><DateInput min="1900-01-01" max="2200-12-31" disabled={locked} value={taskDate} onChange={setTaskDate} /></label>
          <label className="field"><span>Minutes (optional)</span><input type="number" min={1} max={240} step={1} disabled={locked} value={taskMinutes} onChange={event => setTaskMinutes(event.target.value)} /></label>
          <p className="analytics-note">Leave the date blank to keep the task unscheduled.</p>
          <button type="submit" className="btn primary" disabled={locked}><Plus size={16} aria-hidden="true" /> Add study task</button>
        </form>
      </section>

      <aside className="analytics-aside">
        <section className="card analytics-card" aria-label="Weekly task completion">
          <div className="analytics-card-heading"><span className="analytics-icon"><ListChecks size={21} aria-hidden="true" /></span><div><h3>Weekly completion</h3><p>Scheduled tasks in the next seven days</p></div></div>
          <div style={{ display: "grid", justifyItems: "center", gap: 8 }}>
            {weekTasks.length > 0 && <svg className="analytics-donut" viewBox="0 0 180 180" role="img" aria-label={weekDone + " of " + weekTasks.length + " scheduled tasks completed"}>
              <circle cx="90" cy="90" r="69" fill="none" stroke="var(--student-track, var(--v2-border))" strokeWidth="14" />
              {weekRatio > 0 && <circle key={weekDone + ":" + weekTasks.length} cx="90" cy="90" r="69" fill="none" className="analytics-donut__arc sat-chart-arc" strokeWidth="14" strokeLinecap="round" pathLength="100" strokeDasharray={weekRatio + " 100"} transform="rotate(-90 90 90)" />}
              <text x="90" y="89" className="analytics-donut__number" textAnchor="middle">{weekTasks.length ? Math.round(weekRatio) + "%" : "—"}</text>
              <text x="90" y="110" className="analytics-donut__label" textAnchor="middle">{weekDone}/{weekTasks.length} complete</text>
            </svg>}
            <p className="analytics-note">{weekTasks.length ? (ai && weekTasks.length - weekDone === 1 ? "1 scheduled task left" : (weekTasks.length - weekDone) + " scheduled tasks left") : "Schedule tasks to start tracking your week."}</p>
          </div>
          <button type="button" className="btn secondary analytics-wide" onClick={() => {
            if (filter === "unscheduled") checklistHeading.current?.focus();
            else {
              focusChecklist.current = true;
              setFilter("unscheduled");
            }
          }}>Unscheduled tasks ({unscheduled.length}) <ArrowRight size={15} aria-hidden="true" /></button>
        </section>

        <section className="card analytics-card student-planner-deadlines" aria-label="Classroom commitments">
          <div className="analytics-card-heading"><span className="analytics-icon"><CalendarClock size={21} aria-hidden="true" /></span><div><h3>Classroom commitments</h3><p>{displayDate(selectedDay)}</p></div></div>
          {mode === "cloud" && <button type="button" className="btn ghost small" disabled={coursework.loading} onClick={coursework.refresh}>Refresh coursework</button>}
          {coursework.loading ? <p role="status">Loading coursework…</p> : <>
            {coursework.error && <p role="alert" className="notice">{coursework.error}</p>}
            <CourseworkList items={selectedCommitments} onOpenClassroom={openClassroom} emptyText={mode !== "cloud" ? "Sign in to see classroom deadlines and sessions." : coursework.error ? "Classroom data may be incomplete." : "No classroom commitments for this day."} />
            {mode === "cloud" && <details className="analytics-trend__data">
              <summary>All upcoming commitments ({upcoming.length}) <ChevronDown size={15} aria-hidden="true" /></summary>
              <div style={{ marginTop: 10 }}><CourseworkList items={upcoming} onOpenClassroom={openClassroom} emptyText="No upcoming classroom sessions or assignments." /></div>
            </details>}
          </>}
        </section>
      </aside>
    </div>

    <section className="analytics-metrics" aria-label="Study planning summary">
      {[
        { label: "Today's tasks", value: todayTasks.length ? todayDone + "/" + todayTasks.length : 0, detail: todayTasks.length ? "Completed scheduled tasks" : "No tasks scheduled", Icon: ListChecks, tone: "teal" },
        { label: "Study time today", value: duration(practicedToday), detail: duration(availableToday) + " available", Icon: Clock3, tone: "violet" },
        { label: "Next seven days", value: duration(minutesFor(weekTasks)), detail: duration(weekMinutes) + " study availability", Icon: CalendarDays, tone: "teal" },
        { label: "Overdue tasks", value: overdue.length, detail: overdue.length ? "Unfinished past dates" : "No overdue study tasks", Icon: AlertCircle, tone: "amber" },
      ].map(({ label, value, detail, Icon, tone }) => <article key={label} className="card analytics-metric" data-tone={tone}>
        <span className="analytics-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></span>
        <div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
      </article>)}
    </section>

    <div ref={plannerRef} tabIndex={-1} role="group" aria-label="Plan setup" style={{ scrollMarginTop: "8rem" }}>
      <AdaptiveStudyPlanPanel
        accountId={accountId} access={access} data={data} coursework={coursework} cloudConflict={cloudConflict}
        evidenceLoading={examHistoryLoading} evidenceError={examHistoryError}
        onChange={changeData} onToast={showToast} onOpenClassroom={openClassroom}
        onOpenCalendar={() => navigate("calendar")}
      />
    </div>

    <details className="card workspace-disclosure">
      <summary>Score scenarios, readiness and review reminders</summary>
      <ScorePlannerPanel key={`${data.target}-${data.tests.length}-${data.tests[data.tests.length - 1]?.id ?? "none"}`} data={data} onLogTest={() => navigate("add-test")} onAddTask={addTask} />
      <ReadinessMapPanel data={data} onFocus={(category, skill) =>
        focusPractice(category, 5, false, {
          section: (RW_CATEGORIES as readonly string[]).includes(category) ? "rw" : "math",
          difficulty: "all", skill,
        })} />
      <section className="card" style={{ marginBottom: 18 }}>
        <div className="card-title"><h3>Spaced review due</h3><span className="tag">{dueReviews.length} {dueReviews.length === 1 ? "TOPIC" : "TOPICS"}</span></div>
        <p className="muted">Your previous answers determine when a topic comes up for review.</p>
        {dueReviews.length ? <div className="academy-stack">{dueReviews.map(item => <div className="academy-row" key={item.section + item.category}>
          <div><strong>{item.category}</strong><small className="muted" style={{ display: "block" }}>Due {displayDate(item.dueOn)} · last practiced {displayDate(item.lastPracticed)}</small></div>
          <button type="button" className="btn primary small" onClick={() => focusPractice(item.category)}>Review now</button>
        </div>)}</div> : <p className="muted">Nothing due from your completed reviews. Continue focused practice to build your schedule.</p>}
      </section>
    </details>
  </div>;
}
