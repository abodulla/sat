"use client";
import { Head } from "@/features/academy/shared";
import { suggestedSession } from "@/lib/academy";
import type { Data } from "@/lib/core";
export function DailyPlanPanel({
  data,
  locked,
  onAddTask,
  onFocus,
}: {
  data: Data;
  locked?: boolean;
  onAddTask: (title: string, category: string) => void;
  onFocus: (category: string) => void;
}) {
  const { items: plan, basis } = suggestedSession(data);
  const reason =
    basis === "mistakes"
      ? "Start with a topic from your unresolved mistakes. Practice with fresh questions to check your understanding."
      : basis === "accuracy"
        ? "Your first topic has the lowest accuracy in your recorded practice."
        : "Start with Reading & Writing and Math. Complete a practice set to get suggestions based on your results.";
  return (
    <>
      <Head title="Optional extended session" description={reason} />
      <div className="card">
        <div className="card-title">
          <h3>
            {basis === "starter"
              ? "Your starter 60-minute plan"
              : "Your personalized 60-minute plan"}
          </h3>
        </div>
        <div className="academy-stack">
          {plan.map((x, i) => {
            const added = data.tasks.some(
              (task) =>
                task.title === x.title &&
                task.category === x.category &&
                !task.done,
            );
            return (
              <div className="academy-planner-item" key={x.title}>
                <span className="academy-plan-number">0{i + 1}</span>
                <div>
                  <strong>{x.title}</strong>
                  <p className="muted">
                    {x.category} · {x.minutes} minutes
                  </p>
                </div>
                <div className="academy-actions">
                  <button
                    className="btn ghost small"
                    disabled={locked || added}
                    onClick={() => onAddTask(x.title, x.category)}
                  >
                    {added ? "On checklist" : "Add to checklist"}
                  </button>
                  {x.action === "practice" && (
                    <button
                      className="btn primary small"
                      onClick={() => onFocus(x.category)}
                    >
                      Practice
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
