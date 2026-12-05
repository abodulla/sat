"use client";
import { Empty, SectionHeading, buttonIcon } from "@/components/ui/StudioUI";
import { startSetup } from "@/features/studio/model";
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
import { ArrowRight, Plus, Trash2 } from "lucide-react";

import type { StudioViewProps } from "../useStudioController";
export function PlanView({
  weakest,
  addTask,
  navigate,
  setPractice,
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
  | "weakest"
  | "addTask"
  | "navigate"
  | "setPractice"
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
    <>
      <SectionHeading
        title="Study Planner"
        description="Manage your checklist and schedule practice around upcoming commitments."
      />
      <div className="grid study-grid planner-checklist">
        <section className="card">
          <div className="card-title">
            <h3>Your checklist</h3>
            <span className="tag">
              {completed} / {data.tasks.length} DONE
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
            <div style={{ display: "flex", gap: 8, marginTop: 9 }}>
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
              <Empty
                title="A fresh start"
                detail="Add your first study task or choose a recommendation."
              />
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
        <section className="card">
          <div className="card-title">
            <h3>Quick study actions</h3>
          </div>
          <div className="cards-spaced">
            {[
              {
                title: weakest
                  ? `Target ${weakest}`
                  : "Complete a baseline set",
                description: "Practice questions and read each explanation.",
                category: weakest ?? "Mixed practice",
              },
              {
                title: "Mixed SAT practice",
                description: "Switch between sections to build flexibility.",
                category: "Mixed practice",
              },
              {
                title: "Review your last test",
                description:
                  "Study your incorrect answers and log your next goal.",
                category: "Review",
              },
            ].map((r) => (
              <div className="recommend" key={r.title}>
                <div style={{ flex: 1 }}>
                  <h4>{r.title}</h4>
                  <p>{r.description}</p>
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      flexWrap: "wrap",
                      marginTop: 11,
                    }}
                  >
                    <button
                      className="btn ghost small"
                      onClick={() => addTask(r.title, r.category)}
                    >
                      <Plus size={13} /> Add to tasks
                    </button>
                    <button
                      className="btn small primary"
                      onClick={() =>
                        r.category === "Review"
                          ? navigate("history")
                          : r.category === "Mixed practice"
                            ? (setPractice({ ...startSetup(), section: "all" }),
                              navigate("practice"))
                            : focusPractice(r.category)
                      }
                    >
                      Start {buttonIcon(ArrowRight)}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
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
      <section
        className="card"
        style={{ marginBottom: 18 }}
        aria-label="Upcoming classroom commitments"
      >
        <div className="card-title">
          <h3>Classroom deadlines & sessions</h3>
          <button
            type="button"
            className="btn ghost small"
            disabled={coursework.loading}
            onClick={coursework.refresh}
          >
            Refresh coursework
          </button>
        </div>
        {mode !== "cloud" ? (
          <p className="muted">
            Sign in to include your approved classrooms. Your personal study
            plan remains available.
          </p>
        ) : coursework.loading ? (
          <p role="status">Loading coursework…</p>
        ) : (
          <CourseworkList
            items={upcoming}
            onOpenClassroom={openClassroom}
            emptyText={
              coursework.error
                ? "Some coursework is unavailable. Refresh to try again."
                : "No upcoming classroom sessions or assignments."
            }
          />
        )}
        <button
          type="button"
          className="btn secondary small"
          style={{ marginTop: 12 }}
          onClick={() => navigate("calendar")}
        >
          Open study calendar
        </button>
      </section>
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
    </>
  );
}
