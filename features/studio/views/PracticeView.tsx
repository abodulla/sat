"use client";
import { SectionHeading } from "@/components/ui/StudioUI";
import { startSetup } from "@/features/studio/model";
import { PracticeSetBuilder } from "./PracticeSetBuilder";
import { ReviewPanel } from "@/features/studio/ReviewPanel";
import { formatMinutes } from "@/lib/core";
import { CheckCircle2, ChevronLeft, ChevronRight, Timer } from "lucide-react";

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
    <PracticeSetBuilder
      practice={practice}
      setPractice={setPractice}
      practiceBusy={practiceBusy}
      beginPractice={beginPractice}
      openDiagnostic={openDiagnostic}
      changeData={changeData}
      showToast={showToast}
    />
  );
}
