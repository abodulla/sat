"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Clock3, Play, ShieldCheck } from "lucide-react";
import type { ExamFormat } from "@/lib/domain/exam-types";
import { MOCK_EXAM_MODULES, SAT_BREAK_SECONDS, SAT_PRACTICE_MODULES } from "@/lib/domain/mock-exams";

type Props = {
  format: ExamFormat;
  busy: boolean;
  onStart: () => void;
  onCancel: () => void;
};

const FORMAT_TITLES: Record<ExamFormat, string> = {
  compact: "Compact SAT-style mock",
  "sat-practice": "Full-length SAT-style practice",
  "adaptive-practice": "Compact adaptive-difficulty practice",
  "sat-adaptive": "Full-length adaptive-difficulty SAT practice",
};

export function ExamLaunchPanel({ format, busy, onStart, onCancel }: Props) {
  const [confirmed, setConfirmed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const fullLength = format === "sat-practice" || format === "sat-adaptive";
  const adaptive = format === "adaptive-practice" || format === "sat-adaptive";
  const modules = fullLength ? SAT_PRACTICE_MODULES : MOCK_EXAM_MODULES;
  const questionCount = modules.reduce((sum, module) => sum + module.count, 0);
  const answerMinutes = Math.round(
    modules.reduce((sum, module) => sum + module.durationSeconds, 0) / 60,
  );
  const breakMinutes = SAT_BREAK_SECONDS / 60;

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <section className="card exam-launch-panel" aria-labelledby="exam-launch-title">
      <div className="exam-launch-top">
        <button type="button" className="btn ghost small" onClick={onCancel} disabled={busy}>
          <ArrowLeft size={15} /> Back to exam formats
        </button>
        <span><ShieldCheck size={14} /> BEFORE YOU START</span>
      </div>
      <div className="exam-launch-intro">
        <h2 id="exam-launch-title" ref={heading} tabIndex={-1}>Before you begin</h2>
        <h3>{FORMAT_TITLES[format]}</h3>
        <p>
          {fullLength
            ? "A complete SAT-length practice session with four timed modules and a scheduled break."
            : "A shorter four-module practice session to check your skills in a timed format."}
          {adaptive
            ? " SAT Studio selects an easier or harder second-module practice set from your first-module accuracy. This is educational difficulty routing, not College Board's official adaptive algorithm."
            : " This format uses a fixed-difficulty question set."}
        </p>
      </div>

      <div className="exam-launch-facts" aria-label="Exam timing summary">
        <div><strong>{questionCount}</strong><span>Questions</span></div>
        <div><strong>{modules.length}</strong><span>Modules</span></div>
        <div><strong>{answerMinutes}</strong><span>Timed minutes</span></div>
        {fullLength && <div><strong>{breakMinutes} min</strong><span>Scheduled break</span></div>}
      </div>

      <section className="exam-launch-schedule" aria-labelledby="exam-launch-schedule-title">
        <h3 id="exam-launch-schedule-title">Your module schedule</h3>
        <ol>
          {modules.map((module, index) => (
            <li key={module.title}>
              <div>
                <strong>{index + 1}. {module.title}</strong>
                <span>{module.count} questions · {module.durationSeconds / 60} minutes</span>
                {fullLength && module.section === "math" && (
                  <small>16 multiple-choice · 6 numeric-entry responses</small>
                )}
              </div>
              <Clock3 size={17} aria-hidden="true" />
            </li>
          ))}
        </ol>
        {fullLength && (
          <p className="muted">
            Allow {answerMinutes + breakMinutes} minutes for timed work and the
            scheduled break. The break follows Reading &amp; Writing Module 2.
            The Math timer starts when you continue.
          </p>
        )}
      </section>

      <section className="exam-launch-rules" aria-labelledby="exam-launch-rules-title">
        <h3 id="exam-launch-rules-title">Important exam rules</h3>
        <ul>
          <li>The timer starts immediately when you begin the first module.</li>
          <li>You can move between questions and flag items within the current module.</li>
          <li>Submitting a module is final; you cannot return to its questions.</li>
          <li>Unanswered questions count as incorrect.</li>
          <li>Answers save individually. Check the server-save indicator and retry any failed saves before leaving.</li>
          <li>Your result shows accuracy on SAT Studio practice questions, not an official SAT scaled score.</li>
        </ul>
      </section>

      <label className="exam-launch-confirmation">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          disabled={busy}
        />
        <span>I understand that the timer starts immediately and submitted modules cannot be reopened.</span>
      </label>

      <div className="exam-launch-actions">
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="btn primary" onClick={onStart}
          disabled={!confirmed || busy}>
          <Play size={16} /> {busy ? "Preparing exam…" : "Begin timed exam"}
        </button>
      </div>
      {busy && <p className="muted" role="status">Preparing your exam and reserving its question set…</p>}
    </section>
  );
}
