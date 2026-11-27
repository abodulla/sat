"use client";

import { useEffect, useState } from "react";
import type { ExamBlueprint, ExamQuestionCoverage } from "@/lib/domain/exam-blueprints";

type BlueprintWithCoverage = ExamBlueprint & {
  coverage: ExamQuestionCoverage;
  availableInStudio: boolean;
};

export function ExamBlueprintPanel() {
  const [plans, setPlans] = useState<BlueprintWithCoverage[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/exams/blueprints", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) throw Error("Exam structure is temporarily unavailable.");
        return response.json() as Promise<{ blueprints: BlueprintWithCoverage[] }>;
      })
      .then((result) => setPlans(result.blueprints))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : "Could not load exam structure.");
      });
    return () => controller.abort();
  }, []);

  return (
    <section className="card" aria-label="Digital SAT exam blueprint">
      <div className="card-title">
        <h3>Full exam blueprints</h3>
        <span className="tag">PRACTICE & ROADMAP</span>
      </div>
      <p className="muted">
        Compare the Digital SAT structure with the original questions currently
        available in SAT Studio. Studio practice is independent and does not
        provide official College Board adaptive routing or scaled scoring.
      </p>
      {error && <p role="alert" className="muted">{error}</p>}
      {!error && !plans.length && <p className="muted">Loading exam structures…</p>}
      <div className="exam-module-grid">
        {plans.map((plan) => (
          <article className="exam-module-description" key={plan.id}>
            <h4>{plan.title}</h4>
            <p>{plan.coverage.totalQuestions} questions · {plan.coverage.totalMinutes} minutes</p>
            <p className="muted">{plan.description}</p>
            {plan.modules.map((module) => (
              <div key={module.title}>
                <p>
                  <strong>{module.title}</strong>: {module.questions} questions / {module.minutes} min
                </p>
                {module.section === "math" && (
                  <p className="muted">
                    {module.multipleChoiceQuestions ?? module.questions - (module.numericQuestions ?? 0)} multiple-choice
                    {" · "}{module.numericQuestions ?? 0} numeric-entry
                  </p>
                )}
              </div>
            ))}
            <div className="exam-blueprint-coverage" aria-label="Current original question coverage">
              <strong>Question coverage for one complete attempt</strong>
              <p>
                Reading &amp; Writing: {plan.coverage.available.rw}/{plan.coverage.required.rw}
              </p>
              <p>
                Math multiple-choice: {plan.coverage.availableMathTypes.multipleChoice}/
                {plan.coverage.requiredMathTypes.multipleChoice}
              </p>
              <p>
                Math numeric-entry: {plan.coverage.availableMathTypes.numeric}/
                {plan.coverage.requiredMathTypes.numeric}
              </p>
              {plan.availableInStudio ? (
                <p className="muted">
                  Enough questions are available for one complete attempt. Questions
                  do not repeat within an attempt, but may appear again in a later attempt.
                </p>
              ) : (
                <p className="muted">
                  Additional questions needed: {plan.coverage.shortage.rw} Reading &amp; Writing,
                  {" "}{plan.coverage.shortageMathTypes.multipleChoice} Math multiple-choice,
                  {" "}{plan.coverage.shortageMathTypes.numeric} Math numeric-entry.
                </p>
              )}
            </div>
            <p>
              <strong>
                {plan.id === "sat" && plan.availableInStudio
                  ? "SAT-length practice: Available above (independent, not official)."
                  : "Full simulation: Not available yet."}
              </strong>
            </p>
            <a
              href={plan.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn ghost small"
            >
              Official exam structure
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
