"use client";
import { useState } from "react";
import { MathResponsePanel } from "@/features/exams/MathResponsePanel";
import { satSkills } from "@/lib/domain/sat-skills";
import { SectionHeading, buttonIcon } from "@/components/ui/StudioUI";
import { startSetup, type SectionChoice } from "@/features/studio/model";
import { ReviewPanel } from "@/features/studio/ReviewPanel";
import { MATH_CATEGORIES, RW_CATEGORIES, formatMinutes } from "@/lib/core";
import { DIAGNOSTIC_QUESTION_COUNT } from "@/lib/domain/diagnostic";
import {
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Play,
  Sparkles,
  Timer,
} from "lucide-react";

import type { StudioViewProps } from "../useStudioController";
export function PracticeView({
  data,
  saveBookmark,
  review,
  setReview,
  setPractice,
  practice,
  elapsed,
  practiceBusy,
  finishPractice,
  beginPractice,
  focusPractice,
  navigate,
  openDiagnostic,
  changeData,
  showToast,
}: Pick<
  StudioViewProps,
  | "data"
  | "saveBookmark"
  | "review"
  | "setReview"
  | "setPractice"
  | "practice"
  | "elapsed"
  | "practiceBusy"
  | "finishPractice"
  | "beginPractice"
  | "focusPractice"
  | "navigate"
  | "openDiagnostic"
  | "changeData"
  | "showToast"
>) {
  const [numericPracticeOpened, setNumericPracticeOpened] = useState(false);
  return review ? (
    <ReviewPanel
      record={review}
      onPracticeMisses={category=>focusPractice(category,5,true)}
      onOpenPlan={() => navigate("plan")}
      onBookmark={saveBookmark}
      savedQuestionIds={data.bookmarks?.map((b) => b.question.id)}
      onAgain={() => {
        setReview(null);
        setPractice(startSetup());
      }}
    />
  ) : practice.questions ? (
    <>
      <SectionHeading
        title={practice.kind === "diagnostic" ? "SAT diagnostic in progress" : "Practice in progress"}
        description={practice.kind === "diagnostic"
          ? "Answer every question for a baseline across Reading & Writing and Math."
          : "Work through the questions and review the explanations after submitting."}
        action={
          <span className="session-tag">
            <Timer size={13} style={{ verticalAlign: "middle" }} />{" "}
            {practice.timerMinutes
              ? `Remaining ${formatMinutes(Math.max(0, practice.timerMinutes * 60 - elapsed))}`
              : formatMinutes(elapsed)}
          </span>
        }
      />
      <div className="card practice-setup">
        <div className="session-top">
          <span className="question-count">
            QUESTION {practice.index + 1} OF {practice.questions.length}
          </span>
          <span className="tag">
            {practice.questions[practice.index].category}
          </span>
        </div>
        <div className="progress-track">
          <div
            style={{
              width: `${(100 * (practice.index + 1)) / practice.questions.length}%`,
            }}
          />
        </div>
        <div
          style={{ display: "flex", gap: 7, flexWrap: "wrap", marginTop: 18 }}
        >
          {practice.questions.map((q, i) => (
            <button
              key={q.id}
              className={`filter-btn ${practice.index === i ? "selected" : ""}`}
              aria-label={`Question ${i + 1}, ${practice.answers[q.id] === undefined ? "unanswered" : "answered"}`}
              aria-current={practice.index === i ? "step" : undefined}
              style={{
                padding: "6px 10px",
                minWidth: 35,
                borderColor:
                  practice.answers[q.id] !== undefined ? "#9de584" : undefined,
              }}
              onClick={() => setPractice((p) => ({ ...p, index: i }))}
            >
              {i + 1}
            </button>
          ))}
        </div>
        {practice.timerMinutes > 0 && elapsed >= practice.timerMinutes * 60 && (
          <div className="notice">
            Time is up. Submit your answers to complete this practice.
          </div>
        )}
        {practice.questions[practice.index].passage && (
          <div className="passage">
            {practice.questions[practice.index].passage}
          </div>
        )}
        <div className="question-title">
          {practice.questions[practice.index].prompt}
        </div>
        {practice.questions[practice.index].options.map((option, i) => (
          <button
            key={`${practice.questions![practice.index].id}-${i}`}
            className={`option ${practice.answers[practice.questions![practice.index].id] === i ? "selected" : ""}`}
            aria-pressed={practice.answers[practice.questions![practice.index].id] === i}
            onClick={() =>
              setPractice((p) => ({
                ...p,
                answers: { ...p.answers, [p.questions![p.index].id]: i },
              }))
            }
          >
            <span className="option-letter">{String.fromCharCode(65 + i)}</span>
            <span>{option}</span>
          </button>
        ))}
        <div className="practice-bottom">
          <button
            className="btn ghost"
            disabled={practice.index === 0}
            onClick={() => setPractice((p) => ({ ...p, index: p.index - 1 }))}
          >
            <ChevronLeft size={15} /> Previous
          </button>
          <span className="question-count">
            {Object.keys(practice.answers).length} / {practice.questions.length}{" "}
            answered
          </span>
          {practice.index === practice.questions.length - 1 ||
          !!(practice.timerMinutes && elapsed >= practice.timerMinutes * 60) ? (
            <button
              className="btn primary"
              disabled={practiceBusy}
              onClick={finishPractice}
            >
              {practiceBusy ? "Grading…" : "Submit answers"}{" "}
              <CheckCircle2 size={17} />
            </button>
          ) : (
            <button
              className="btn primary"
              onClick={() => setPractice((p) => ({ ...p, index: p.index + 1 }))}
            >
              Next <ChevronRight size={15} />
            </button>
          )}
        </div>
        <div style={{ textAlign: "center", marginTop: 18 }}>
          <button
            className="btn-link"
            disabled={practiceBusy}
            onClick={() => {
              if (confirm("End this session without saving?"))
                setPractice(startSetup());
            }}
          >
            End session
          </button>
        </div>
      </div>
    </>
  ) : (
    <>
      <SectionHeading
        title="Choose your next practice set"
        description="Choose a focus, set your question count, and practice with SAT-style questions."
      />
      {!practice.freshOnly && (
        <section className="card practice-setup diagnostic-entry" aria-labelledby="practice-diagnostic-title">
          <h3 id="practice-diagnostic-title">SAT diagnostic</h3>
          <p className="muted">Answer {DIAGNOSTIC_QUESTION_COUNT} untimed questions across both SAT sections to see where to focus.</p>
          <button type="button" className="btn secondary" disabled={practiceBusy} onClick={openDiagnostic}>
            Start SAT diagnostic <ArrowRight size={16} />
          </button>
        </section>
      )}
      {practice.freshOnly && (
        <div className="notice" role="status">
          <strong>New-question review:</strong> This five-question set
          excludes questions you have reviewed recently. Nothing has started yet.
          If fewer than five unseen questions are available, the
          session will not begin with repeats.
          <button type="button" className="btn ghost small"
            onClick={() => setPractice(p=>({...p,freshOnly:false}))}>
            Use all eligible questions
          </button>
        </div>
      )}
      <section className="card practice-setup">
        <div className="card-title">
          <h3>1. Choose your practice section</h3>
          <span className="tag lime">SAT QUESTION BANK</span>
        </div>
        <div className="practice-options">
          {[
            { key: "rw", name: "Reading & Writing", Icon: BookOpen },
            { key: "math", name: "Math", Icon: Brain },
            { key: "all", name: "Mixed practice", Icon: Sparkles },
          ].map(({ key, name, Icon }) => (
            <button
              key={key}
              className={`filter-btn ${practice.section === key ? "selected" : ""}`}
              onClick={() =>
                setPractice((p) => ({
                  ...p,
                  section: key as SectionChoice,
                  category: "all",
                  skill: undefined,
                  freshOnly: false,
                }))
              }
            >
              <Icon
                size={15}
                style={{ verticalAlign: "middle", marginRight: 6 }}
              />
              {name}
            </button>
          ))}
        </div>
        <div className="hr" />
        <div className="card-title">
          <h3>2. Focus on a topic</h3>
          <span className="tag">OPTIONAL</span>
        </div>
        <div className="practice-options">
          {[
            "all",
            ...(practice.section === "rw"
              ? RW_CATEGORIES
              : practice.section === "math"
                ? MATH_CATEGORIES
                : [...RW_CATEGORIES, ...MATH_CATEGORIES]),
          ].map((c) => (
            <button
              key={c}
              className={`filter-btn ${practice.category === c ? "selected" : ""}`}
              onClick={() => setPractice((p) => ({ ...p, category: c, skill: undefined, freshOnly: false }))}
            >
              {c === "all" ? "All topics" : c}
            </button>
          ))}
        </div>
        <div className="field" style={{ maxWidth: 380 }}>
          <label htmlFor="practice-skill">Skill</label>
          <select id="practice-skill" value={practice.skill ?? "all"} onChange={event =>
            setPractice(p => ({ ...p, skill: event.target.value, freshOnly: false }))}>
            <option value="all">All skills</option>
            {satSkills(practice.section, practice.category).map(skill =>
              <option key={skill.id} value={skill.id}>{skill.label}</option>,
            )}
          </select>
        </div>
        <div className="hr" />
        <div className="card-title">
          <h3>3. Set your session length</h3>
        </div>
        <div className="practice-options">
          {[5, 8, 10, 12, 20, 27].map((n) => (
            <button
              key={n}
              className={`filter-btn ${practice.count === n ? "selected" : ""}`}
              onClick={() => setPractice((p) => ({ ...p, count: n, freshOnly: false }))}
            >
              {n} questions
            </button>
          ))}
        </div>
        <div className="hr" />
        <div className="card-title">
          <h3>4. Choose difficulty</h3>
        </div>
        <div className="practice-options">
          {(["all", "easy", "medium", "hard"] as const).map((d) => (
            <button
              key={d}
              className={`filter-btn ${practice.difficulty === d ? "selected" : ""}`}
              onClick={() => setPractice((p) => ({ ...p, difficulty: d, freshOnly: false }))}
            >
              {d === "all" ? "All levels" : d[0].toUpperCase() + d.slice(1)}
            </button>
          ))}
        </div>
        <div className="hr" />
        <div className="card-title">
          <h3>5. Session timer</h3>
        </div>
        <div className="practice-options">
          {[0, 15, 25, 32, 35, 60].map((n) => (
            <button
              key={n}
              className={`filter-btn ${practice.timerMinutes === n ? "selected" : ""}`}
              onClick={() => setPractice((p) => ({ ...p, timerMinutes: n }))}
            >
              {n === 0 ? "Untimed" : `${n} min`}
            </button>
          ))}
        </div>
        <div className="notice">
          <strong>Practice scores ≠ official SAT scores.</strong> This session grades
          question accuracy but does not estimate a College Board scaled score.
        </div>
        <button
          className="btn primary wide"
          onClick={beginPractice}
          disabled={practiceBusy}
        >
          <Play size={18} />{" "}
          {practiceBusy ? "Preparing questions…" : "Start practice session"}{" "}
          {buttonIcon(ArrowRight)}
        </button>
      </section>
      {!practice.freshOnly && (
        <details className="card workspace-disclosure" onToggle={(event) => {
          if (event.currentTarget.open) setNumericPracticeOpened(true);
        }}>
          <summary>Numeric-entry Math practice</summary>
          {numericPracticeOpened && <MathResponsePanel onChange={changeData} onToast={showToast} />}
        </details>
      )}
    </>
  );
}
