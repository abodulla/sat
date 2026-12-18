"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
  const { t: ui } = useInterfaceLanguage();
  const count = days.filter(Boolean).length;
  const exam = targetDate ? new Date(targetDate + "T12:00:00") : null;
  return (
    <div className="platinum-auth-routine-summary">
      <div role="status" aria-atomic="true">
        <strong>{count * minutes} {ui("min / week")}</strong>
        <span>{count} {ui("study")} {count === 1 ? ui("day") : ui("days")} × {minutes} {ui("minutes")}</span>
      </div>
      <details className="study-roadmap">
        <summary>{ui("Preview your study roadmap")}</summary>
        <ol>
          <li>
            <strong>{ui("Find your starting point")}</strong>
            {ui("After verification, try the")} {DIAGNOSTIC_QUESTION_COUNT}{ui("-question diagnostic to see which skills need practice.")}
          </li>
          <li>
            <strong>{ui("Review your week")}</strong>
            {count ? <>{ui("Plan around")} {count} {count === 1 ? ui("session") : ui("sessions")} {ui("of")} {minutes} {ui("minutes. Only tasks you approve go on your calendar.")}</> : ui("Select a study day to set your weekly schedule.")}
          </li>
          <li>
            <strong>{ui("Track your progress")}</strong>
            {ui("Compare your recorded scores")}{validTarget(target) ? ` with your ${target} goal` : " " + ui("over time")}
            {exam && Number.isFinite(exam.getTime()) && <> {ui("before your planned SAT on")} <time dateTime={targetDate}>
              {exam.toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" })}
            </time></>}.
          </li>
        </ol>
      </details>
    </div>
  );
}
