"use client";
import { useState, useEffect } from "react";
import { SAT_SKILLS } from "@/lib/domain/sat-skills";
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
  openLessonForMistake,
  cloudConflict,
  openClassroom,
}: Pick<
  StudioViewProps,
  | "data"
  | "addTask"
  | "focusPractice"
  | "accountId"
  | "navigate"
  | "openLessonForMistake"
  | "cloudConflict"
  | "openClassroom"
>) {
  const coursework = useStudyCommitments(Boolean(accountId), accountId);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const clock = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(clock);
  }, []);
  const { minutes, availability, choices } = dailyPriority(
    data,
    coursework.items,
    now,
  );
  return (
    <>
      <section
        className="card"
        aria-label="Daily priority"
        style={{
          display: "grid",
          gap: 12,
          padding: 20,
          overflowWrap: "anywhere",
        }}
      >
        <span className="muted">
          Today · {minutes} of {availability} minutes free for extra study
        </span>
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
        {choices.map(
          (
            { label, reason, action, commitment, category, skill, lessonId },
            i,
          ) => (
            <div
              key={action + ":" + i}
              style={{
                display: "grid",
                justifyItems: "start",
                gap: 8,
                minWidth: 0,
              }}
            >
              {i === 0 ? (
                <h2>Start here</h2>
              ) : (
                i === 1 && <h3>Other options</h3>
              )}
              <p>{reason}</p>
              <button
                className={i === 0 ? "btn primary" : "btn ghost small"}
                style={{ whiteSpace: "normal", maxWidth: "100%" }}
                onClick={() => {
                  const topic = SAT_SKILLS.find((item) => item.id === skill);
                  if (lessonId) return openLessonForMistake(lessonId);
                  if (action === "classroom" && commitment)
                    openClassroom(
                      commitment.roomId,
                      commitment.source === "assignment"
                        ? commitment.id
                        : undefined,
                      commitment.source === "event" ? "calendar" : "activities",
                    );
                  else if (action === "focus" && category)
                    focusPractice(
                      category,
                      minutes <= 10 ? 5 : 8,
                      Boolean(topic),
                      topic
                        ? {
                            section: topic.section,
                            difficulty: "all",
                            skill: topic.id,
                          }
                        : undefined,
                    );
                  else if (action !== "classroom" && action !== "focus")
                    navigate(action);
                }}
              >
                {label}
              </button>
            </div>
          ),
        )}
        {choices.length === 1 && (
          <div>
            <h3>Other options</h3>
            <p>
              Check your calendar for the next study day or a classroom
              deadline.
            </p>
            <button
              type="button"
              className="btn ghost small"
              onClick={() => navigate("calendar")}
            >
              Open calendar
            </button>
          </div>
        )}
      </section>
      <DailyPlanPanel
        locked={Boolean(cloudConflict)}
        data={data}
        onAddTask={addTask}
        onFocus={focusPractice}
      />
    </>
  );
}
