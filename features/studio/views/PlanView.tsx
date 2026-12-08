"use client";
import { SectionHeading } from "@/components/ui/StudioUI";
import { MATH_CATEGORIES, RW_CATEGORIES } from "@/lib/core";
import { spacedReviewSchedule } from "@/lib/domain/revision";
import { ScorePlannerPanel } from "@/features/study/ScorePlannerPanel";
import { ReadinessMapPanel } from "@/features/study/ReadinessMapPanel";
import { AdaptiveStudyPlanPanel } from "@/features/study/AdaptiveStudyPlanPanel";
import { CourseworkList } from "@/features/study/CourseworkList";
import { useStudyCommitments } from "@/features/study/useStudyCommitments";
import {
  commitmentDate,
  commitmentOccursOnDate,
} from "@/lib/domain/study-commitments";
import { localDateKey } from "@/lib/domain/study";
import { CalendarDays, Plus, Trash2 } from "lucide-react";

import type { StudioViewProps } from "../useStudioController";
export function PlanView({
  addTask,
  navigate,
  focusPractice,
  completed,
  data,
  taskText,
  taskCategory,
  setTaskText,
  setTaskCategory,
  toggleTask,
  deleteTask,
  changeData,
  showToast,
  mode,
  cloudConflict,
  openClassroom,
  examHistoryLoading,
  examHistoryError,
}: Pick<
  StudioViewProps,
  | "addTask"
  | "navigate"
  | "focusPractice"
  | "completed"
  | "data"
  | "taskText"
  | "taskCategory"
  | "setTaskText"
  | "setTaskCategory"
  | "toggleTask"
  | "deleteTask"
  | "changeData"
  | "showToast"
  | "mode"
  | "cloudConflict"
  | "openClassroom"
  | "examHistoryLoading"
  | "examHistoryError"
>) {
  const coursework = useStudyCommitments(mode === "cloud");
  const today = localDateKey();
  const upcoming = coursework.items.filter((item) => {
    const day = commitmentDate(item);
    return (
      (day === null && item.status === "open") ||
      (day !== null && day >= today) ||
      commitmentOccursOnDate(item, today)
    );
  });
  const dueReviews = spacedReviewSchedule(data)
    .filter((r) => r.status === "due")
    .slice(0, 4);
  return (
    <div className="student-planner">
      <SectionHeading
        title="Study Planner"
        description="Set your availability, plan study time, and track your tasks."
        action={<button type="button" className="btn secondary" onClick={() => navigate("calendar")}><CalendarDays size={16} /> Open study calendar</button>}
      />
      <div className="student-planner-grid">
        <section className="card planner-checklist">
          <div className="card-title">
            <h3>Your checklist</h3>
            <span className="tag">
              {completed} of {data.tasks.length} done
            </span>
          </div>
          <div className="goalbar" style={{ marginBottom: 17 }}>
            <span
              style={{
                width: `${data.tasks.length ? (100 * completed) / data.tasks.length : 0}%`,
              }}
            />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addTask(taskText, taskCategory);
              if (taskText.trim().length >= 3) setTaskText("");
            }}
          >
            <div className="field">
              <label htmlFor="task-new">Add a study task</label>
              <input
                id="task-new"
                placeholder="e.g. Review main idea questions"
                value={taskText}
                onChange={(e) => setTaskText(e.target.value)}
                maxLength={120}
              />
            </div>
            <div className="student-task-inputs">
              <select
                aria-label="Task category"
                value={taskCategory}
                onChange={(e) => setTaskCategory(e.target.value)}
              >
                {[
                  "General",
                  ...RW_CATEGORIES,
                  ...MATH_CATEGORIES,
                  "Math",
                  "Mixed practice",
                ].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <button className="btn primary" type="submit">
                <Plus size={17} /> Add
              </button>
            </div>
          </form>
          <div style={{ marginTop: 18 }}>
            {data.tasks.length === 0 ? (
              <p className="student-planner-empty">Your study tasks will appear here.</p>
            ) : (
              data.tasks.map((task) => (
                <div
                  key={task.id}
                  className={`task ${task.done ? "done" : ""}`}
                >
                  <input
                    type="checkbox"
                    aria-label={`Mark ${task.title} complete`}
                    checked={task.done}
                    onChange={(e) => toggleTask(task.id, e.target.checked)}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span>{task.title}</span>
                    <small style={{ display: "block" }}>
                      {task.category}
                      {task.scheduledFor
                        ? ` · ${task.scheduledFor}`
                        : " · Unscheduled"}
                      {task.estimatedMinutes
                        ? ` · ${task.estimatedMinutes} min`
                        : ""}
                    </small>
                    {task.generatedPlan?.kind === "assignment" &&
                      task.generatedPlan.roomId && (
                        <button
                          type="button"
                          className="text-btn"
                          onClick={() =>
                            openClassroom(
                              task.generatedPlan!.roomId!,
                              task.done
                                ? undefined
                                : task.generatedPlan?.assignmentId,
                              "activities",
                            )
                          }
                        >
                          Open classroom activity
                        </button>
                      )}
                    {!task.done && task.generatedPlan?.kind === "practice" && (
                      <button type="button" className="text-btn" onClick={() => focusPractice(task.category)}>
                        Practice {task.category}
                      </button>
                    )}
                  </div>
                  <button
                    className="text-btn"
                    aria-label={`Remove ${task.title}`}
                    onClick={() => deleteTask(task.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
        <section className="card student-planner-deadlines" aria-label="Upcoming classroom commitments">
          <div className="card-title">
            <h3>Classroom deadlines & sessions</h3>
            {mode === "cloud" && <button type="button" className="btn ghost small" disabled={coursework.loading}
              onClick={coursework.refresh}>Refresh coursework</button>}
          </div>
          {coursework.loading ? <p role="status">Loading coursework…</p> : (
            <CourseworkList items={upcoming} onOpenClassroom={openClassroom} emptyText={
              mode !== "cloud" ? "Sign in to see classroom deadlines here." :
                coursework.error ? "Some coursework is unavailable. Refresh to try again." : "No upcoming classroom sessions or assignments."
            } />
          )}
        </section>
      </div>
      <AdaptiveStudyPlanPanel
        data={data}
        coursework={coursework}
        cloudConflict={cloudConflict}
        evidenceLoading={examHistoryLoading}
        evidenceError={examHistoryError}
        onChange={changeData}
        onToast={showToast}
        onOpenClassroom={openClassroom}
      />
      <details className="card workspace-disclosure">
        <summary>Score scenarios, readiness and review reminders</summary>
        <ScorePlannerPanel
          key={`${data.target}-${data.tests.length}-${data.tests[data.tests.length - 1]?.id ?? "none"}`}
          data={data}
          onLogTest={() => navigate("add-test")}
          onAddTask={addTask}
        />
        <ReadinessMapPanel data={data} onFocus={focusPractice} />
        <section className="card" style={{ marginBottom: 18 }}>
          <div className="card-title">
            <h3>Spaced review due</h3>
            <span className="tag">{dueReviews.length} SKILLS TO REVISIT</span>
          </div>
          <p className="muted">
            A simple reminder schedule based on your previous answers. Review
            intervals are estimates, not official SAT metrics.
          </p>
          {dueReviews.length ? (
            <div className="academy-stack">
              {dueReviews.map((item) => (
                <div className="academy-row" key={item.section + item.category}>
                  <div>
                    <strong>{item.category}</strong>
                    <small className="muted" style={{ display: "block" }}>
                      Due {item.dueOn} · last practiced {item.lastPracticed}
                    </small>
                  </div>
                  <button
                    className="btn primary small"
                    onClick={() => focusPractice(item.category)}
                  >
                    Review now
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">
              Nothing due from your completed reviews. Continue a focused
              practice session to build your schedule.
            </p>
          )}
        </section>
      </details>
    </div>
  );
}
