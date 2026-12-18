"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { ArrowRight, CalendarDays, CalendarClock, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Clock3, ListChecks, Plus, Target, Trash2 } from "lucide-react";
import { MATH_CATEGORIES, RW_CATEGORIES, type StudyTask } from "@/lib/core";
import { calendarDays, isDateKey, localDateKey, practiceMinutesByDate, shiftMonth, studyGoal, studyPreferences } from "@/lib/domain/study";
import { useStudyCalendar, type StudyPanelProps } from "./useStudyCalendar";
import type { Mode } from "@/features/studio/model";
import { useStudyCommitments } from "./useStudyCommitments";
import { CourseworkList, type OpenStudyClassroom } from "./CourseworkList";
import { commitmentOccursOnDate } from "@/lib/domain/study-commitments";
import styles from "./CalendarPanel.module.css";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const categories = [...new Set(["General", ...RW_CATEGORIES, ...MATH_CATEGORIES, "Math", "Mixed practice"])];
const dateAt = (date: string) => new Date(date + "T12:00:00");
const formatDay = (date: string) => dateAt(date).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric", year: "numeric" });
const shortDay = (date: string) => dateAt(date).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const shiftDay = (day: string, offset: number) => {
  const date = dateAt(day);
  date.setDate(date.getDate() + offset);
  return localDateKey(date);
};
const duration = (minutes: number) => minutes >= 60
  ? Math.floor(minutes / 60) + "h" + (minutes % 60 ? " " + minutes % 60 + "m" : "")
  : minutes + "m";

type View = "month" | "week";
type EventKind = "task" | "classroom" | "practice" | "exam";
type CalendarEvent = { key: string; title: string; kind: EventKind; done?: boolean };
type CalendarProps = StudyPanelProps & {
  mode: Mode;
  onOpenClassroom: OpenStudyClassroom;
  onOpenPlanner: () => void;
  cloudConflict?: string | null;
};
const eventKinds: { id: EventKind; label: string }[] = [
  { id: "task", label: "Study tasks" },
  { id: "classroom", label: "Classroom" },
  { id: "practice", label: "Practice logged" },
  { id: "exam", label: "Target exam" },
];

export function CalendarPanel(props: CalendarProps) {
  const { t: ui } = useInterfaceLanguage();
  const { data, onFocus, mode, onOpenClassroom, onOpenPlanner, cloudConflict } = props;
  const calendar = useStudyCalendar(props);
  const coursework = useStudyCommitments(mode === "cloud");
  const { today, selectedDate, month } = calendar;
  const [view, setView] = useState<View>("month");
  const [adding, setAdding] = useState(false);
  const [hideCompleted, setHideCompleted] = useState(false);
  const taskTitle = useRef<HTMLInputElement>(null);
  const taskFormTrigger = useRef<HTMLButtonElement>(null);
  const locked = Boolean(cloudConflict);
  const preferences = studyPreferences(data);
  const { practices, mockExams } = data;
  const practiceMinutes = useMemo(() => practiceMinutesByDate({ practices, mockExams }), [practices, mockExams]);
  const weekStart = shiftDay(selectedDate, -dateAt(selectedDate).getDay());
  const weekEnd = shiftDay(weekStart, 6);
  const dates = view === "month" ? calendarDays(month) : Array.from({ length: 7 }, (_, i) => {
    const day = shiftDay(weekStart, i);
    return isDateKey(day) ? day : null;
  });
  const periodLabel = view === "month"
    ? dateAt(month + "-01").toLocaleDateString(undefined, { month: "long", year: "numeric" })
    : shortDay(weekStart) + " – " + dateAt(weekEnd).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

  const tasksByDay = useMemo(() => {
    const byDay = new Map<string, StudyTask[]>();
    for (const task of data.tasks) {
      if (!task.scheduledFor) continue;
      const tasks = byDay.get(task.scheduledFor) ?? [];
      tasks.push(task);
      byDay.set(task.scheduledFor, tasks);
    }
    return byDay;
  }, [data.tasks]);
  const selectedTasks = [...(tasksByDay.get(selectedDate) ?? [])].sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt.localeCompare(b.createdAt));
  const visibleTasks = hideCompleted ? selectedTasks.filter(task => !task.done) : selectedTasks;
  const selectedCommitments = coursework.items.filter(item => commitmentOccursOnDate(item, selectedDate));
  const unscheduled = data.tasks.filter(task => !task.scheduledFor && !task.done);
  const undatedAssignments = coursework.items.filter(item => item.source === "assignment" && !item.startsAt && item.status === "open");
  const minutesToday = practiceMinutes.get(today) ?? 0;
  const goal = studyGoal(data);
  const goalPercent = Math.min(100, 100 * minutesToday / goal);
  const availableMinutes = preferences.weekdayMinutes[dateAt(selectedDate).getDay()];
  const scheduledMinutes = selectedTasks.filter(task => !task.done).reduce((sum, task) => sum + (task.estimatedMinutes ?? 0), 0);
  const unknownDurations = selectedTasks.filter(task => !task.done && task.estimatedMinutes === undefined).length;
  const done = selectedTasks.filter(task => task.done).length;
  const taskPercent = selectedTasks.length ? 100 * done / selectedTasks.length : 0;
  const selectedPractice = practiceMinutes.get(selectedDate) ?? 0;
  const periodDates = dates.filter((date): date is string => date !== null);
  const periodTasks = periodDates.flatMap(date => tasksByDay.get(date) ?? []);
  const periodDone = periodTasks.filter(task => task.done).length;
  const periodPractice = periodDates.reduce((sum, date) => sum + (practiceMinutes.get(date) ?? 0), 0);
  const periodCommitments = coursework.items.filter(item => periodDates.some(date => commitmentOccursOnDate(item, date))).length;
  const maxVisible = view === "month" ? 2 : 5;

  useEffect(() => {
    if (adding) taskTitle.current?.focus();
  }, [adding]);

  function openTaskForm(event: MouseEvent<HTMLButtonElement>) {
    taskFormTrigger.current = event.currentTarget;
    if (adding) taskTitle.current?.focus();
    else setAdding(true);
  }

  function closeTaskForm() {
    setAdding(false);
    taskFormTrigger.current?.focus();
  }

  function selectDate(date: string) {
    if (!isDateKey(date)) return;
    calendar.setSelectedDate(date);
    calendar.setMonth(date.slice(0, 7));
  }

  function navigatePeriod(offset: number) {
    if (view === "week") {
      const next = shiftDay(selectedDate, offset * 7);
      if (isDateKey(next)) selectDate(next);
      return;
    }
    const nextMonth = shiftMonth(month, offset);
    if (!isDateKey(nextMonth + "-01")) return;
    const validDays = calendarDays(nextMonth).filter((date): date is string => date !== null);
    const next = validDays[Math.min(dateAt(selectedDate).getDate(), validDays.length) - 1];
    if (next) selectDate(next);
  }

  function eventsFor(date: string): CalendarEvent[] {
    const events: CalendarEvent[] = [];
    if (preferences.targetDate === date) events.push({ key: "exam", title: "Target SAT date", kind: "exam" });
    for (const item of coursework.items.filter(item => commitmentOccursOnDate(item, date))) {
      events.push({ key: "classroom:" + item.roomId + ":" + item.source + ":" + item.id, title: item.title, kind: "classroom", done: item.status === "submitted" });
    }
    for (const task of [...(tasksByDay.get(date) ?? [])].sort((a, b) => Number(a.done) - Number(b.done))) {
      events.push({ key: "task:" + task.id, title: task.title, kind: "task", done: task.done });
    }
    const practiced = practiceMinutes.get(date) ?? 0;
    if (practiced > 0) events.push({ key: "practice", title: duration(practiced) + " practiced", kind: "practice" });
    return events;
  }

  const canPrevious = view === "month" ? month !== "1900-01" : isDateKey(shiftDay(selectedDate, -7));
  const canNext = view === "month" ? month !== "2200-12" : isDateKey(shiftDay(selectedDate, 7));

  return <div className={`student-calendar student-analytics ${styles.calendar}`}>
    <header className="analytics-header">
      <div><h2>{ui("Study calendar")}</h2><p>{ui("Plan your preparation, keep track of classroom deadlines, and manage each study day.")}</p></div>
      <div className={styles.headerActions}>
        <button type="button" className="btn secondary" onClick={onOpenPlanner}><CalendarClock size={16} aria-hidden="true" /> {ui("Study planner")}</button>
        <button type="button" className="btn primary" disabled={locked} aria-expanded={adding} aria-controls={adding ? "calendar-task-form" : undefined} onClick={openTaskForm}><Plus size={16} aria-hidden="true" /> {ui("Schedule task")}</button>
      </div>
    </header>

    <section className="analytics-metrics" aria-label={view + " activity summary"}>
      {[
        { label: "Scheduled tasks", value: periodTasks.length, detail: "In this " + view, Icon: CalendarDays, tone: "violet" },
        { label: "Tasks completed", value: periodTasks.length ? periodDone + "/" + periodTasks.length : 0, detail: "In this " + view, Icon: CheckCircle2, tone: "teal" },
        { label: "Practice time", value: duration(periodPractice), detail: "Logged in this " + view, Icon: Clock3, tone: "teal" },
        { label: "Classroom commitments", value: mode !== "cloud" ? "—" : coursework.loading || coursework.error ? "—" : periodCommitments, detail: mode !== "cloud" ? "Sign in to view" : coursework.loading ? "Loading commitments" : coursework.error ? "Coursework incomplete" : "In this " + view, Icon: ListChecks, tone: "amber" },
      ].map(({ label, value, detail, Icon, tone }) => <article key={label} className="card analytics-metric" data-tone={tone}>
        <span className="analytics-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></span>
        <div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
      </article>)}
    </section>

    {cloudConflict && <p className={styles.notice} role="alert">{ui("Resolve the workspace sync conflict before editing calendar tasks or goals.")}</p>}
    {coursework.error && <p className={styles.notice} role="alert">{coursework.error} <button type="button" className="btn ghost small" disabled={coursework.loading} onClick={coursework.refresh}>{ui("Retry coursework")}</button></p>}

    <div className={styles.layout}>
      <section className={`card analytics-card ${styles.mainCard}`} aria-label={view === "month" ? ui("Monthly study calendar") : ui("Weekly study calendar")}>
        <div className={styles.toolbar}>
          <div className={styles.nav}>
            <button type="button" className="btn ghost small" aria-label={"Previous " + view} disabled={!canPrevious} onClick={() => navigatePeriod(-1)}><ChevronLeft size={19} aria-hidden="true" /></button>
            <h3 aria-live="polite">{periodLabel}</h3>
            <button type="button" className="btn ghost small" aria-label={"Next " + view} disabled={!canNext} onClick={() => navigatePeriod(1)}><ChevronRight size={19} aria-hidden="true" /></button>
          </div>
          <div className={styles.periodActions}>
            <button type="button" className="btn secondary small" onClick={calendar.goToToday}>{ui("Today")}</button>
            <div className="analytics-segment" role="group" aria-label={ui("Calendar view")}>
              {(["month", "week"] as const).map(value => <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)}>{value === "month" ? ui("Month") : ui("Week")}</button>)}
            </div>
          </div>
        </div>
        <div className={`${styles.grid} ${view === "week" ? styles.week : ""}`}>
          {weekdays.map(day => <div className={styles.weekday} key={day}>{day}</div>)}
          {dates.map((date, index) => {
            if (!date) return <span className={styles.blank} key={"blank:" + index} aria-hidden="true" />;
            const events = eventsFor(date);
            const shown = events.slice(0, maxVisible);
            return <button key={date} type="button" className={styles.day}
              aria-current={date === today ? "date" : undefined}
              data-today={date === today} aria-pressed={date === selectedDate}
              onClick={() => selectDate(date)}>
              <span className={styles.accessibleDate}>
                {formatDay(date)}, {events.length} {events.length === 1 ? ui("calendar item") : ui("calendar items")}
                {events.length > 0 && ": " + shown.map(event => event.title).join(", ")}
              </span>
              <span className={styles.dateLine} aria-hidden="true"><span className={styles.dateNumber}>{dateAt(date).getDate()}</span>{events.length > 0 && <span className={styles.dayCount}>{events.length}</span>}</span>
              <span className={styles.eventList} aria-hidden="true">
                {shown.map(event => <span key={event.key} className={styles.event} data-kind={event.kind} data-done={event.done}>
                  <i className={styles.dot} data-kind={event.kind} /><span>{event.title}</span>
                </span>)}
              </span>
              {events.length > shown.length && <span className={styles.more}>+{events.length - shown.length} {ui("more")}</span>}
              <span className={styles.mobileDots} aria-hidden="true">
                {eventKinds.filter(kind => events.some(event => event.kind === kind.id)).map(kind => <i className={styles.dot} key={kind.id} data-kind={kind.id} />)}
              </span>
              {events.length > 0 && <span className={`${styles.mobileDots} ${styles.mobileCount}`} aria-hidden="true">{events.length}</span>}
            </button>;
          })}
        </div>
        <div className={styles.calendarFooter}>
          <div className={styles.legend}>{eventKinds.map(kind => <span key={kind.id}><i className={styles.dot} data-kind={kind.id} />{kind.label}</span>)}</div>
          <label className={styles.jump}>{ui("Jump to date")}<input aria-label={ui("Jump to calendar date")} type="date" min="1900-01-01" max="2200-12-31" value={selectedDate} onChange={event => selectDate(event.target.value)} /></label>
        </div>
        <p className={styles.muted}>{examDateNote(preferences.targetDate)}</p>
      </section>

      <section id="calendar-daily-agenda" className={`card analytics-card ${styles.agendaCard}`} style={{ scrollMarginTop: 90 }} aria-label={ui("Daily agenda")}>
        <header className={styles.agendaHeading}>
          <div><span className={styles.eyebrow}>{selectedDate === today ? ui("Today's agenda") : ui("Selected day")}</span><h3 aria-live="polite">{formatDay(selectedDate)}</h3></div>
          <button type="button" className="btn secondary small" disabled={locked} aria-expanded={adding} aria-controls={adding ? "calendar-task-form" : undefined} onClick={adding ? closeTaskForm : openTaskForm}><Plus size={15} aria-hidden="true" /> {adding ? ui("Close form") : ui("Add task")}</button>
        </header>
        {preferences.targetDate === selectedDate && <div className={styles.examNotice}><Target size={18} aria-hidden="true" /> {ui("Target SAT exam date")}</div>}
        <div className={styles.daySummary}>
          <div><small>{ui("Tasks completed")}</small><strong>{selectedTasks.length ? done + "/" + selectedTasks.length : 0}</strong></div>
          <div><small>{ui("Remaining planned time")}</small><strong>{duration(scheduledMinutes)}</strong></div>
          <div><small>{ui("Practice logged")}</small><strong>{duration(selectedPractice)}</strong></div>
          <div><small>{ui("Available time")}</small><strong>{duration(availableMinutes)}</strong></div>
        </div>
        <div className={styles.progressTrack} role="progressbar" aria-label={ui("Selected day task completion")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(taskPercent)}><span key={selectedDate + ":" + done + ":" + selectedTasks.length} style={{ width: taskPercent + "%" }} /></div>
        {unknownDurations > 0 && <p className={styles.muted}>{unknownDurations} {ui("unfinished")} {unknownDurations === 1 ? ui("task has") : ui("tasks have")} {ui("no estimated duration.")}</p>}
        {scheduledMinutes > availableMinutes && <p className={styles.notice}>{ui("Estimated unfinished task time exceeds your study availability. Consider rescheduling some tasks.")}</p>}
        <button type="button" className="btn ghost small" onClick={onOpenPlanner}>{ui("Edit study availability")} <ArrowRight size={14} aria-hidden="true" /></button>

        {adding && <form id="calendar-task-form" className={styles.form} onSubmit={event => { event.preventDefault(); if (!locked) calendar.addTask(); }}>
          <strong>{ui("Schedule for")} {shortDay(selectedDate)}</strong>
          <label className="field"><span>{ui("Study task")}</span><input ref={taskTitle} required minLength={3} maxLength={120} disabled={locked} placeholder={ui("e.g. Review linear equations")} value={calendar.title} onChange={event => calendar.setTitle(event.target.value)} /></label>
          <div className={styles.formPair}>
            <label className="field"><span>{ui("Topic")}</span><select disabled={locked} value={calendar.category} onChange={event => calendar.setCategory(event.target.value)}>{categories.map(category => <option key={category}>{category}</option>)}</select></label>
            <label className="field"><span>{ui("Minutes")}</span><input required type="number" min={1} max={240} step={1} disabled={locked} value={calendar.minutes} onChange={event => calendar.setMinutes(event.target.value)} /></label>
          </div>
          <div className={styles.taskActions}>
            <button type="button" className="btn ghost small" onClick={closeTaskForm}>{ui("Close")}</button>
            <button type="submit" className="btn primary" disabled={locked}><Plus size={15} aria-hidden="true" /> {ui("Schedule")}</button>
          </div>
        </form>}

        <div className={styles.sectionHeading}>
          <h4>{ui("Study tasks")} <small>({selectedTasks.length})</small></h4>
          <label className={styles.eyebrow} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><input type="checkbox" checked={hideCompleted} onChange={event => setHideCompleted(event.target.checked)} style={{ width: 14, height: 14, margin: 0 }} /> {ui("Hide completed")}</label>
        </div>
        <div className={styles.taskList}>
          {!visibleTasks.length ? <p className={styles.notice}>{selectedTasks.length ? ui("All tasks for this day are completed.") : ui("No study tasks scheduled for this day.")}</p> : visibleTasks.map(task => {
            const assignment = task.generatedPlan?.kind === "assignment" ? task.generatedPlan : null;
            const roomId = assignment?.roomId;
            return <article className={styles.task} data-done={task.done} key={task.id}>
              <div className={styles.taskHead}>
                <input type="checkbox" checked={task.done} disabled={locked} aria-label={(task.done ? "Mark incomplete: " : "Complete: ") + task.title} onChange={event => calendar.toggleTask(task.id, event.target.checked)} />
                <div><strong className={styles.taskTitle}>{task.title}</strong><div className={styles.taskMeta}><span>{task.category}</span>{task.estimatedMinutes !== undefined && <span>{task.estimatedMinutes} {ui("min")}</span>}{task.generatedPlan && <span>{ui("Adaptive plan")}</span>}</div></div>
                <button type="button" className="text-btn danger" disabled={locked} aria-label={"Delete " + task.title} onClick={() => { if (window.confirm("Remove this study task?")) calendar.deleteTask(task.id); }}><Trash2 size={15} aria-hidden="true" /></button>
              </div>
              {!task.done && <div className={styles.taskActions}>
                <label>{ui("Move to date")}<input type="date" min="1900-01-01" max="2200-12-31" aria-label={"Date for " + task.title} value={task.scheduledFor ?? ""} disabled={locked} onChange={event => calendar.rescheduleTask(task.id, event.target.value)} /></label>
                <button type="button" className="btn ghost small" onClick={() => roomId ? onOpenClassroom(roomId, assignment.assignmentId, "activities") : onFocus(task.category)}>{roomId ? ui("Open assignment") : ui("Practice topic")} <ArrowRight size={13} aria-hidden="true" /></button>
              </div>}
              {task.done && roomId && <button type="button" className="btn ghost small" onClick={() => onOpenClassroom(roomId, assignment.assignmentId, "activities")}>{ui("Open classroom activity")} <ArrowRight size={13} aria-hidden="true" /></button>}
            </article>;
          })}
        </div>
        <div className={styles.sectionHeading}>
          <h4>{ui("Classroom commitments")}</h4>
          {mode === "cloud" && <button type="button" className="btn ghost small" disabled={coursework.loading} onClick={coursework.refresh}>{ui("Refresh")}</button>}
        </div>
        {mode !== "cloud" ? <p className={styles.muted}>{ui("Sign in to include your approved classrooms.")}</p> : coursework.loading ? <p className={styles.muted} role="status">{ui("Loading coursework…")}</p> :
          <CourseworkList items={selectedCommitments} onOpenClassroom={onOpenClassroom} emptyText={coursework.error ? "Classroom data may be incomplete." : "No classroom commitments for this day."} />}
      </section>
    </div>

    <div className={styles.bottomGrid}>
      <section className="card analytics-card" aria-label={ui("Daily practice goal")}>
        <div className="analytics-card-heading"><span className="analytics-icon"><Target size={21} aria-hidden="true" /></span><div><h3>{ui("Today's practice goal")}</h3><p>{ui("Separate from your planned task time")}</p></div></div>
        <div className={styles.goalLayout}>
          <svg className={`analytics-donut ${styles.goalRing}`} viewBox="0 0 180 180" role="img" aria-label={minutesToday + " minutes practiced out of " + goal + " minute goal"}>
            <circle cx="90" cy="90" r="69" fill="none" stroke="var(--v2-border)" strokeWidth="14" />
            {goalPercent > 0 && <circle key={minutesToday + ":" + goal} cx="90" cy="90" r="69" fill="none" className="analytics-donut__arc sat-chart-arc" strokeWidth="14" strokeLinecap="round" pathLength="100" strokeDasharray={goalPercent + " 100"} transform="rotate(-90 90 90)" />}
            <text x="90" y="89" textAnchor="middle" className="analytics-donut__number">{Math.round(goalPercent)}%</text>
            <text x="90" y="110" textAnchor="middle" className="analytics-donut__label">{ui("of daily goal")}</text>
          </svg>
          <div style={{ display: "grid", gap: 9 }}><strong style={{ fontSize: 22 }}>{minutesToday} / {goal} {ui("min")}</strong>
            <p className={styles.muted}>{minutesToday >= goal ? ui("Daily practice goal achieved.") : duration(goal - minutesToday) + " remaining today."}</p>
            <form className={styles.goalForm} onSubmit={event => { event.preventDefault(); if (!locked) calendar.saveGoal(); }}>
              <label className="field"><span>{ui("Daily goal (minutes)")}</span><input type="number" required min={5} max={240} step={1} value={calendar.goal} disabled={locked} onChange={event => calendar.setGoal(event.target.value)} /></label>
              <button type="submit" className="btn secondary small" disabled={locked}>{ui("Save goal")}</button>
            </form>
          </div>
        </div>
      </section>

      <section className="card analytics-card" aria-label={ui("Unscheduled study tasks")}>
        <div className="analytics-card-heading"><span className="analytics-icon"><ListChecks size={21} aria-hidden="true" /></span><div><h3>{ui("Unscheduled tasks")}</h3><p>{unscheduled.length} {ui("waiting to be scheduled")}</p></div></div>
        {unscheduled.length === 0 ? <p className={styles.muted}>{ui("No unscheduled tasks. Your study checklist is up to date.")}</p> :
          <details className="analytics-trend__data"><summary>{ui("Schedule for")} {shortDay(selectedDate)} <ChevronDown size={15} aria-hidden="true" /></summary>
            <div>{unscheduled.map(task => <div className={styles.backlogItem} key={task.id}>
              <div><strong className={styles.taskTitle}>{task.title}</strong><p className={styles.muted}>{task.category}{task.estimatedMinutes ? " · " + task.estimatedMinutes + " min" : ""}</p></div>
              <button type="button" className="btn secondary small" disabled={locked} onClick={() => calendar.rescheduleTask(task.id, selectedDate)}>{ui("Schedule")} <ArrowRight size={13} aria-hidden="true" /></button>
            </div>)}</div>
          </details>}
        <button type="button" className="btn secondary analytics-wide" onClick={onOpenPlanner}>{ui("Open study planner")} <ArrowRight size={15} aria-hidden="true" /></button>
      </section>
    </div>
    {undatedAssignments.length > 0 && <section className="card analytics-card" aria-label={ui("Classroom work without a deadline")}>
      <div className="analytics-card-heading"><span className="analytics-icon"><CalendarClock size={21} aria-hidden="true" /></span><div><h3>{ui("Classroom work without a deadline")}</h3><p>{undatedAssignments.length} {ui("open classroom assignments")}</p></div></div>
      <CourseworkList items={undatedAssignments} onOpenClassroom={onOpenClassroom} />
    </section>}
  </div>;
}

function examDateNote(targetDate: string | undefined) {
  return targetDate ? "Target SAT date: " + formatDay(targetDate) + ". Edit this date in Study Planner." : "Set a target SAT date in Study Planner to display it on your calendar.";
}
