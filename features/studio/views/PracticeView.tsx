"use client";
import { usedPracticeAid } from "@/lib/domain/practice-reflection";
import { OfflineSets } from "./OfflineSets";
import { PracticeReflection } from "../PracticeReflection";
import { PracticeCalculator } from "@/features/academy/GraphPanel";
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
  goToQuestion,
  resumePractice,
  offlinePractice,
  focusPractice,
  navigate,
  openDiagnostic,
  onOpenPlan,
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
  | "goToQuestion"
  | "resumePractice"
  | "offlinePractice"
  | "focusPractice"
  | "navigate"
  | "openDiagnostic"
  | "changeData"
  | "showToast"
> & { onOpenPlan?: () => void }) {
  const usedAid = usedPracticeAid(practice.reflections?.[practice.questions?.[practice.index]?.id ?? ""]);
  const expired=!!practice.questions && practice.timerMinutes>0 &&
    (elapsed>=practice.timerMinutes*60 || Date.now()>=practice.start+practice.timerMinutes*60000);
  const edit:typeof setPractice = update=>{
    // A throttled timer in a background tab must not extend the answer window.
    if(practiceBusy || (practice.timerMinutes && Date.now()>=practice.start+practice.timerMinutes*60000)) return;
    setPractice(update);
  };
  return review ? (
    <ReviewPanel
      record={review}
      onPracticeMisses={(category,skill,section)=>focusPractice(category,5,true,{section:section??"all",difficulty:"all",skill})}
      onOpenPlan={onOpenPlan ?? (() => navigate("plan"))}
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
          <span className="session-tag" role="timer" aria-label={practice.timerMinutes ? "Time remaining" : "Time elapsed"}>
            <Timer size={13} style={{ verticalAlign: "middle" }} />{" "}
            {practice.timerMinutes
              ? `Remaining ${formatMinutes(Math.max(0, practice.timerMinutes * 60 - elapsed))}`
              : formatMinutes(elapsed)}
          </span>
        }
      />
      <div className="card practice-setup practice-session">
        {practice.offline && <p role={offlinePractice.error?"alert":"status"}>{offlinePractice.error || "Offline set · saved on this device until submission and sync."}</p>}
        <div className="session-top" aria-live="polite" aria-atomic="true">
          <span className="question-count">
            QUESTION {practice.index + 1} OF {practice.questions.length}
          </span>
          <span className="tag">
            {practice.questions[practice.index].category}
          </span>
        </div>
        <div className="progress-track" role="progressbar" aria-label="Questions answered"
          aria-valuenow={Object.keys(practice.answers).length} aria-valuemin={0} aria-valuemax={practice.questions.length}>
          <div
            style={{
              width: `${(100 * Object.keys(practice.answers).length) / practice.questions.length}%`,
            }}
          />
        </div>
        <div className="practice-map" role="group" aria-label="Go to question">
          {practice.questions.map((q, i) => (
            <button
              key={q.id}
              className={`filter-btn ${practice.index === i ? "selected" : ""}`}
              aria-label={`Question ${i + 1}, ${practice.answers[q.id] === undefined ? "unanswered" : "answered"}`}
              aria-current={practice.index === i ? "step" : undefined}
              data-answered={practice.answers[q.id] !== undefined}
              disabled={practiceBusy}
              onClick={() => goToQuestion(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
        {expired && (
          <div className="notice" role="status">
            Time is up. Answers are locked. Submit your answers to complete this practice.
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
        {practice.questions[practice.index].section === "math" && <PracticeCalculator key={practice.id} practiceId={practice.id} />}
        <div dir="ltr" lang="en" role="group" aria-labelledby="practice-prompt">
          {practice.questions[practice.index].options.map((option, i) => (
            <button
              key={`${practice.questions![practice.index].id}-${i}`}
              className={`option ${practice.answers[practice.questions![practice.index].id] === i ? "selected" : ""}`}
              disabled={practiceBusy || expired}
              aria-pressed={practice.answers[practice.questions![practice.index].id] === i}
              onClick={() =>
                edit((p) => ({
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
          <input type="checkbox" disabled={practiceBusy || expired}
            checked={practice.guesses?.includes(practice.questions[practice.index].id) ?? false}
            onChange={event=>{
              const checked = event.target.checked;
              edit(p=>{
                const id=p.questions![p.index].id;
                const guesses=(p.guesses??[]).filter(q=>q!==id);
                return {...p,guesses:checked?[...guesses,id]:guesses};
              });
            }}/> I guessed · include in mistake review
        </label>
        <label className="checkline">
          <input type="checkbox" disabled={practiceBusy || expired || usedAid}
            checked={Boolean(practice.assisted?.includes(practice.questions[practice.index].id)
              || usedAid
              || practice.reflections?.[practice.questions[practice.index].id]?.selfHelp)}
            onChange={event=>{
              const checked = event.target.checked;
              edit(p=>{
                const id=p.questions![p.index].id;
                const assisted=(p.assisted??[]).filter(q=>q!==id);
                return {...p,assisted:checked?[...assisted,id]:assisted,
                  reflections:{...p.reflections,[id]:{...p.reflections?.[id],selfHelp:checked}}};
              });
            }}/> I used help · exclude from independent mastery
        </label>
        <label className="practice-confidence">
          Confidence before feedback (optional)
          <select disabled={practiceBusy || expired}
            value={practice.reflections?.[practice.questions[practice.index].id]?.confidence ?? ""}
            onChange={event => {
              const confidence = event.target.value as "low" | "medium" | "high" | "";
              edit(p => {
                const id = p.questions![p.index].id;
                return { ...p, reflections: {
                  ...p.reflections,
                  [id]: { ...p.reflections?.[id], confidence: confidence || undefined },
                } };
              });
            }}>
            <option value="">Not recorded</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </label>
        <PracticeReflection practice={practice} setPractice={edit} busy={practiceBusy || expired}/>
        <div className="practice-bottom">
          <button
            className="btn ghost"
            disabled={practiceBusy || practice.index === 0}
            onClick={() => goToQuestion(practice.index-1)}
          >
            <ChevronLeft size={15} /> Previous
          </button>
          <span className="question-count">
            {Object.keys(practice.answers).length} / {practice.questions.length}{" "}
            answered
          </span>
          {practice.index === practice.questions.length - 1 ||
          expired ? (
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
              disabled={practiceBusy}
              onClick={() => goToQuestion(practice.index+1)}
            >
              Next <ChevronRight size={15} />
            </button>
          )}
        </div>
        <div style={{ textAlign: "center", marginTop: 18 }}>
          {practice.offline ? <button type="button" className="btn-link" disabled={practiceBusy || !!offlinePractice.error}
            onClick={offlinePractice.pause}>Save and exit</button> : <button
            className="btn-link"
            disabled={practiceBusy}
            onClick={() => {
              if (confirm("Discard this unfinished session?")) {
                changeData(d=>d.activePractice?.id===practice.id ? {...d,activePractice:undefined} : d);
                setPractice(startSetup());
              }
            }}
          >
            End session
          </button>}
        </div>
      </div>
    </>
  ) : (
    <>
    <OfflineSets {...{offlinePractice,practiceBusy,data}}/>
    {data.activePractice && <section className="card">
      <h3>Unfinished {data.activePractice.kind==="diagnostic"?"diagnostic":"practice"}</h3>
      <p>Question {data.activePractice.index+1} of {data.activePractice.questionIds.length} · {Object.keys(data.activePractice.answers).length} answered</p>
      <button className="btn primary" disabled={practiceBusy} onClick={resumePractice}>Resume practice</button>
    </section>}
    {offlinePractice.online && <PracticeSetBuilder
      offlinePractice={offlinePractice}
      practice={practice}
      setPractice={setPractice}
      practiceBusy={practiceBusy}
      beginPractice={beginPractice}
      openDiagnostic={openDiagnostic}
      changeData={changeData}
      showToast={showToast}
    />}
    </>
  );
}
