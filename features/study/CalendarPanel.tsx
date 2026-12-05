"use client";

import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import { Empty, SectionHeading } from "@/components/ui/StudioUI";
import { MATH_CATEGORIES, RW_CATEGORIES } from "@/lib/core";
import {
  calendarDays,
  practiceMinutesOnDate,
  shiftMonth,
  studyGoal,
  studyPreferences,
} from "@/lib/domain/study";
import { useStudyCalendar, type StudyPanelProps } from "./useStudyCalendar";
import type { Mode } from "@/features/studio/model";
import { useStudyCommitments } from "./useStudyCommitments";
import { CourseworkList, type OpenStudyClassroom } from "./CourseworkList";
import { commitmentOccursOnDate } from "@/lib/domain/study-commitments";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const formatDay = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

type CalendarProps = StudyPanelProps & {
  mode: Mode;
  onOpenClassroom: OpenStudyClassroom;
  onOpenPlanner: () => void;
};

export function CalendarPanel(props: CalendarProps) {
  const { data, onFocus, mode, onOpenClassroom, onOpenPlanner } = props;
  const calendar = useStudyCalendar(props);
  const coursework = useStudyCommitments(mode === "cloud");
  const { today, selectedDate, month } = calendar;
  const selectedCommitments = coursework.items.filter(item => commitmentOccursOnDate(item, selectedDate));
  const availableMinutes = studyPreferences(data).weekdayMinutes[new Date(selectedDate + "T12:00:00Z").getUTCDay()];
  const selectedTasks = data.tasks.filter(
    (task) => task.scheduledFor === selectedDate,
  );
  const unscheduled = data.tasks.filter(
    (task) => !task.scheduledFor && !task.done,
  );
  const minutesToday = practiceMinutesOnDate(data, today);
  const goal = studyGoal(data);
  const percent = Math.min(100, Math.round((minutesToday / goal) * 100));
  const monthLabel = new Date(`${month}-01T12:00:00`).toLocaleDateString(
    undefined,
    { month: "long", year: "numeric" },
  );
  const scheduledMinutes = selectedTasks
    .filter((task) => !task.done)
    .reduce((sum, task) => sum + (task.estimatedMinutes ?? 0), 0);

  return (
    <>
      <SectionHeading
        title="Your study calendar"
        description="Plan personal study alongside real classroom deadlines and sessions."
        action={
          <button className="btn ghost" onClick={calendar.goToToday}>
            Today
          </button>
        }
      />
      {coursework.error && <p className="notice" role="alert">{coursework.error}</p>}
      <div className="study-overview">
        <section className="card study-goal-card">
          <div className="card-title">
            <h3>
              <Target size={18} /> Today's practice goal
            </h3>
            <span className="tag lime">
              {percent === 100 ? "GOAL REACHED" : `${percent}% COMPLETE`}
            </span>
          </div>
          <div className="study-goal-number">
            {minutesToday}
            <span> / {goal} min</span>
          </div>
          <div
            className="goalbar"
            role="progressbar"
            aria-label="Daily practice goal"
            aria-valuemin={0}
            aria-valuemax={goal}
            aria-valuenow={Math.min(goal, minutesToday)}
          >
            <span style={{ width: `${percent}%` }} />
          </div>
          <p className="muted">
            Practice sessions and completed mock exams count toward this goal.
            Scheduled task estimates help you plan your time.
          </p>
          <form
            className="study-inline-form"
            onSubmit={(event) => {
              event.preventDefault();
              calendar.saveGoal();
            }}
          >
            <label className="field">
              <span>Daily practice goal (minutes)</span>
              <input
                aria-label="Daily practice goal in minutes"
                type="number"
                min={5}
                max={240}
                value={calendar.goal}
                onChange={(event) => calendar.setGoal(event.target.value)}
              />
            </label>
            <button type="submit" className="btn secondary small">
              Save goal
            </button>
          </form>
        </section>
        <section className="card study-summary-card">
          <CalendarDays size={26} />
          <h3>{formatDay(selectedDate)}</h3>
          <strong>
            {selectedTasks.filter((task) => task.done).length} /{" "}
            {selectedTasks.length}
          </strong>
          <p className="muted">scheduled tasks completed</p>
          <span className="tag">{scheduledMinutes} min planned remaining</span>
          <p className="muted">{selectedCommitments.length} classroom commitment{selectedCommitments.length === 1 ? "" : "s"} · {availableMinutes} min study availability</p>
          <button type="button" className="btn secondary small" onClick={onOpenPlanner}>Edit availability & preview plan</button>
        </section>
      </div>
      <div className="study-calendar-layout">
        <section
          className="card study-month-card"
          aria-label="Monthly study calendar"
        >
          <div className="study-month-heading">
            <button
              className="btn ghost small"
              aria-label="Previous month"
              disabled={month === "1900-01"}
              onClick={() => calendar.setMonth(shiftMonth(month, -1))}
            >
              <ChevronLeft size={18} />
            </button>
            <h3 aria-live="polite">{monthLabel}</h3>
            <button
              className="btn ghost small"
              aria-label="Next month"
              disabled={month === "2200-12"}
              onClick={() => calendar.setMonth(shiftMonth(month, 1))}
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="study-calendar-grid">
            {weekdays.map((day) => (
              <div className="study-weekday" key={day}>
                {day}
              </div>
            ))}
            {calendarDays(month).map((date, index) => {
              if (!date)
                return (
                  <span
                    className="study-day-empty"
                    aria-hidden="true"
                    key={`empty-${index}`}
                  />
                );
              const tasks = data.tasks.filter(
                (task) => task.scheduledFor === date,
              );
              const practiced = practiceMinutesOnDate(data, date);
              const commitments = coursework.items.filter(item => commitmentOccursOnDate(item, date));
              return (
                <button
                  key={date}
                  className={`study-day ${date === selectedDate ? "selected" : ""} ${date === today ? "today" : ""}`}
                  aria-pressed={date === selectedDate}
                  aria-label={`${formatDay(date)}, ${tasks.length} scheduled tasks, ${commitments.length} classroom commitments, ${practiced} practice minutes`}
                  onClick={() => calendar.setSelectedDate(date)}
                >
                  <span className="study-day-number">
                    {Number(date.slice(-2))}
                  </span>
                  {tasks.length > 0 && (
                    <span className="study-day-tasks">
                      {tasks.filter((task) => task.done).length}/{tasks.length}
                      <span className="study-day-task-label"> tasks</span>
                    </span>
                  )}
                  {practiced > 0 && (
                    <span className="study-day-practice">
                      {practiced >= goal ? <Check size={12} /> : null}
                      {practiced}m
                    </span>
                  )}
                  {commitments.length > 0 && <span className="study-day-tasks">{commitments.length} class item{commitments.length === 1 ? "" : "s"}</span>}
                </button>
              );
            })}
          </div>
          <p className="hint">
            Select a date to schedule a task or review that day's plan.
          </p>
        </section>
        <section className="card study-date-detail">
          <div className="card-title">
            <h3>
              Plan for{" "}
              {new Date(`${selectedDate}T12:00:00`).toLocaleDateString(
                undefined,
                { month: "short", day: "numeric" },
              )}
            </h3>
            <span className="tag">
              {practiceMinutesOnDate(data, selectedDate)} min practiced
            </span>
          </div>
          <div className="card-title"><h4>Classroom commitments</h4><button type="button" className="btn ghost small" disabled={coursework.loading} onClick={coursework.refresh}>Refresh coursework</button></div>
          {mode !== "cloud" ? <p className="muted">Sign in to include your approved classrooms.</p>
            : coursework.loading ? <p role="status">Loading coursework…</p>
            : <CourseworkList items={selectedCommitments} onOpenClassroom={onOpenClassroom} emptyText={coursework.error ? "Classroom data is incomplete. Refresh to try again." : undefined} />}
          <h4 style={{ marginTop: 20 }}>Personal study tasks</h4>
          <form
            className="study-task-form"
            onSubmit={(event) => {
              event.preventDefault();
              calendar.addTask();
            }}
          >
            <label className="field">
              <span>Study task</span>
              <input
                required
                minLength={3}
                maxLength={120}
                placeholder="Review linear equations"
                value={calendar.title}
                onChange={(event) => calendar.setTitle(event.target.value)}
              />
            </label>
            <div className="study-form-pair">
              <label className="field">
                <span>Topic</span>
                <select
                  value={calendar.category}
                  onChange={(event) => calendar.setCategory(event.target.value)}
                >
                  {["General", ...RW_CATEGORIES, ...MATH_CATEGORIES].map(
                    (category) => (
                      <option key={category}>{category}</option>
                    ),
                  )}
                </select>
              </label>
              <label className="field">
                <span>Estimated minutes</span>
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={calendar.minutes}
                  onChange={(event) => calendar.setMinutes(event.target.value)}
                />
              </label>
            </div>
            <button className="btn primary" type="submit">
              <Plus size={16} /> Schedule task
            </button>
          </form>
          <div className="study-task-list">
            {selectedTasks.length === 0 ? (
              <Empty
                title="Room to make progress"
                detail="Add a focused study task for this date."
              />
            ) : (
              selectedTasks.map((task) => (
                <article
                  className={`study-scheduled-task ${task.done ? "done" : ""}`}
                  key={task.id}
                >
                  <div className="study-task-heading">
                    <input
                      type="checkbox"
                      aria-label={`Complete ${task.title}`}
                      checked={task.done}
                      onChange={(event) =>
                        calendar.toggleTask(task.id, event.target.checked)
                      }
                    />
                    <div>
                      <strong>{task.title}</strong>
                      <small className="muted">
                        {task.category}
                        {task.estimatedMinutes
                          ? ` · ${task.estimatedMinutes} min`
                          : ""}
                      </small>
                    </div>
                    <button
                      className="text-btn danger"
                      aria-label={`Delete ${task.title}`}
                      onClick={() => calendar.deleteTask(task.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <div className="study-task-actions">
                    <label className="study-date-label">
                      Move to
                      <input
                        aria-label={`Date for ${task.title}`}
                        type="date"
                        value={task.scheduledFor ?? ""}
                        min="1900-01-01"
                        max="2200-12-31"
                        onChange={(event) =>
                          calendar.rescheduleTask(task.id, event.target.value)
                        }
                      />
                    </label>
                    <button
                      className="btn ghost small"
                      onClick={() => task.generatedPlan?.kind === "assignment" && task.generatedPlan.roomId
                        ? onOpenClassroom(task.generatedPlan.roomId, task.done ? undefined : task.generatedPlan.assignmentId, "activities")
                        : onFocus(task.category)}
                    >
                      {task.generatedPlan?.kind === "assignment" ? "Open classroom activity" : "Practice topic"}
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      </div>
      {unscheduled.length > 0 && (
        <section className="card study-unscheduled">
          <div className="card-title">
            <h3>Unscheduled checklist</h3>
            <span className="tag">{unscheduled.length} TASKS</span>
          </div>
          <p className="muted">
            Bring existing planner tasks into your calendar.
          </p>
          <div className="study-task-list">
            {unscheduled.map((task) => (
              <div className="study-unscheduled-row" key={task.id}>
                <div>
                  <strong>{task.title}</strong>
                  <small className="muted">{task.category}</small>
                </div>
                <button
                  className="btn ghost small"
                  onClick={() => calendar.rescheduleTask(task.id, selectedDate)}
                >
                  Schedule for selected date
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
      {coursework.items.some(item => item.source === "assignment" && !item.startsAt && item.status === "open") && <section className="card" style={{ marginTop: 18 }}>
        <h3>Classroom work without a deadline</h3>
        <CourseworkList items={coursework.items.filter(item => item.source === "assignment" && !item.startsAt && item.status === "open")} onOpenClassroom={onOpenClassroom} />
      </section>}
    </>
  );
}
