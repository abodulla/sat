"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Data } from "@/lib/core";
import {
  localDateKey,
  normalizeStudyPreferences,
  studyPreferences,
} from "@/lib/domain/study";
import {
  applyStudyPlan,
  proposeStudyPlan,
  studyPlanChanges,
  studyPlanIsApplied,
  studyPlanSourceRevision,
  type StudyPlanProposal,
} from "@/lib/domain/study-planning";
import type { useStudyCommitments } from "./useStudyCommitments";
import type { OpenStudyClassroom } from "./CourseworkList";

type Props = {
  data: Data;
  coursework: ReturnType<typeof useStudyCommitments>;
  cloudConflict: string | null;
  evidenceLoading: boolean;
  evidenceError: string | null;
  onChange: (update: (previous: Data) => Data) => void;
  onToast: (message: string, error?: boolean) => void;
  onOpenClassroom: OpenStudyClassroom;
};

const weekdays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export function AdaptiveStudyPlanPanel({
  data,
  coursework,
  cloudConflict,
  evidenceLoading,
  evidenceError,
  onChange,
  onToast,
  onOpenClassroom,
}: Props) {
  const preferences = studyPreferences(data);
  const [minutes, setMinutes] = useState(
    preferences.weekdayMinutes.map(String),
  );
  const [targetDate, setTargetDate] = useState(preferences.targetDate ?? "");
  const [proposal, setProposal] = useState<StudyPlanProposal | null>(null);
  const [pendingApply, setPendingApply] = useState<StudyPlanProposal | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dataRef = useRef(data);
  dataRef.current = data;
  const savedAvailability = preferences.weekdayMinutes.join(",");
  const unsavedPreferences =
    minutes.some(
      (value, index) =>
        value.trim() === "" ||
        Number(value) !== preferences.weekdayMinutes[index],
    ) || targetDate !== (preferences.targetDate ?? "");
  useEffect(() => {
    setMinutes(studyPreferences(data).weekdayMinutes.map(String));
    setTargetDate(data.studyPreferences?.targetDate ?? "");
  }, [savedAvailability, data.studyPreferences?.targetDate]);

  const today = localDateKey();
  const sourceRevision = studyPlanSourceRevision(data, coursework.items, today);
  const stale = Boolean(proposal && proposal.sourceRevision !== sourceRevision);
  const changes = proposal ? studyPlanChanges(data, proposal) : null;
  const alreadyApplied = Boolean(
    proposal && studyPlanIsApplied(data, proposal),
  );

  useEffect(() => {
    if (!pendingApply) return;
    if (studyPlanIsApplied(data, pendingApply)) {
      setPendingApply(null);
      setProposal(null);
      onToast(
        "Study plan applied. Your workspace save status shows when the changes are synchronized.",
      );
    } else {
      setPendingApply(null);
      setError(
        "Your study data changed while the plan was being applied. Preview it again before continuing.",
      );
    }
  }, [data, pendingApply, sourceRevision, onToast]);

  function savePreferences(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (cloudConflict)
      return setError(
        "Resolve the workspace sync conflict before saving availability.",
      );
    const value = normalizeStudyPreferences({
      weekdayMinutes: minutes.map((value) =>
        value.trim() === "" ? Number.NaN : Number(value),
      ),
      ...(targetDate ? { targetDate } : {}),
    });
    if (!value)
      return setError(
        "Choose 0–240 whole minutes for each day and a valid target date.",
      );
    if (value.targetDate && value.targetDate < localDateKey())
      return setError("Choose today or a future target date.");
    onChange((previous) => ({ ...previous, studyPreferences: value }));
    onToast(
      "Study availability updated. Cloud sync pending. Preview a plan to review the schedule.",
    );
  }

  async function previewPlan() {
    setBusy(true);
    setError("");
    try {
      const commitments = await coursework.reload();
      setProposal(
        proposeStudyPlan(dataRef.current, commitments, localDateKey()),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not prepare a study plan.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function applyProposal() {
    if (!proposal || busy || cloudConflict || evidenceLoading || evidenceError)
      return;
    const approved = proposal;
    setBusy(true);
    setError("");
    try {
      const commitments = await coursework.reload();
      const day = localDateKey();
      const now = new Date().toISOString();
      // Check the fresh server commitments before enqueueing a functional merge.
      applyStudyPlan(dataRef.current, approved, commitments, day, now);
      onChange((previous) => {
        try {
          // The updater receives the bounded workspace cache; keep archived
          // exam evidence in the comparison, but write only the task changes.
          const currentEvidence = {
            ...dataRef.current,
            ...previous,
            mockExams: dataRef.current.mockExams,
          };
          const updated = applyStudyPlan(
            currentEvidence,
            approved,
            commitments,
            day,
            now,
          );
          return { ...previous, tasks: updated.tasks };
        } catch {
          return previous;
        }
      });
      setPendingApply(approved);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not apply the study plan.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="card"
      aria-label="Adaptive study planner"
      style={{ marginBottom: 18 }}
    >
      <div className="card-title">
        <h3>Plan around your available time</h3>
        <span className="tag">REVIEW BEFORE APPLYING</span>
      </div>
      <p className="muted">
        Set the time you can spend on studying and classes. Your next seven days
        will account for completed results, personal tasks, assignment
        deadlines, and classroom sessions.
      </p>
      <form onSubmit={savePreferences}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))",
            gap: 10,
          }}
        >
          {weekdays.map((day, index) => (
            <label className="field" key={day}>
              <span>{day} minutes</span>
              <input
                type="number"
                min={0}
                max={240}
                step={1}
                required
                value={minutes[index]}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setMinutes((previous) =>
                    previous.map((item, at) => (at === index ? value : item)),
                  );
                }}
              />
            </label>
          ))}
        </div>
        <label className="field" style={{ marginTop: 12, maxWidth: 320 }}>
          <span>Target SAT date (optional)</span>
          <input
            type="date"
            min={today}
            max="2200-12-31"
            value={targetDate}
            onChange={(event) => setTargetDate(event.target.value)}
          />
        </label>
        <p className="hint">
          Use 0 for a rest day. Generated preparation stops before your target
          date. Your separate daily practice goal measures completed practice.
        </p>
        <button
          className="btn secondary"
          type="submit"
          disabled={Boolean(cloudConflict) || busy || Boolean(pendingApply)}
        >
          Save availability
        </button>
      </form>
      {cloudConflict && (
        <p role="alert" className="notice">
          Resolve the workspace sync conflict before changing this plan.
        </p>
      )}
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      {!data.studyPreferences && (
        <p className="muted">
          Save your availability to create a schedule based on the time you
          actually have.
        </p>
      )}
      {data.studyPreferences && unsavedPreferences && (
        <p className="hint" role="status">
          Save your availability changes before previewing or applying a plan.
        </p>
      )}
      {coursework.loading && (
        <p role="status" className="muted">
          Loading classroom commitments…
        </p>
      )}
      {coursework.error && (
        <p role="alert" className="notice">
          {coursework.error}
        </p>
      )}
      {(evidenceLoading || evidenceError) && (
        <p role="status" className="notice">
          Your complete exam history must finish loading before a plan can be
          previewed or applied. Use the history retry control above if loading
          failed.
        </p>
      )}
      <div
        className="academy-row"
        style={{ flexWrap: "wrap", gap: 10, marginTop: 16 }}
      >
        <button
          type="button"
          className="btn primary"
          disabled={
            busy ||
            evidenceLoading ||
            Boolean(evidenceError) ||
            Boolean(pendingApply) ||
            unsavedPreferences ||
            coursework.loading ||
            Boolean(cloudConflict) ||
            !data.studyPreferences
          }
          onClick={() => void previewPlan()}
        >
          {busy
            ? "Checking your schedule…"
            : proposal
              ? "Preview updated plan"
              : "Preview my next seven days"}
        </button>
        <small className="muted">
          Proposals change as your saved results and coursework change. Nothing
          is scheduled until you apply.
        </small>
      </div>
      {proposal && (
        <div style={{ marginTop: 18 }} aria-live="polite">
          <div className="card-title">
            <h3>Proposed study schedule</h3>
            <span className="tag">
              {proposal.startsOn} – {proposal.endsOn}
            </span>
          </div>
          <p>
            Your target: <strong>{proposal.targetScore}</strong>.{" "}
            {proposal.recordedScore === null
              ? "Log a practice-test score to include a score baseline."
              : `Latest recorded score: ${proposal.recordedScore}; ${proposal.scoreGap} points below your target.`}{" "}
            These are planning inputs, not a forecast of official SAT results.
          </p>
          {stale && (
            <p className="notice" role="status">
              New results, coursework, or preferences are available. Preview the
              updated plan before applying.
            </p>
          )}
          {proposal.warnings.map((warning) => (
            <p className="hint" key={warning}>
              {warning}
            </p>
          ))}
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <caption>Daily time budget in minutes</caption>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Available</th>
                  <th>Already committed</th>
                  <th>Proposed</th>
                  <th>Unallocated</th>
                </tr>
              </thead>
              <tbody>
                {proposal.days.map((day) => (
                  <tr key={day.date}>
                    <td>{day.date}</td>
                    <td>{day.available}</td>
                    <td>{day.reserved}</td>
                    <td>{day.proposed}</td>
                    <td>
                      {Math.max(0, day.available - day.reserved - day.proposed)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="academy-stack" style={{ marginTop: 14 }}>
            {proposal.tasks.map((task) => (
              <article className="academy-question" key={task.key}>
                <strong>{task.title}</strong>
                <small className="muted" style={{ display: "block" }}>
                  {task.scheduledFor} · {task.estimatedMinutes} min
                </small>
                <p className="muted">{task.reason}</p>
                {task.kind === "assignment" &&
                  task.roomId &&
                  task.assignmentId && (
                    <button
                      type="button"
                      className="btn ghost small"
                      onClick={() =>
                        onOpenClassroom(
                          task.roomId!,
                          task.assignmentId,
                          "activities",
                        )
                      }
                    >
                      Open source assignment
                    </button>
                  )}
              </article>
            ))}
          </div>
          <p>
            {changes?.added} new tasks, {changes?.updated} generated tasks
            updated, and {changes?.removed} generated tasks removed for this
            week. Manual tasks, completed tasks, and tasks you moved yourself
            are preserved.
          </p>
          <p className="hint">
            Up to two focused practice sessions are proposed each day. Checking
            a personal coursework task does not submit the classroom assignment.
          </p>
          <div className="academy-row" style={{ gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn primary"
              disabled={
                busy ||
                evidenceLoading ||
                Boolean(evidenceError) ||
                Boolean(pendingApply) ||
                unsavedPreferences ||
                stale ||
                alreadyApplied ||
                coursework.loading ||
                Boolean(coursework.error) ||
                Boolean(cloudConflict)
              }
              onClick={() => void applyProposal()}
            >
              {alreadyApplied
                ? "Plan already scheduled"
                : pendingApply
                  ? "Applying plan…"
                  : "Apply proposed plan"}
            </button>
            <button
              type="button"
              className="btn ghost"
              disabled={busy || Boolean(pendingApply)}
              onClick={() => setProposal(null)}
            >
              Keep current plan
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
