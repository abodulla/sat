"use client";
import { Head, Note } from "@/features/academy/shared";
import { personalizedPlan } from "@/lib/academy";
import type { Data } from "@/lib/core";
export function DailyPlanPanel({
  data,
  onAddTask,
  onFocus,
}: {
  data: Data;
  onAddTask: (title: string, category: string) => void;
  onFocus: (category: string) => void;
}) {
  const plan = personalizedPlan(data);
  return (
    <>
      <Head
        title="Today's Smart Plan"
        description="A balanced set of short sessions based on your recorded mistakes and accuracy."
      />
      <div className="card">
        <div className="card-title">
          <h3>Your personalized 60-minute plan</h3>
          <span className="tag lime">ADAPTS TO YOUR RESULTS</span>
        </div>
        <div className="academy-stack">
          {plan.map((x, i) => (
            <div className="academy-planner-item" key={i}>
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
                  onClick={() => onAddTask(x.title, x.category)}
                >
                  Add to checklist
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
          ))}
        </div>
        <Note>
          Recommendations use transparent accuracy-based rules. Complete
          sessions regularly to improve the plan.
        </Note>
      </div>
    </>
  );
}
