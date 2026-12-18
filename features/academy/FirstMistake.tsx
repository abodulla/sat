"use client";
import { useState } from "react";
import { explainSteps } from "@/lib/domain/first-mistake";

export function FirstMistake({ draft }: { draft: (text: string) => void }) {
  const [work, setWork] = useState(""),
    [checked, check] = useState(false);
  return (
    <details className="tutor-selected-question">
      <summary>First Mistake Detection</summary>
      <div lang="en" dir="ltr">
        <label className="field">
          Write a linear equation, then one step per line. This check runs on
          your device.
          <textarea
            dir="ltr"
            rows={5}
            maxLength={1200}
            value={work}
            placeholder={"3x + 2 = 14\n3x = 12\nx = 4"}
            onChange={(e) => {
              setWork(e.target.value);
              check(false);
            }}
          />
        </label>
        <button
          className="btn secondary"
          type="button"
          onClick={() => check(true)}
        >
          Check my steps
        </button>
        <p role="status">{checked ? explainSteps(work) : ""}</p>
        {checked && work.trim() && (
          <button
            className="btn ghost"
            type="button"
            onClick={() =>
              draft("Check my steps and give one hint." + "\n" + work)
            }
          >
            Copy to Tutor draft
          </button>
        )}
      </div>
    </details>
  );
}
