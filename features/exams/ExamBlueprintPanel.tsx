"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useEffect, useState } from "react";
import type { ExamBlueprint, ExamQuestionCoverage } from "@/lib/domain/exam-blueprints";

type BlueprintWithCoverage = ExamBlueprint & {
  coverage: ExamQuestionCoverage;
  availableInStudio: boolean;
};

export function ExamBlueprintPanel() {
  const { t: ui } = useInterfaceLanguage();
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
    <section className="card" aria-label={ui("Digital SAT exam blueprint")}>
      <div className="card-title">
        <h3>{ui("Full exam blueprints")}</h3>
        <span className="tag">{ui("PRACTICE & ROADMAP")}</span>
      </div>
      <p className="muted">
        {ui("Compare the Digital SAT structure with the questions currently available in SAT Studio. Studio practice is independent and does not provide official College Board adaptive routing or scaled scoring.")}
      </p>
      {error && <p role="alert" className="muted">{error}</p>}
      {!error && !plans.length && <p className="muted">{ui("Loading exam structures…")}</p>}
      <div className="exam-module-grid">
        {plans.map((plan) => (
          <article className="exam-module-description" key={plan.id}>
            <h4>{plan.title}</h4>
            <p>{plan.coverage.totalQuestions} {ui("questions ·")} {plan.coverage.totalMinutes} {ui("minutes")}</p>
            <p className="muted">{plan.description}</p>
            {plan.modules.map((module) => (
              <div key={module.title}>
                <p>
                  <strong>{module.title}</strong>: {module.questions} {ui("questions /")} {module.minutes} {ui("min")}
                </p>
                {module.section === "math" && (
                  <p className="muted">
                    {module.multipleChoiceQuestions ?? module.questions - (module.numericQuestions ?? 0)} {ui("multiple-choice")}
                    {" · "}{module.numericQuestions ?? 0} {ui("numeric-entry")}
                  </p>
                )}
              </div>
            ))}
            {plan.domainTargets && (
              <section className="exam-blueprint-domains" aria-label={ui("SAT content-domain targets")}>
                <strong>{ui("Content-domain targets per full attempt")}</strong>
                <div className="exam-blueprint-domain-grid">
                  {plan.domainTargets.map((section) => (
                    <div className="exam-blueprint-domain-card" key={section.section}>
                      <div className="exam-blueprint-domain-heading">
                        <h5>{section.title}</h5>
                        <span>{section.domains.reduce((sum, domain) => sum + domain.questions, 0)} {ui("questions")}</span>
                      </div>
                      {section.domains.map((domain) => (
                        <div className="exam-blueprint-domain-row" key={domain.category}>
                          <span>{domain.category}</span>
                          <strong>{domain.questions} · {domain.percentage}%</strong>
                        </div>
                      ))}
                      <a href={section.sourceUrl} target="_blank" rel="noopener noreferrer">
                        {ui("College Board domain specifications")}
                      </a>
                    </div>
                  ))}
                </div>
                <p className="muted">
                  {ui("Whole-question targets are rounded to fit the 98-question structure. SAT Studio uses these targets to balance each full-length attempt.")}
                </p>
              </section>
            )}
            <div className="exam-blueprint-coverage" aria-label={ui("Available question coverage")}>
              <strong>{ui("Question coverage for one complete attempt")}</strong>
              <p>
                {ui("Reading & Writing:")} {plan.coverage.available.rw}/{plan.coverage.required.rw}
              </p>
              <p>
                {ui("Math multiple-choice:")} {plan.coverage.availableMathTypes.multipleChoice}/
                {plan.coverage.requiredMathTypes.multipleChoice}
              </p>
              <p>
                {ui("Math numeric-entry:")} {plan.coverage.availableMathTypes.numeric}/
                {plan.coverage.requiredMathTypes.numeric}
              </p>
              {plan.availableInStudio ? (
                <p className="muted">
                  {ui("Enough questions are available for one complete attempt. Questions do not repeat within an attempt, but may appear again in a later attempt.")}
                </p>
              ) : (
                <p className="muted">
                  {ui("Additional questions needed:")} {plan.coverage.shortage.rw} {ui("Reading & Writing,")}
                  {" "}{plan.coverage.shortageMathTypes.multipleChoice} {ui("Math multiple-choice,")}
                  {" "}{plan.coverage.shortageMathTypes.numeric} {ui("Math numeric-entry.")}
                </p>
              )}
            </div>
            <p>
              <strong>
                {plan.id === "sat" && plan.availableInStudio
                  ? ui("SAT-length practice: Available above (independent, not official).")
                  : ui("Full simulation: Not available yet.")}
              </strong>
            </p>
            <a
              href={plan.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn ghost small"
            >
              {ui("Official exam structure")}
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
