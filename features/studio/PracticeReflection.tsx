"use client";
import { useState, type Dispatch, type SetStateAction } from "react";
import {
  practiceHints,
  isAssisted,
  replayRows,
  type Reflection,
} from "@/lib/domain/practice-reflection";
import { ChoiceComparison } from "./ChoiceComparison";
import {
  formatMinutes,
  type Category,
  type PracticeRecord,
  type ReviewItem,
} from "@/lib/core";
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
  const hints = practiceHints(category, question.skill);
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
      <ChoiceComparison
        key={id}
        options={question.options}
        selected={practice.answers[id]}
        compare={detail?.compare}
        onCompare={(compare) => update({ compare, compared: true })}
      />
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
              onClick={() => {
                const previous = detail?.hintAt ?? [];
                const elapsed = Math.max(
                  previous.at(-1) ?? 0,
                  Math.floor((Date.now() - practice.start) / 1000),
                );
                update({
                  hint: detail?.hint ? 2 : 1,
                  // Older drafts did not store the first timestamp.
                  hintAt:
                    detail?.hint && !previous.length
                      ? undefined
                      : [...previous, elapsed],
                });
              }}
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

export function ReflectionHistory({
  q,
  detail,
}: {
  q: ReviewItem;
  detail?: Reflection;
}) {
  const hints = detail?.hint
    ? practiceHints(q.category as Category, q.skill)
    : undefined;
  return (
    <>
      <p className="replay-note">
        Your note · {detail?.note || "No note saved"}
      </p>
      {detail?.compare && (
        <p>
          Choices compared ·{" "}
          {detail.compare
            .map((index) => String.fromCharCode(65 + index))
            .join(" and ")}
        </p>
      )}
      <p>
        Confidence · {detail?.confidence ?? "Not recorded"} · {" "}
        {q.guessed && "Guessed · "}
        {(q.reviewRequested || detail?.revisit) && "Marked for review · "}
        {isAssisted(q, detail)
          ? "Assisted · Excluded from independent mastery"
          : "No help recorded"}
      </p>
      {(detail?.selfHelp || (q.assisted && !detail?.hint)) && (
        <p>Help reported by you</p>
      )}
      {hints?.slice(0, detail?.hint ?? 0).map((hint, index) => {
        const at = detail?.hintAt?.[index];
        return (
          <p key={index}>
            <strong>
              Hint {index + 1}
              {at !== undefined && " at " + formatMinutes(at)}
            </strong>{" "}
            · {hint}
          </p>
        );
      })}
    </>
  );
}

export function SessionReplay({ record }: { record: PracticeRecord }) {
  const [step, setStep] = useState(0);
  const rows = replayRows(record);
  const q = rows[step];
  if (!q) return null;
  const detail = record.reflections?.[q.id];
  return (
    <details className="card practice-reflection session-replay">
      <summary>Replay session · {formatMinutes(record.seconds)}</summary>
      <p className="muted">
        Saved result · {record.correct} of {record.total} correct. Replay keeps
        this attempt unchanged.
      </p>
      <div aria-live="polite" aria-atomic="true">
        <strong>
          Question {step + 1} of {rows.length} ·{" "}
          {detail?.seconds === undefined
            ? "Time unavailable"
            : formatMinutes(detail.seconds)}
        </strong>
        {q.passage && <p>{q.passage}</p>}
        <h4>{q.prompt}</h4>
        {q.answerType === "numeric" ? (
          <>
            <p>Your answer · {q.numericResponse || "Unanswered"}</p>
            <p>Correct answer · {q.numericAnswer}</p>
          </>
        ) : (
          <>
            <ol type="A" className="replay-choices">
              {q.options.map((option, i) => (
                <li key={i}>
                  {option}
                  {q.selected === i && <strong>Your answer</strong>}
                  {q.correct === i && <strong>Correct answer</strong>}
                </li>
              ))}
            </ol>
            {q.selected === -1 && <p>Unanswered</p>}
          </>
        )}
        <p>Explanation · {q.explanation}</p>
        <ReflectionHistory q={q} detail={detail} />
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
