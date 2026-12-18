"use client";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";

const steps = ["Account", "Role", "Profile", "Goals", "Finish"];

export function SetupProgress({
  step,
  onBack,
}: {
  step: number;
  onBack?: (index: number) => void;
}) {
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const header = document.querySelector(".platinum-auth-header");
    if (!header) return;
    const measure = () => setPinned(header.getBoundingClientRect().bottom <= 0);
    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, []);
  return (
    <nav
      className="platinum-auth-stepbar"
      data-pinned={pinned}
      aria-label="Account creation progress"
      data-step={step + 1}
    >
      <div className="platinum-step-timeline">
        <div className="platinum-step-track" aria-hidden="true">
          <div
            className="platinum-step-fill"
            style={{ width: (step / (steps.length - 1)) * 100 + "%" }}
          />
        </div>
        <ol>
          {steps.map((label, index) => {
            const completed = index < step;
            return (
              <li
                key={label}
                aria-current={step === index ? "step" : undefined}
                data-state={
                  completed
                    ? "complete"
                    : index === step
                      ? "current"
                      : "upcoming"
                }
              >
                <button
                  type="button"
                  disabled={!onBack || !completed}
                  onClick={() => onBack?.(index)}
                  aria-label={
                    completed && onBack
                      ? `Return to step ${index + 1}: ${label}`
                      : `Step ${index + 1} ${label}`
                  }
                >
                  <span className="platinum-step-number">
                    {completed ? (
                      <Check size={20} strokeWidth={3} aria-hidden="true" />
                    ) : (
                      index + 1
                    )}
                  </span>{" "}
                  <span className="platinum-step-label">{label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <span className="platinum-auth-sr-only" role="status" aria-atomic="true">
        {steps[step]}
      </span>
    </nav>
  );
}
