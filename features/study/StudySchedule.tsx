"use client";

import { useMemo, useRef, useState } from "react";
import { displayDate } from "@/lib/client/format";
import { CONCEPT_LESSONS, type ConceptLesson } from "@/lib/domain/concepts";
import { SAT_SKILLS } from "@/lib/domain/sat-skills";
import { masteryRecoveryCycles } from "@/lib/domain/mastery-cycle";
import { smartRevision } from "@/lib/domain/smart-revision";
import { isDateKey, localDateKey } from "@/lib/domain/study";
import {
  assignmentFor,
  applyRecovery,
  duplicateTask,
  insertStudyTask,
  recoveryPreview,
  studyBudget,
  moveRestriction,
  type RecoveryMove,
} from "@/lib/domain/study-recovery";
import type { Data, StudyTask } from "@/lib/domain/types";
import { useLearningFeature } from "@/features/studio/useLearningFeature";
import { useContentExclusions } from "@/features/admin/useContentExclusions";
import type { StudioViewProps } from "@/features/studio/useStudioController";
import type { StudyPanelProps } from "./useStudyCalendar";
import type { useStudyCommitments } from "./useStudyCommitments";
import styles from "./StudySchedule.module.css";

type Props = Pick<StudyPanelProps, "data" | "onChange" | "onToast"> & {
  locked: boolean;
};
type Coursework = ReturnType<typeof useStudyCommitments>;

export function StudySchedule({
  day,
  accountId,
  ...props
}: Props & { day: string; accountId: string | null }) {
  const { blocked, loading, error, reload } = useContentExclusions();
  const [kind, setKind] = useState<"lesson" | "revision">("lesson");
  const [selected, setSelected] = useState("");
  const lessons = CONCEPT_LESSONS.filter(
    (lesson) => !blocked.has("lesson:" + lesson.id),
  );
  const access = useLearningFeature(
    kind === "revision" ? accountId : null,
    "mastery.recovery",
  );
  const skills = useMemo(
    () =>
      accountId && !access.result
        ? []
        : smartRevision(
            props.data,
            access.result?.cycles ?? masteryRecoveryCycles(props.data),
          ),
    [props.data, accountId, access.result],
  );
  const lesson = lessons.find((item) => item.id === selected) ?? lessons[0];
  const skill = skills.find((item) => item.id === selected) ?? skills[0];
  const options = kind === "lesson" ? lessons : skills;
  const current = kind === "lesson" ? lesson : skill;
  return (
    <details className={styles.panel}>
      <summary>Schedule a lesson or revision</summary>
      <div className={styles.content}>
        <div className={styles.fields}>
          <label className="field">
            Activity
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value === "lesson" ? "lesson" : "revision");
                setSelected("");
              }}
            >
              <option value="lesson">Lesson</option>
              <option value="revision">Skill revision</option>
            </select>
          </label>
          {options.length > 0 && !(kind === "lesson" && (loading || error)) && (
            <label className="field">
              {kind === "lesson" ? "Choose a lesson" : "Choose a skill"}
              <select
                value={current.id}
                onChange={(e) => setSelected(e.target.value)}
              >
                {options.map((item) => (
                  <option key={item.id} value={item.id}>
                    {"title" in item
                      ? item.title
                      : (item.ready ? "Due · " : "") + item.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {kind === "lesson" && loading ? (
          <p role="status">Checking lesson availability…</p>
        ) : kind === "lesson" && error ? (
          <p role="alert">
            {error}{" "}
            <button className="btn ghost small" onClick={reload}>
              Retry
            </button>
          </p>
        ) : kind === "revision" && accountId && !access.result ? (
          access.status
        ) : !current ? (
          <p>
            {kind === "lesson"
              ? "No lessons available."
              : "Complete a skill practice set to see your revision schedule."}
          </p>
        ) : (
          <>
            {kind === "revision" && (
              <p>
                {skill.reason} · Due{" "}
                {displayDate(localDateKey(new Date(skill.due)))}
              </p>
            )}
            <ScheduleButton
              {...props}
              day={day}
              lesson={kind === "lesson" ? lesson : undefined}
              skill={kind === "revision" ? skill : undefined}
            />
          </>
        )}
      </div>
    </details>
  );
}

export function ScheduleButton({
  day,
  lesson,
  skill,
  data,
  onChange,
  onToast,
  locked,
}: Props & {
  day: string;
  lesson?: ConceptLesson;
  skill?: (typeof SAT_SKILLS)[number];
}) {
  if (!lesson && !skill) return null;
  const task: StudyTask = {
    id: "",
    createdAt: "",
    done: false,
    scheduledFor: day,
    estimatedMinutes: lesson ? 20 : 10,
    category: lesson ? lesson.category : skill!.domain,
    title: lesson ? "Lesson · " + lesson.title : "Revision · " + skill!.label,
    studyLink: lesson
      ? { kind: "lesson", id: lesson.id }
      : { kind: "revision", id: skill!.id },
  };
  const existing = duplicateTask(data.tasks, task);
  if (existing)
    return (
      <p role="status">
        Already on your checklist
        {existing.scheduledFor
          ? " for " + displayDate(existing.scheduledFor)
          : ""}
        . Move it in Planner or Calendar.
      </p>
    );
  return (
    <button
      type="button"
      className="btn secondary small"
      disabled={locked}
      onClick={() => {
        if (!isDateKey(day) || data.tasks.length >= 5000)
          return onToast("Check your date and the 5,000-task limit.", true);
        const next = {
          ...task,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
        };
        onChange((previous) => insertStudyTask(previous, next));
        onToast("Added to Planner and Calendar. Account save pending.");
      }}
    >
      Schedule {lesson ? "lesson" : "revision"} for {displayDate(day)} ·{" "}
      {task.estimatedMinutes} min
    </button>
  );
}

export function StudyAction({
  task,
  onOpenLesson,
  onFocus,
}: {
  task: StudyTask;
  onOpenLesson: (id: string) => void;
  onFocus: StudioViewProps["focusPractice"];
}) {
  const link = task.studyLink;
  if (!link) return null;
  const skill = SAT_SKILLS.find((item) => item.id === link.id);
  return (
    <button
      className="btn ghost small"
      type="button"
      onClick={() => {
        if (link.kind === "lesson") onOpenLesson(link.id);
        else if (skill)
          onFocus(skill.domain, 5, true, {
            section: skill.section,
            difficulty: "all",
            skill: skill.id,
          });
      }}
    >
      {link.kind === "lesson" ? "Open lesson" : "Start revision"}
    </button>
  );
}

export function MissedSessions({
  data,
  onChange,
  onToast,
  locked,
  coursework,
}: Props & { coursework: Coursework }) {
  const [moves, setMoves] = useState<RecoveryMove[] | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const latest = useRef({ data, locked });
  latest.current = { data, locked };
  const now = new Date();
  const today = localDateKey(now);
  const count = data.tasks.filter(
    (t) => !t.done && t.scheduledFor && t.scheduledFor < today,
  ).length;
  if (!count) return null;
  const days = studyBudget(data, coursework.items, now);
  const byId = new Map(data.tasks.map((t) => [t.id, t]));
  const allocations = new Map<string, number>();
  for (const move of moves ?? []) {
    if (move.to)
      allocations.set(move.to, (allocations.get(move.to) ?? 0) + move.minutes);
  }
  const busy = locked || coursework.loading || checking;
  const selected = moves?.filter((m) => m.to) ?? [];
  let problem = "";
  if (selected.length) {
    try {
      applyRecovery(data, coursework.items, now, selected);
    } catch (cause) {
      problem =
        cause instanceof Error ? cause.message : "Preview your schedule again.";
    }
  }
  async function apply() {
    if (!selected.length || busy || problem) return;
    setChecking(true);
    setError("");
    try {
      const commitments = await coursework.reload();
      const clock = new Date();
      if (latest.current.locked)
        throw new Error("Resolve your save conflict before moving tasks.");
      applyRecovery(latest.current.data, commitments, clock, selected);
      onChange((previous) => {
        try {
          const current = {
            ...previous,
            mockExams: latest.current.data.mockExams,
          };
          const updated = applyRecovery(current, commitments, clock, selected);
          return { ...previous, tasks: updated.tasks };
        } catch {
          return previous;
        }
      });
      setMoves(null);
      onToast("Recovery dates applied. Account save pending.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Check your schedule and try again.",
      );
    } finally {
      setChecking(false);
    }
  }
  return (
    <section aria-label="Missed sessions" className={styles.panel}>
      <div className={styles.fields}>
        <div>
          <h3>
            {count} overdue {count === 1 ? "study task" : "study tasks"}
          </h3>
          <p>
            Find time over the next seven days. Teacher deadlines stay fixed.
          </p>
        </div>
        <button
          type="button"
          className="btn secondary small"
          disabled={busy || !!coursework.error}
          onClick={() => {
            setMoves(
              recoveryPreview(data, coursework.items, new Date()).map(
                (row) => row.move,
              ),
            );
            setError("");
          }}
        >
          {moves ? "Refresh recovery preview" : "Preview recovery"}
        </button>
      </div>
      {coursework.error && (
        <p role="alert">
          Check classroom availability before moving tasks.{" "}
          <button
            className="btn ghost small"
            disabled={busy}
            onClick={coursework.refresh}
          >
            Retry
          </button>
        </p>
      )}
      {moves && (
        <div className={styles.content}>
          <p>
            Free minutes account for your saved schedule, logged practice and
            class sessions. Tasks without a duration use 20 minutes. Manually
            moved tasks stay put unless you select a new date.
          </p>
          {moves.map((move, i) => {
            const task = byId.get(move.id);
            if (!task || task.done || task.scheduledFor !== move.from)
              return null;
            const assigned = task.generatedPlan?.kind === "assignment";
            const item = assignmentFor(task, coursework.items);
            return (
              <div key={task.id} className={styles.row}>
                <div>
                  <strong>{task.title}</strong>
                  <p>
                    {displayDate(move.from)} · {move.minutes} min
                    {task.userScheduled || task.generatedPlan?.userScheduled
                      ? " · Manually moved"
                      : ""}
                    {assigned ? " · Assignment preparation" : ""}
                  </p>
                  {assigned && (
                    <p>
                      {item?.status !== "open"
                        ? "This assignment is no longer open for scheduling."
                        : item.startsAt
                          ? "Fixed deadline · " +
                            new Date(item.startsAt).toLocaleString("en-US")
                          : "No teacher deadline"}
                    </p>
                  )}
                </div>
                <label className="field">
                  New date
                  <select
                    aria-label={"Recovery date for " + task.title}
                    disabled={busy}
                    value={move.to}
                    onChange={(event) => {
                      const to = event.target.value;
                      setMoves(
                        moves.map((m, index) =>
                          index === i ? { ...m, to } : m,
                        ),
                      );
                      setError("");
                    }}
                  >
                    <option value="">Keep original date</option>
                    {days.map((day) => {
                      const left =
                        day.free -
                        (allocations.get(day.day) ?? 0) +
                        (move.to === day.day ? move.minutes : 0);
                      const restriction = moveRestriction(
                        task,
                        day.day,
                        coursework.items,
                        now,
                      );
                      return (
                        <option
                          key={day.day}
                          value={day.day}
                          disabled={left < move.minutes || !!restriction}
                        >
                          {displayDate(day.day)} ·{" "}
                          {restriction
                            ? "Unavailable"
                            : Math.max(left, 0) + " min free"}
                        </option>
                      );
                    })}
                  </select>
                </label>
              </div>
            );
          })}
          {(error || problem) && <p role="alert">{error || problem}</p>}
          {!selected.length && (
            <p role="status">
              No dates selected. Adjust availability or choose a day with room
              for a full session.
            </p>
          )}
          <div className={styles.fields}>
            <button
              className="btn primary"
              type="button"
              disabled={
                busy || !!problem || !!coursework.error || !selected.length
              }
              onClick={apply}
            >
              Apply recovery ({selected.length})
            </button>
            <button
              className="btn ghost"
              type="button"
              disabled={checking}
              onClick={() => setMoves(null)}
            >
              Cancel recovery
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
