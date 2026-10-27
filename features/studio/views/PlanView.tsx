"use client";
import { Empty, SectionHeading, buttonIcon } from "@/components/ui/StudioUI";
import { startSetup } from "@/features/studio/model";
import { MATH_CATEGORIES, RW_CATEGORIES } from "@/lib/core";
import { spacedReviewSchedule } from "@/lib/domain/revision";
import { ScorePlannerPanel } from "@/features/study/ScorePlannerPanel";
import { ReadinessMapPanel } from "@/features/study/ReadinessMapPanel";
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
>) {
  const dueReviews = spacedReviewSchedule(data).filter(r => r.status === "due").slice(0, 4);
  return (
    <>
      <SectionHeading
        title="Your smarter study plan"
        description="Turn weak areas into focused sessions. Every completed task is progress."
      />
      <ScorePlannerPanel
        key={`${data.target}-${data.tests.length}-${data.tests[data.tests.length - 1]?.id ?? "none"}`}
        data={data}
        onLogTest={() => navigate("add-test")}
        onAddTask={addTask}
      />
      <ReadinessMapPanel data={data} onFocus={focusPractice} />
      <section className="card" style={{marginBottom:18}}>
        <div className="card-title">
          <h3>Spaced review due</h3>
          <span className="tag">{dueReviews.length} SKILLS TO REVISIT</span>
        </div>
        <p className="muted">A simple reminder schedule based on your previous answers. Review intervals are estimates, not official SAT metrics.</p>
        {dueReviews.length ? <div className="academy-stack">
          {dueReviews.map(item=><div className="academy-row" key={item.section+item.category}>
            <div><strong>{item.category}</strong><small className="muted" style={{display:"block"}}>Due {item.dueOn} · last practiced {item.lastPracticed}</small></div>
            <button className="btn primary small" onClick={()=>focusPractice(item.category)}>Review now</button>
          </div>)}
        </div> : <p className="muted">Nothing due from your completed reviews. Continue a focused practice session to build your schedule.</p>}
      </section>
      <div className="grid study-grid">
        <section className="card">
          <div className="card-title">
            <h3>Recommended next sessions</h3>
            <span className="tag lime">PERSONALIZED</span>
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
                title: "Timed mixed SAT practice",
                description: "Switch between sections to build flexibility.",
                category: "Mixed practice",
              },
              {
                title: "Review your last test",
                description:
                  "Study your incorrect answers and log your next goal.",
                category: "Review",
              },
            ].map((r, i) => (
              <div className="recommend" key={i}>
                <div className="badge-icon">{i + 1}</div>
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
                    <small style={{ display: "block" }}>{task.category}</small>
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
      </div>
    </>
  );
}
