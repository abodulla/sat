"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { Head } from "@/features/academy/shared";
import { suggestedSession } from "@/lib/academy";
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
  const { t: ui } = useInterfaceLanguage();
  const { items: plan, basis } = suggestedSession(data);
  const reason =
    basis === "mistakes"
      ? "Start with a topic from your unresolved mistakes. Practice with fresh questions to check your understanding."
      : basis === "accuracy"
        ? "Your first topic has the lowest accuracy in your recorded practice."
        : "Start with Reading & Writing and Math. Complete a practice set to get suggestions based on your results.";
  return (
    <>
      <Head title={ui("Today’s suggested session")} description={reason} />
      <div className="card">
        <div className="card-title">
          <h3>
            {basis === "starter"
              ? ui("Your starter 60-minute plan")
              : ui("Your personalized 60-minute plan")}
          </h3>
        </div>
        <div className="academy-stack">
          {plan.map((x, i) => (
            <div className="academy-planner-item" key={x.title}>
              <span className="academy-plan-number">0{i + 1}</span>
              <div>
                <strong>{x.title}</strong>
                <p className="muted">
                  {x.category} · {x.minutes} {ui("minutes")}
                </p>
              </div>
              <div className="academy-actions">
                <button
                  className="btn ghost small"
                  onClick={() => onAddTask(x.title, x.category)}
                >
                  {ui("Add to checklist")}
                </button>
                {x.action === "practice" && (
                  <button
                    className="btn primary small"
                    onClick={() => onFocus(x.category)}
                  >
                    {ui("Practice")}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
