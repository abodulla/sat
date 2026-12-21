"use client";
import { useState, type Dispatch, type SetStateAction } from "react";
import {
  practiceHints,
  type Reflection,
} from "@/lib/domain/practice-reflection";
import { formatMinutes, type PracticeRecord } from "@/lib/core";
import type { PracticeSetup } from "./model";

export function PracticeReflection({
  practice,
  setPractice,
  busy,
}: {
  practice: PracticeSetup;
  setPractice: Dispatch<SetStateAction<PracticeSetup>>;
  busy: boolean;
}) {
  const question = practice.questions?.[practice.index];
  if (!question || practice.kind === "diagnostic") return null;
  const { id, category } = question;
  const detail = practice.reflections?.[id];
  const hints = practiceHints(category);
  const update = (patch: Reflection) =>
    setPractice((p) => ({
      ...p,
      reflections: {
        ...p.reflections,
        [id]: { ...p.reflections?.[id], ...patch },
      },
      ...(patch.hint
        ? { assisted: [...new Set([...(p.assisted ?? []), id])] }
        : {}),
    }));
  return (
    <fieldset disabled={busy} className="practice-reflection">
      <legend>Think it through</legend>
      <label className="checkline">
        <input
          type="checkbox"
          checked={detail?.revisit ?? false}
          onChange={(e) => update({ revisit: e.target.checked })}
        />{" "}
        Review this question even if I get it right
      </label>
      <label>
        Explain your step or compare two choices
        <textarea
          rows={2}
          maxLength={600}
          value={detail?.note ?? ""}
          onChange={(e) => update({ note: e.target.value })}
          placeholder="Which choice fits the evidence? Why can you rule another one out?"
        />
      </label>
      {hints && (
        <div>
          <div aria-live="polite">
            {hints.slice(0, detail?.hint ?? 0).map((hint, i) => (
              <p key={i}>
                Hint {i + 1} · {hint}
              </p>
            ))}
          </div>
          {detail?.hint !== 2 && (
            <button
              type="button"
              className="btn ghost small"
              onClick={() => update({ hint: detail?.hint ? 2 : 1 })}
            >
              {detail?.hint ? "Show second hint" : "Show first hint"}
            </button>
          )}
          <small>
            {detail?.hint
              ? " Help recorded. This answer cannot count toward independent mastery."
              : " Using a hint marks this answer as assisted."}
          </small>
        </div>
      )}
    </fieldset>
  );
}

export function SessionReplay({ record }: { record: PracticeRecord }) {
  const [step, setStep] = useState(0);
  const rows = record.review;
  const q = rows?.[step];
  if (!q || !rows || record.kind === "diagnostic") return null;
  const detail = record.reflections?.[q.id];
  return (
    <details className="card practice-reflection">
      <summary>Replay session · {formatMinutes(record.seconds)}</summary>
      <p className="muted">
        Saved result · {record.correct} of {record.total} correct. Replay keeps
        this attempt unchanged.
      </p>
      <div aria-live="polite">
        <strong>
          Question {step + 1} of {rows.length} ·{" "}
          {detail?.seconds === undefined
            ? "Time unavailable"
            : formatMinutes(detail.seconds)}
        </strong>
        {q.passage && <p>{q.passage}</p>}
        <h4>{q.prompt}</h4>
        <p>Your answer · {q.options[q.selected] ?? "Unanswered"}</p>
        <p>Correct answer · {q.options[q.correct]}</p>
        <p>{q.explanation}</p>
        <p>Your note · {detail?.note || "No note saved"}</p>
        <small>
          {q.guessed && "Guessed · "}
          {q.reviewRequested && "Marked for review · "}
          {q.assisted ? "Assisted" : "No help recorded"}
          {detail?.hint && " · Hints used " + detail.hint}
        </small>
      </div>
      <div className="academy-actions">
        <button
          type="button"
          className="btn ghost small"
          disabled={step === 0}
          onClick={() => setStep(step - 1)}
        >
          Previous question
        </button>
        <button
          type="button"
          className="btn primary small"
          disabled={step === rows.length - 1}
          onClick={() => setStep(step + 1)}
        >
          Next question
        </button>
      </div>
    </details>
  );
}
