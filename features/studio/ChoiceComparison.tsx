"use client";

import { useState } from "react";
import type { Reflection } from "@/lib/domain/practice-reflection";
import "./choice-comparison.css";

type Pair = NonNullable<Reflection["compare"]>;
const letter = (index: number) => String.fromCharCode(65 + index);

export function ChoiceComparison({
  options,
  selected,
  compare,
  onCompare,
  solution,
}: {
  options: string[];
  selected?: number;
  compare?: Pair;
  onCompare?: (pair: Pair | undefined) => void;
  solution?: { correct: number; explanation: string };
}) {
  const [alternative, setAlternative] = useState<number>();
  if (options.length < 2) return null;
  const correct = solution?.correct;
  const first =
    selected !== undefined && selected >= 0 && selected < options.length
      ? selected
      : 0;
  const other = [alternative, selected, ...(compare ?? []), 0, 1].find(
    (id): id is number =>
      id !== undefined && id >= 0 && id < options.length && id !== correct,
  )!;
  const pair = solution ? [solution.correct, other] : compare;

  if (!pair) {
    return (
      <button
        type="button"
        className="btn ghost small"
        onClick={() => onCompare?.([first, first === 0 ? 1 : 0])}
      >
        Compare two choices
      </button>
    );
  }
  return (
    <div
      className="choice-comparison"
      role="group"
      aria-label="Compare answer choices"
    >
      <div className="choice-comparison-pair">
        {pair.map((id, slot) => (
          <div key={slot}>
            {solution && slot === 0 ? (
              <strong>Correct · {letter(id)}</strong>
            ) : (
              <label>
                {solution
                  ? "Alternative"
                  : slot
                    ? "Second choice"
                    : "First choice"}
                <select
                  className="input"
                  value={id}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (solution) setAlternative(value);
                    else
                      onCompare?.(slot ? [pair[0], value] : [value, pair[1]]);
                  }}
                >
                  {options.map((_, index) => (
                    <option
                      key={index}
                      disabled={pair[1 - slot] === index}
                      value={index}
                    >
                      {letter(index)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <p>{options[id]}</p>
            {selected === id && <small>Your answer</small>}
          </div>
        ))}
      </div>
      {solution ? (
        <p>
          Why {letter(solution.correct)} fits instead of {letter(other)} ·{" "}
          {solution.explanation}
        </p>
      ) : (
        <button
          type="button"
          className="btn ghost small"
          onClick={() => onCompare?.(undefined)}
        >
          Clear comparison
        </button>
      )}
    </div>
  );
}

export function CompareWithSolution(
  props: Parameters<typeof ChoiceComparison>[0],
) {
  if (props.options.length < 2) return null;
  return (
    <details className="choice-review">
      <summary>Compare answer choices</summary>
      <ChoiceComparison {...props} />
    </details>
  );
}
