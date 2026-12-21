"use client";
import { DailyPlanPanel } from "@/features/academy/DailyPlanPanel";
import { useStudyCommitments } from "@/features/study/useStudyCommitments";
import { dailyPriority } from "@/lib/domain/daily-priority";
import type { StudioViewProps } from "../useStudioController";

export function DailyView({
  data,
  addTask,
  focusPractice,
  accountId,
  navigate,
  openClassroom,
}: Pick<
  StudioViewProps,
  | "data"
  | "addTask"
  | "focusPractice"
  | "accountId"
  | "navigate"
  | "openClassroom"
>) {
  const coursework = useStudyCommitments(Boolean(accountId), accountId);
  const { minutes, choices } = dailyPriority(
    data,
    coursework.items,
    new Date(),
  );
  return (
    <>
      <section className="card" aria-label="Daily priority">
        <span className="muted">Today · {minutes} minutes available</span>
        {coursework.loading && (
          <p role="status">Checking classroom deadlines…</p>
        )}
        {coursework.error && (
          <p role="alert">
            {coursework.error}{" "}
            <button className="btn ghost small" onClick={coursework.refresh}>
              Retry
            </button>
          </p>
        )}
        {choices.map(({ label, reason, action, commitment, category }, i) => (
          <div key={action}>
            {i === 0 ? <h2>Start here</h2> : i === 1 && <h3>Other options</h3>}
            <p>{reason}</p>
            <button
              className={i === 0 ? "btn primary" : "btn ghost small"}
              onClick={() => {
                if (action === "classroom" && commitment)
                  openClassroom(commitment.roomId, commitment.id);
                else if (action === "focus" && category)
                  focusPractice(category, minutes <= 10 ? 5 : 8);
                else if (action !== "classroom" && action !== "focus")
                  navigate(action);
              }}
            >
              {label}
            </button>
          </div>
        ))}
      </section>
      <DailyPlanPanel data={data} onAddTask={addTask} onFocus={focusPractice} />
    </>
  );
}
