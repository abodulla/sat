"use client";
import { DIAGNOSTIC_QUESTION_COUNT } from "@/lib/domain/diagnostic";
import { validTarget } from "@/lib/domain/scores";

type Routine = {
  days: readonly boolean[];
  minutes: number;
  target: number;
  targetDate?: string;
};

/** A read-only preview of the student's selections, before any tasks exist. */
export function StudyRoutinePreview({ days, minutes, target, targetDate }: Routine) {
  const count = days.filter(Boolean).length;
  const exam = targetDate ? new Date(targetDate + "T12:00:00") : null;
  return (
    <div className="platinum-auth-routine-summary">
      <div role="status" aria-atomic="true">
        <strong>{count * minutes} min / week</strong>
        <span>{count} study {count === 1 ? "day" : "days"} × {minutes} minutes</span>
      </div>
      <details className="study-roadmap">
        <summary>Preview your study roadmap</summary>
        <ol>
          <li>
            <strong>Find your starting point</strong>
            After verification, try the {DIAGNOSTIC_QUESTION_COUNT}-question diagnostic to see which skills need practice.
          </li>
          <li>
            <strong>Review your week</strong>
            {count ? <>Plan around {count} {count === 1 ? "session" : "sessions"} of {minutes} minutes. Only tasks you approve go on your calendar.</> : "Select a study day to set your weekly schedule."}
          </li>
          <li>
            <strong>Track your progress</strong>
            Compare your recorded scores{validTarget(target) ? ` with your ${target} goal` : " " + "over time"}
            {exam && Number.isFinite(exam.getTime()) && <> before your planned SAT on <time dateTime={targetDate}>
              {exam.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
            </time></>}.
          </li>
        </ol>
      </details>
    </div>
  );
}
