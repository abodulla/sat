"use client";

/** Exam-only progress. The server-backed controller owns timing and submission. */
const stages = [
  { label: "Reading & Writing", detail: "Module 1" },
  { label: "Reading & Writing", detail: "Module 2" },
  { label: "Scheduled break", detail: "10 minutes" },
  { label: "Math", detail: "Module 1" },
  { label: "Math", detail: "Module 2" },
] as const;

export function ExamJourney({
  moduleIndex,
  isBreak,
}: {
  moduleIndex: number;
  isBreak: boolean;
}) {
  const currentStep = isBreak
    ? 2
    : Math.max(0, Math.min(3, moduleIndex)) + (moduleIndex >= 2 ? 1 : 0);

  return (
    <ol className="exam-session-journey" aria-label="Digital SAT practice module sequence">
      {stages.map((stage, index) => {
        const state = index < currentStep ? "complete" : index === currentStep ? "current" : "upcoming";
        return (
          <li
            key={index}
            className={`exam-session-journey__stage is-${state}`}
            aria-current={state === "current" ? "step" : undefined}
          >
            <span className="exam-session-journey__marker" aria-hidden="true">
              {state === "complete" ? "✓" : index + 1}
            </span>
            <span className="exam-session-journey__label">
              <strong>{stage.label}</strong>
              <small>{stage.detail}</small>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
