"use client";
import { ArrowRight } from "lucide-react";

export type DashboardWorkflowStep = {
  id: string;
  title: string;
  description: string;
  context?: string;
  attention?: boolean;
  actionLabel: string;
  onAction: () => void;
};

/** Reusable, accessible workflow steps that call existing authorized screens. */
export function DashboardWorkflow({
  steps,
}: {
  steps: readonly DashboardWorkflowStep[];
}) {
  return (
    <ol className="dash-workflow" aria-label="Workflow steps">
      {steps.map((step) => (
        <li key={step.id} className="dash-workflow__step">
          <div className="dash-workflow__body">
            <strong>{step.title}</strong>
            <p>{step.description}</p>
            {step.context && (
              <span
                className={`dash-workflow__context ${step.attention ? "dash-workflow__context--attention" : ""}`}
              >
                {step.context}
              </span>
            )}
          </div>
          <button
            type="button"
            className="dash-workflow__action"
            onClick={step.onAction}
            aria-label={`${step.actionLabel}: ${step.title}`}
          >
            {step.actionLabel}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ol>
  );
}
