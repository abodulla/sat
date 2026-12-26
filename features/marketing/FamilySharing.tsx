"use client";
import { useState } from "react";
import {
  guardianScopes,
  privatePermissions,
  type GuardianScope,
} from "@/lib/domain/consent-links";
import styles from "./FamilySharing.module.css";

const examples: Record<GuardianScope, string> = {
  scores: "Last practice exam · 41 of 54 Reading and Writing questions correct",
  activity: "Study log · 25 minutes of algebra practice",
  assignments: "Classwork · Linear functions quiz submitted",
  attendance: "Attendance · Present at Tuesday’s workshop",
  calendar: "Calendar · Review flashcards on Thursday",
};

export function FamilySharing() {
  const [grants, setGrants] = useState([
    privatePermissions,
    privatePermissions,
  ]);
  const [index, choose] = useState(0);
  const [prediction, predict] = useState<boolean>();
  const visible = guardianScopes.filter((s) => grants[index][s]);
  function update(scope?: GuardianScope) {
    setGrants((all) =>
      all.map((old, i) =>
        i !== index
          ? old
          : scope
            ? { ...old, [scope]: !old[scope] }
            : { ...privatePermissions },
      ),
    );
  }
  return (
    <section
      className={styles.preview}
      id="sharing-preview"
      tabIndex={-1}
      aria-labelledby="sharing-title"
    >
      <div>
        <h2 id="sharing-title">Try family sharing</h2>
        <p>
          Fictional example. As the student, choose what each guardian can see.
          Your selections stay on this page.
        </p>
        <label>
          Preview for{" "}
          <select
            value={index}
            onChange={(e) => choose(Number(e.target.value))}
          >
            <option value="0">Guardian A</option>
            <option value="1">Guardian B</option>
          </select>
        </label>
        <fieldset>
          <legend>Student permissions</legend>
          {guardianScopes.map((s) => (
            <label key={s}>
              <input
                type="checkbox"
                checked={grants[index][s]}
                onChange={() => update(s)}
              />
              {s === "activity"
                ? "Study activity"
                : s[0].toUpperCase() + s.slice(1)}
            </label>
          ))}
        </fieldset>
        <button
          type="button"
          className="public-button public-button--outline"
          disabled={!visible.length}
          onClick={() => update()}
        >
          Revoke all for this guardian
        </button>
      </div>
      <div className={styles.view} aria-live="polite" aria-atomic="true">
        <h3>{"Guardian " + (index ? "B" : "A") + " sees"}</h3>
        {visible.length ? (
          visible.map((s) => <p key={s}>{examples[s]}</p>)
        ) : (
          <p>No shared records.</p>
        )}
        <fieldset>
          <legend>With attendance on, will turning off scores hide attendance?</legend>
          <button type="button" aria-pressed={prediction === true} onClick={() => predict(true)}>Yes</button>
          <button type="button" aria-pressed={prediction === false} onClick={() => predict(false)}>No</button>
        </fieldset>
        {prediction !== undefined && <p>
          {prediction ? "Turning off scores leaves attendance visible." : "Correct. Attendance stays visible."}
          {" "}Each permission works independently for each guardian. Try changing Scores and Attendance.
        </p>}
      </div>
    </section>
  );
}
