"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, CalendarClock, CalendarDays, ChevronDown, Clock3, ListChecks, Plus, Trash2 } from "lucide-react";
import { MATH_CATEGORIES, RW_CATEGORIES, type StudyTask } from "@/lib/core";
import { spacedReviewSchedule } from "@/lib/domain/revision";
import { ScorePlannerPanel } from "@/features/study/ScorePlannerPanel";
import { ReadinessMapPanel } from "@/features/study/ReadinessMapPanel";
import { AdaptiveStudyPlanPanel } from "@/features/study/AdaptiveStudyPlanPanel";
import { CourseworkList } from "@/features/study/CourseworkList";
import { useStudyCommitments } from "@/features/study/useStudyCommitments";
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
const categories = [...new Set(["General", ...RW_CATEGORIES, ...MATH_CATEGORIES, "Math", "Mixed practice"])];
const filters: { id: TaskFilter; label: string }[] = [
  { id: "day", label: "Selected day" },
  { id: "upcoming", label: "Upcoming" },
  { id: "overdue", label: "Overdue" },
  { id: "unscheduled", label: "Unscheduled" },
  { id: "completed", label: "Completed" },
  { id: "all", label: "All tasks" },
];

export function PlanView({
  addTask, navigate, focusPractice, data, taskText, taskCategory, showExamTask,
  setTaskText, setTaskCategory, toggleTask, deleteTask, changeData,
  showToast, mode, cloudConflict, openClassroom, examHistoryLoading, examHistoryError,
}: Pick<StudioViewProps,
  | "addTask" | "navigate" | "focusPractice" | "data" | "taskText"
  | "taskCategory" | "setTaskText" | "setTaskCategory" | "toggleTask"
  | "deleteTask" | "changeData" | "showToast" | "mode" | "cloudConflict"
  | "openClassroom" | "examHistoryLoading" | "examHistoryError"
> & { showExamTask: boolean }) {
  const { t: ui } = useInterfaceLanguage();
  const coursework = useStudyCommitments(mode === "cloud");
  const today = localDateKey();
  const [selectedDay, setSelectedDay] = useState(today);
  const [filter, setFilter] = useState<TaskFilter>(showExamTask ? "unscheduled" : "day");
  const [taskDate, setTaskDate] = useState(today);
  const [taskMinutes, setTaskMinutes] = useState("20");
  const plannerRef = useRef<HTMLDivElement>(null);
  const checklistHeading = useRef<HTMLHeadingElement>(null);
  const focusChecklist = useRef(false);
  const calendar = useStudyCalendar({ data, onChange: changeData, onToast: showToast, onFocus: focusPractice });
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
  const dueReviews = spacedReviewSchedule(data).filter(r => r.status === "due").slice(0, 4);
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
    changeData(previous => previous.tasks.length >= 5000 ? previous : { ...previous, tasks: [task, ...previous.tasks] });
    setTaskText("");
    if (taskDate) selectDay(taskDate);
    else setFilter("unscheduled");
    showToast("Study task added. Account save pending.");
  }

  return <div className="student-planner student-analytics">
    <header className="analytics-header">
      <div><h2>{ui("Study Planner")}</h2><p>{ui("Organize your next seven days around your SAT goal, study time and classroom work.")}</p></div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn secondary" onClick={() => navigate("calendar")}><CalendarDays size={16} aria-hidden="true" /> {ui("Calendar")}</button>
        <button type="button" className="btn primary" onClick={() => {
          plannerRef.current?.focus({ preventScroll: true });
          plannerRef.current?.scrollIntoView({ block: "start" });
        }}><CalendarClock size={16} aria-hidden="true" /> {ui("Build study plan")}</button>
      </div>
    </header>

    <section className="card analytics-card" aria-label={ui("Next seven days")}>
      <div className="analytics-card-heading">
        <span className="analytics-icon"><CalendarDays size={21} aria-hidden="true" /></span>
        <div><h3>{ui("Weekly agenda")}</h3><p>{displayDate(today)} – {displayDate(weekEnd)} {ui("· Select a day to view its tasks.")}</p></div>
        <button type="button" className="btn ghost small" onClick={() => selectDay(today)}>{ui("Today")}</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(104px, 1fr))", gap: 8 }}>
        {week.map(day => {
          const tasks = weekTasks.filter(task => task.scheduledFor === day);
          const finished = tasks.filter(task => task.done).length;
          const available = preferences.weekdayMinutes[dateAt(day).getDay()];
          const scheduled = minutesFor(tasks);
          const selected = filter === "day" && day === selectedDay;
          return <button key={day} type="button" aria-current={day === today ? "date" : undefined} aria-pressed={selected}
            aria-description={displayDate(day) + ", " + finished + " of " + tasks.length + " tasks complete, " + scheduled + " minutes planned"}
            className="analytics-focus"
            onClick={() => selectDay(day)}
            style={{ display: "grid", gap: 8, padding: 12, minHeight: 120, alignContent: "start", background: selected ? "var(--v2-selection)" : "var(--v2-subtle)", borderColor: selected ? "var(--v2-accent)" : "var(--v2-border)" }}>
            <small style={{ color: "var(--v2-muted)", fontSize: 11 }}>{day === today ? ui("Today") : dateAt(day).toLocaleDateString(undefined, { weekday: "short" })}</small>
            <strong style={{ fontSize: 23, lineHeight: 1.15 }}>{dateAt(day).getDate()}</strong>
            <span style={{ color: "var(--v2-muted)", fontSize: 11 }}>{tasks.length ? finished + "/" + tasks.length + " done" : ui("No tasks")}</span>
            <span style={{ color: scheduled > available ? "var(--analytics-amber)" : "var(--v2-muted)", fontSize: 11 }}>{scheduled ? scheduled + "/" + available + " min planned" : available ? available + " min free" : ui("Day off")}</span>
            <span aria-hidden="true" style={{ display: "block", height: 5, borderRadius: 5, background: "var(--v2-border)", overflow: "hidden" }}>
              <span style={{ display: "block", height: "100%", background: "var(--v2-accent)", width: (tasks.length ? 100 * finished / tasks.length : 0) + "%", borderRadius: 5 }} />
            </span>
          </button>;
        })}
      </div>
      <p className="analytics-note">{ui("Planned minutes reflect personal tasks only. Classroom sessions and completed practice are accounted for separately when generating a study plan.")}{!data.studyPreferences ? " " + ui("Availability uses your default daily goal until you save a weekly schedule.") : ""}</p>
    </section>

    <div className="student-planner-grid">
      <section className="card analytics-card planner-checklist" aria-label={ui("Study tasks")}>
        <div className="analytics-card-heading">
          <span className="analytics-icon"><ListChecks size={21} aria-hidden="true" /></span>
          <div><h3 ref={checklistHeading} tabIndex={-1}>{filter === "day" ? selectedDay === today ? ui("Today's study tasks") : displayDate(selectedDay) : filters.find(item => item.id === filter)?.label}</h3>
            <p>{visibleTasks.length} {visibleTasks.length === 1 ? ui("task") : ui("tasks")} · {visibleTasks.filter(t => t.done).length} {ui("complete")}</p></div>
        </div>
        <label className="analytics-source"><span>{ui("Show")}</span><span><select value={filter} onChange={event => setFilter(event.target.value as TaskFilter)} aria-label={ui("Study task filter")}>
          {filters.map(item => <option value={item.id} key={item.id}>{ui(item.label)} ({filterCount(item.id)})</option>)}
        </select><ChevronDown size={15} aria-hidden="true" /></span></label>
        {locked && <p className="notice" role="alert">{ui("Resolve the workspace sync conflict before editing tasks.")}</p>}
        <form onSubmit={createTask} style={{ display: "grid", gap: 10, padding: 14, border: "1px solid var(--v2-border)", borderRadius: 12, background: "var(--v2-subtle)" }}>
          <label className="field" style={{ margin: 0 }}><span>{ui("New study task")}</span>
            <input id="task-new" required minLength={3} maxLength={120} disabled={locked} placeholder={ui("e.g. Review linear equations")} value={taskText} onChange={event => setTaskText(event.target.value)} />
          </label>
          <label className="field" style={{ margin: 0 }}><span>{ui("Topic")}</span>
            <select aria-label={ui("Task category")} disabled={locked} value={taskCategory} onChange={event => setTaskCategory(event.target.value)}>
              {categories.map(category => <option key={category}>{category}</option>)}
            </select>
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))", gap: 10 }}>
            <label className="field" style={{ margin: 0 }}><span>{ui("Study date (optional)")}</span><input type="date" min="1900-01-01" max="2200-12-31" disabled={locked} value={taskDate} onChange={event => setTaskDate(event.target.value)} /></label>
            <label className="field" style={{ margin: 0 }}><span>{ui("Minutes (optional)")}</span><input type="number" min={1} max={240} step={1} disabled={locked} value={taskMinutes} onChange={event => setTaskMinutes(event.target.value)} /></label>
          </div>
          <p className="analytics-note">{ui("Leave the date blank to add an unscheduled checklist task.")}</p>
          <button type="submit" className="btn primary" disabled={locked}><Plus size={16} aria-hidden="true" /> {ui("Add study task")}</button>
        </form>
        {visibleTasks.length === 0 ? <div className="analytics-chart-empty" style={{ minHeight: 120 }}><ListChecks size={27} aria-hidden="true" /><p>{filter === "day" ? ui("Nothing scheduled for this day. Add a task or build a study plan.") : ui("No tasks in this view.")}</p></div> :
          <div style={{ display: "grid", gap: 8 }}>
            {visibleTasks.map(task => {
              const assignment = task.generatedPlan?.kind === "assignment" ? task.generatedPlan : null;
              const roomId = assignment?.roomId;
              const late = !task.done && Boolean(task.scheduledFor && task.scheduledFor < today);
              return <article key={task.id} className="analytics-topic" style={{ padding: 12, border: "1px solid var(--v2-border)", borderRadius: 11, background: "var(--v2-surface)" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                  <input type="checkbox" style={{ width: 17, height: 17, margin: "3px 0", flex: "none", accentColor: "var(--v2-accent)" }}
                    aria-label={task.done ? "Mark " + task.title + " incomplete" : "Complete " + task.title} checked={task.done} disabled={locked} onChange={event => toggleTask(task.id, event.target.checked)} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ display: "block", textDecoration: task.done ? "line-through" : "none", overflowWrap: "anywhere" }}>{task.title}</strong>
                    <small style={{ display: "block", marginTop: 4, color: "var(--v2-muted)", lineHeight: 1.5, overflowWrap: "anywhere" }}>{task.category} · {task.scheduledFor ? displayDate(task.scheduledFor) : ui("Unscheduled")}{task.estimatedMinutes ? " · " + duration(task.estimatedMinutes) : ""}{task.generatedPlan ? " " + ui("· Adaptive plan") : ""}</small>
                    {late && <small style={{ color: "var(--analytics-amber)" }}>{ui("Overdue")}</small>}
                  </div>
                  <button type="button" className="text-btn danger" disabled={locked} aria-label={"Remove " + task.title} onClick={() => { if (window.confirm("Remove this study task?")) deleteTask(task.id); }}><Trash2 size={15} aria-hidden="true" /></button>
                </div>
                {!task.done && <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                  <label style={{ display: "grid", gap: 4, color: "var(--v2-muted)", fontSize: 11, flex: "1 1 125px" }}>
                    {ui("Move to date")}
                    <input type="date" aria-label={"Move " + task.title + " to date"} min="1900-01-01" max="2200-12-31" disabled={locked} value={task.scheduledFor ?? ""} onChange={event => calendar.rescheduleTask(task.id, event.target.value)} />
                  </label>
                  <button type="button" className="btn ghost small" onClick={() => roomId
                    ? openClassroom(roomId, assignment.assignmentId, "activities")
                    : focusPractice(task.category)}>
                    {roomId ? ui("Open assignment") : ui("Practice topic")} <ArrowRight size={14} aria-hidden="true" />
                  </button>
                </div>}
                {task.done && roomId && <button type="button" className="btn ghost small" onClick={() => openClassroom(roomId, assignment.assignmentId, "activities")}>{ui("Open classroom activity")} <ArrowRight size={14} aria-hidden="true" /></button>}
              </article>;
            })}
          </div>}
      </section>

      <aside className="analytics-aside">
        <section className="card analytics-card" aria-label={ui("Weekly task completion")}>
          <div className="analytics-card-heading"><span className="analytics-icon"><ListChecks size={21} aria-hidden="true" /></span><div><h3>{ui("Weekly completion")}</h3><p>{ui("Scheduled tasks in the next seven days")}</p></div></div>
          <div style={{ display: "grid", justifyItems: "center", gap: 8 }}>
            {weekTasks.length > 0 && <svg className="analytics-donut" viewBox="0 0 180 180" role="img" aria-label={weekDone + " of " + weekTasks.length + " scheduled tasks completed"}>
              <circle cx="90" cy="90" r="69" fill="none" stroke="var(--student-track, var(--v2-border))" strokeWidth="14" />
              {weekRatio > 0 && <circle key={weekDone + ":" + weekTasks.length} cx="90" cy="90" r="69" fill="none" className="analytics-donut__arc sat-chart-arc" strokeWidth="14" strokeLinecap="round" pathLength="100" strokeDasharray={weekRatio + " 100"} transform="rotate(-90 90 90)" />}
              <text x="90" y="89" className="analytics-donut__number" textAnchor="middle">{weekTasks.length ? Math.round(weekRatio) + "%" : "—"}</text>
              <text x="90" y="110" className="analytics-donut__label" textAnchor="middle">{weekDone}/{weekTasks.length} {ui("complete")}</text>
            </svg>}
            <p className="analytics-note">{weekTasks.length ? (weekTasks.length - weekDone) + " scheduled tasks left" : ui("Schedule tasks to start tracking your week.")}</p>
          </div>
          <button type="button" className="btn secondary analytics-wide" onClick={() => {
            if (filter === "unscheduled") checklistHeading.current?.focus();
            else {
              focusChecklist.current = true;
              setFilter("unscheduled");
            }
          }}>{ui("Unscheduled tasks (")}{unscheduled.length}) <ArrowRight size={15} aria-hidden="true" /></button>
        </section>

        <section className="card analytics-card student-planner-deadlines" aria-label={ui("Classroom commitments")}>
          <div className="analytics-card-heading"><span className="analytics-icon"><CalendarClock size={21} aria-hidden="true" /></span><div><h3>{ui("Classroom commitments")}</h3><p>{displayDate(selectedDay)}</p></div></div>
          {mode === "cloud" && <button type="button" className="btn ghost small" disabled={coursework.loading} onClick={coursework.refresh}>{ui("Refresh coursework")}</button>}
          {coursework.loading ? <p role="status">{ui("Loading coursework…")}</p> : <>
            {coursework.error && <p role="alert" className="notice">{coursework.error}</p>}
            <CourseworkList items={selectedCommitments} onOpenClassroom={openClassroom} emptyText={mode !== "cloud" ? "Sign in to see classroom deadlines and sessions." : coursework.error ? "Classroom data may be incomplete." : "No classroom commitments for this day."} />
            {mode === "cloud" && <details className="analytics-trend__data">
              <summary>{ui("All upcoming commitments (")}{upcoming.length}) <ChevronDown size={15} aria-hidden="true" /></summary>
              <div style={{ marginTop: 10 }}><CourseworkList items={upcoming} onOpenClassroom={openClassroom} emptyText="No upcoming classroom sessions or assignments." /></div>
            </details>}
          </>}
        </section>
      </aside>
    </div>

    <section className="analytics-metrics" aria-label={ui("Study planning summary")}>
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

    <div ref={plannerRef} tabIndex={-1} role="group" aria-label={ui("Plan setup")} style={{ scrollMarginTop: 90 }}>
      <AdaptiveStudyPlanPanel
        data={data} coursework={coursework} cloudConflict={cloudConflict}
        evidenceLoading={examHistoryLoading} evidenceError={examHistoryError}
        onChange={changeData} onToast={showToast} onOpenClassroom={openClassroom}
        onOpenCalendar={() => navigate("calendar")}
      />
    </div>

    <details className="card workspace-disclosure">
      <summary>{ui("Score scenarios, readiness and review reminders")}</summary>
      <ScorePlannerPanel key={`${data.target}-${data.tests.length}-${data.tests[data.tests.length - 1]?.id ?? "none"}`} data={data} onLogTest={() => navigate("add-test")} onAddTask={addTask} />
      <ReadinessMapPanel data={data} onFocus={(category, skill) =>
        focusPractice(category, 5, false, {
          section: (RW_CATEGORIES as readonly string[]).includes(category) ? "rw" : "math",
          difficulty: "all", skill,
        })} />
      <section className="card" style={{ marginBottom: 18 }}>
        <div className="card-title"><h3>{ui("Spaced review due")}</h3><span className="tag">{dueReviews.length} {ui("SKILLS TO REVISIT")}</span></div>
        <p className="muted">{ui("Review intervals are estimates based on your previous answers, not official SAT metrics.")}</p>
        {dueReviews.length ? <div className="academy-stack">{dueReviews.map(item => <div className="academy-row" key={item.section + item.category}>
          <div><strong>{item.category}</strong><small className="muted" style={{ display: "block" }}>{ui("Due")} {item.dueOn} {ui("· last practiced")} {item.lastPracticed}</small></div>
          <button type="button" className="btn primary small" onClick={() => focusPractice(item.category)}>{ui("Review now")}</button>
        </div>)}</div> : <p className="muted">{ui("Nothing due from your completed reviews. Continue focused practice to build your schedule.")}</p>}
      </section>
    </details>
  </div>;
}
