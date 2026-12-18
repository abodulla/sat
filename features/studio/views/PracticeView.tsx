"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import "./practice-session.css";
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
  resumePractice,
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
  | "resumePractice"
  | "focusPractice"
  | "navigate"
  | "openDiagnostic"
  | "changeData"
  | "showToast"
>) {
  const { t: ui } = useInterfaceLanguage();
  return review ? (
    <ReviewPanel
      record={review}
      onPracticeMisses={(category,skill,section)=>focusPractice(category,5,true,{section:section??"all",difficulty:"all",skill})}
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
        title={practice.kind === "diagnostic" ? ui("SAT diagnostic in progress") : ui("Practice in progress")}
        description={practice.kind === "diagnostic"
          ? "Answer every question for a baseline across Reading & Writing and Math."
          : "Work through the questions and review the explanations after submitting."}
        action={
          <span className="session-tag" role="timer" aria-label={practice.timerMinutes ? ui("Time remaining") : ui("Time elapsed")}>
            <Timer size={13} style={{ verticalAlign: "middle" }} />{" "}
            {practice.timerMinutes
              ? `Remaining ${formatMinutes(Math.max(0, practice.timerMinutes * 60 - elapsed))}`
              : formatMinutes(elapsed)}
          </span>
        }
      />
      <div className="card practice-setup practice-session">
        <div className="session-top" aria-live="polite" aria-atomic="true">
          <span className="question-count">
            {ui("QUESTION")} {practice.index + 1} {ui("OF")} {practice.questions.length}
          </span>
          <span className="tag">
            {practice.questions[practice.index].category}
          </span>
        </div>
        <div className="progress-track" role="progressbar" aria-label={ui("Questions answered")}
          aria-valuenow={Object.keys(practice.answers).length} aria-valuemin={0} aria-valuemax={practice.questions.length}>
          <div
            style={{
              width: `${(100 * Object.keys(practice.answers).length) / practice.questions.length}%`,
            }}
          />
        </div>
        <div className="practice-map" role="group" aria-label={ui("Go to question")}>
          {practice.questions.map((q, i) => (
            <button
              key={q.id}
              className={`filter-btn ${practice.index === i ? "selected" : ""}`}
              aria-label={`Question ${i + 1}, ${practice.answers[q.id] === undefined ? "unanswered" : "answered"}`}
              aria-current={practice.index === i ? "step" : undefined}
              data-answered={practice.answers[q.id] !== undefined}
              onClick={() => setPractice((p) => ({ ...p, index: i }))}
            >
              {i + 1}
            </button>
          ))}
        </div>
        {practice.timerMinutes > 0 && elapsed >= practice.timerMinutes * 60 && (
          <div className="notice">
            {ui("Time is up. Submit your answers to complete this practice.")}
          </div>
        )}
        {practice.questions[practice.index].passage && (
          <div className="passage">
            {practice.questions[practice.index].passage}
          </div>
        )}
        <h3 dir="ltr" lang="en" className="question-title" id="practice-prompt">
          {practice.questions[practice.index].prompt}
        </h3>
        <div dir="ltr" lang="en" role="group" aria-labelledby="practice-prompt">
          {practice.questions[practice.index].options.map((option, i) => (
            <button
              key={`${practice.questions![practice.index].id}-${i}`}
              className={`option ${practice.answers[practice.questions![practice.index].id] === i ? "selected" : ""}`}
              disabled={practiceBusy}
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
        </div>
        <label className="checkline">
          <input type="checkbox" disabled={practiceBusy}
            checked={practice.guesses?.includes(practice.questions[practice.index].id) ?? false}
            onChange={event=>{
              const checked = event.target.checked;
              setPractice(p=>{
                const id=p.questions![p.index].id;
                const guesses=(p.guesses??[]).filter(q=>q!==id);
                return {...p,guesses:checked?[...guesses,id]:guesses};
              });
            }}/> {ui("I guessed · include in mistake review")}
        </label>
        <label className="checkline">
          <input type="checkbox" disabled={practiceBusy}
            checked={practice.assisted?.includes(practice.questions[practice.index].id) ?? false}
            onChange={event=>{
              const checked = event.target.checked;
              setPractice(p=>{
                const id=p.questions![p.index].id;
                const assisted=(p.assisted??[]).filter(q=>q!==id);
                return {...p,assisted:checked?[...assisted,id]:assisted};
              });
            }}/> {ui("I used help · exclude from independent mastery")}
        </label>
        <div className="practice-bottom">
          <button
            className="btn ghost"
            disabled={practice.index === 0}
            onClick={() => setPractice((p) => ({ ...p, index: p.index - 1 }))}
          >
            <ChevronLeft size={15} /> {ui("Previous")}
          </button>
          <span className="question-count">
            {Object.keys(practice.answers).length} / {practice.questions.length}{" "}
            {ui("answered")}
          </span>
          {practice.index === practice.questions.length - 1 ||
          !!(practice.timerMinutes && elapsed >= practice.timerMinutes * 60) ? (
            <button
              className="btn primary"
              disabled={practiceBusy}
              onClick={finishPractice}
            >
              {practiceBusy ? ui("Grading…") : ui("Submit answers")}{" "}
              <CheckCircle2 size={17} />
            </button>
          ) : (
            <button
              className="btn primary"
              onClick={() => setPractice((p) => ({ ...p, index: p.index + 1 }))}
            >
              {ui("Next")} <ChevronRight size={15} />
            </button>
          )}
        </div>
        <div style={{ textAlign: "center", marginTop: 18 }}>
          <button
            className="btn-link"
            disabled={practiceBusy}
            onClick={() => {
              if (confirm("Discard this unfinished session?")) {
                changeData(d=>d.activePractice?.id===practice.id ? {...d,activePractice:undefined} : d);
                setPractice(startSetup());
              }
            }}
          >
            {ui("End session")}
          </button>
        </div>
      </div>
    </>
  ) : (
    <>
    {data.activePractice && <section className="card">
      <h3>{ui("Unfinished")} {data.activePractice.kind==="diagnostic"?ui("diagnostic"):ui("practice")}</h3>
      <p>{ui("Question")} {data.activePractice.index+1} {ui("of")} {data.activePractice.questionIds.length} · {Object.keys(data.activePractice.answers).length} {ui("answered")}</p>
      <button className="btn primary" disabled={practiceBusy} onClick={resumePractice}>{ui("Resume practice")}</button>
    </section>}
    <PracticeSetBuilder
      practice={practice}
      setPractice={setPractice}
      practiceBusy={practiceBusy}
      beginPractice={beginPractice}
      openDiagnostic={openDiagnostic}
      changeData={changeData}
      showToast={showToast}
    />
    </>
  );
}
