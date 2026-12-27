"use client";
import {useEffect,useRef,useState} from "react";
import {
  Clock3,
  ChevronLeft,
  ChevronRight,
  Play,
  CheckCircle2,
  Flag,
  Cloud,
  CloudAlert,
  LoaderCircle,
  ListChecks,
  FileCheck2,
  Layers,
  Sparkles,
  Zap,
  History,
  CalendarDays,
  ArrowLeft,
  Eraser,
  Minus,
} from "lucide-react";
import { Note } from "@/features/academy/shared";
import { useExamAnnotations, HighlightedExamText, ExamSelectionTools } from "./ExamAnnotations";
import type { Data, ReviewItem } from "@/lib/core";
import { DIAGNOSTIC_QUESTION_COUNT } from "@/lib/domain/diagnostic";
import { MiniExamLaunch } from "./MiniExamLaunch";
import { adaptivePracticeRoute, examModules, SAT_BREAK_SECONDS, isMiniExam, MINI_EXAM_MODULES } from "@/lib/domain/mock-exams";
import { useMockExam } from "./useMockExam";
import { ExamSessionHeader } from "./ExamSessionHeader";
import { ExamBreakScreen } from "./ExamBreakScreen";
import { ExamResultsOverview,type StudentNextPage } from "./ExamResultsOverview";
import { ExamMathToolbox, type ExamToolTab } from "./ExamMathToolbox";
import { ExamLaunchPanel } from "./ExamLaunchPanel";
import type { ExamFormat, PublishedSatAttempt } from "@/lib/domain/exam-types";
import { LatestSatForms } from "./LatestSatForms";
import { reviewSkill, skillLabel } from "@/lib/domain/review-skill";
import { skillPerformance } from "@/lib/domain/mini-exams";
import type { practiceSetupFor } from "@/features/studio/model";
import { examFocusReport,filteredExamReview,isUnansweredExamReview,type ExamReviewFilter } from "@/lib/domain/exam-insights";
import { isAnsweredExamQuestion,unansweredExamQuestionIndexes,nextExamReviewIndex } from "@/lib/domain/exam-answer-progress";

type Props = {
  accountId:string|null;
  data: Data;
  historyIncomplete: boolean;
  onChange: (update: (previous: Data) => Data) => void;
  onToast: (message: string, error?: boolean) => void;
  onBookmark?: (review: ReviewItem) => void;
  savedQuestionIds?: string[];
  /** Leave the focused exam screen without discarding the saved attempt. */
  onLeaveExamView?: () => void;
  onDiagnostic: () => void;
  onOpenStudentPage?: (page:StudentNextPage)=>void;
  onFocusPractice?: (...args: Parameters<typeof practiceSetupFor>)=>void;
  onAddStudyTask?: (category:string)=>void;
};
function responseLabel(value?: number | string) {
  if (typeof value === "number") return value < 0 ? "Blank" : String.fromCharCode(65 + value);
  return value?.trim() || "Blank";
}
const clock = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
export function MockExamsPanel(props: Props) {
  const { data } = props;
  const [reviewFilter,setReviewFilter]=useState<ExamReviewFilter>("all");
  const [navigatorOpen,setNavigatorOpen]=useState(false);
  const [clockVisible,setClockVisible]=useState(true);
  const [mathTool,setMathTool]=useState<ExamToolTab|null>(null);
  const [launchFormat,setLaunchFormat]=useState<ExamFormat|null>(null);
  const [launchForm,setLaunchForm]=useState<PublishedSatAttempt|null>(null);
  const [catalogSection,setCatalogSection]=useState<"practice"|"latest"|null>(null);
  const [warningDismissed,setWarningDismissed]=useState(false);
  const [submissionReviewKey,setSubmissionReviewKey]=useState<string|null>(null);
  const submissionHeading=useRef<HTMLHeadingElement>(null);
  const questionHeading=useRef<HTMLHeadingElement>(null);
  const mapToggle=useRef<HTMLButtonElement>(null);
  const mapCurrent=useRef<HTMLButtonElement>(null);
  const recoveryHeading=useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (navigatorOpen) mapCurrent.current?.focus();
  }, [navigatorOpen]);
  const controller = useMockExam(props);
  const { exam, busy, error, remaining, breakRemaining, selectedResult, recovery, saveState } = controller;
  const module = exam?.module;
  useEffect(() => {
    if (recovery) {
      setSubmissionReviewKey(null);
      setNavigatorOpen(false);
      recoveryHeading.current?.focus();
    }
  }, [recovery]);
  const leaveKeepingAttempt = () => {
    if (saveState.pending > 0 || saveState.failed > 0) {
      props.onToast(
        "Your latest answer edits have not been confirmed. Retry saving before leaving the exam.",
        true,
      );
      return;
    }
    props.onLeaveExamView?.();
  };
  // The exam service is authoritative when there is no unresolved browser
  // recovery choice. The workspace snapshot may lag a confirmed answer.
  const visibleAnswers = recovery
    ? data.activeExam?.answers ?? {}
    : module?.answers ?? data.activeExam?.answers ?? {};
  const focusReport = selectedResult ? examFocusReport(selectedResult) : null;
  const questionIndex = Math.min(
    data.activeExam?.questionIndex ?? 0,
    Math.max(0, (module?.questions.length ?? 1) - 1),
  );
  const question = module?.questions[questionIndex];
  const flaggedIds = data.activeExam?.flaggedQuestionIds ?? [];
  const flaggedIndexes = module?.questions.flatMap((q, index) =>
    flaggedIds.includes(q.id) ? [index] : [],
  ) ?? [];
  const unansweredIndexes = module
    ? unansweredExamQuestionIndexes(module.questions,visibleAnswers)
    : [];
  const answeredCount = (module?.questions.length ?? 0)-unansweredIndexes.length;
  const moduleKey=module?`${exam?.id}:${exam?.moduleIndex}`:null;
  const finalFive=Boolean(module && remaining>0 && remaining<=300);
  const questionId=question?.id ?? "";
  const answeredAt = module?.answeredAt?.[questionId];
  const showingSubmitReview=moduleKey!==null &&
    submissionReviewKey===moduleKey && remaining>0;
  const annotations=useExamAnnotations(moduleKey,questionId,
    Boolean(moduleKey&&questionId&&remaining>0&&!showingSubmitReview&&!recovery&&!mathTool&&!navigatorOpen));
  useEffect(()=>{
    setNavigatorOpen(false);
    setMathTool(null);
    setClockVisible(true);
    setWarningDismissed(false);
  },[moduleKey]);
  useEffect(() => {
    if (!navigatorOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNavigatorOpen(false);
        mapToggle.current?.focus();
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [navigatorOpen]);
  const resultItems=selectedResult?.modules.flatMap(item=>item.review)??[];
  useEffect(() => {
    if (!moduleKey || recovery || showingSubmitReview || navigatorOpen) return;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement !== mapToggle.current) questionHeading.current?.focus({preventScroll:true});
    });
    return () => cancelAnimationFrame(frame);
  }, [moduleKey, questionIndex, recovery, showingSubmitReview, navigatorOpen]);
  useEffect(()=>{
    if(!showingSubmitReview)return;
    const frame=requestAnimationFrame(()=>submissionHeading.current?.focus());
    return()=>cancelAnimationFrame(frame);
  },[showingSubmitReview]);
  if (selectedResult) {
    const performance=skillPerformance(resultItems);
    const nextSkills=performance.filter(row=>row.correct<row.total).slice(0,4);
    const isMini=selectedResult.format==="mini-rw" || selectedResult.format==="mini-math";
    const retry=(item:ReviewItem)=>props.onFocusPractice?.(item.category,5,true,{
      section:item.section,skill:reviewSkill(item),difficulty:"all",
    });
    return (
      <>
        <ExamResultsOverview result={selectedResult}
          onBack={()=>{setReviewFilter("all");controller.setSelectedResult(null);setCatalogSection(null);}}
          onOpenStudentPage={props.onOpenStudentPage}/>
        <p className="muted" style={{overflowWrap:"anywhere"}}>Submission receipt · {selectedResult.receiptId??"SAT-"+selectedResult.id}</p>
        <div className="exam-module-grid">
          {selectedResult.modules.map((result) => (
            <article className="card" key={result.index}>
              <h3>{result.title}</h3>
              <p>
                {result.correct}/{result.total} correct
              </p>
              <small className="muted">
                {clock(result.seconds)}
                {result.timedOut ? " " + "· Time expired" : ""}
              </small>
              {(selectedResult.format === "sat-adaptive" ||
                selectedResult.format === "adaptive-practice") &&
                (result.index === 1 || result.index === 3) && (
                  <p className="muted">
                    Educational difficulty route:{" "}
                    {adaptivePracticeRoute(
                      selectedResult.modules[result.index - 1].correct,
                      selectedResult.modules[result.index - 1].total,
                    ) === "challenge" ? "Challenge questions" : "Core practice questions"}. This is not official SAT routing or scaled scoring.
                  </p>
                )}
            </article>
          ))}
        </div>
        <section className="card" aria-labelledby="exam-focus-title">
          <div className="card-title">
            <h3 id="exam-focus-title">Exam results and review</h3>
            <span className="tag lime">OBSERVED PRACTICE</span>
          </div>
          {(isMini || nextSkills.length>0) ? <>
            <p className="muted">{isMini ? "Your results by skill" : "Up to four skills to revisit, starting with the lowest accuracy"}. Each count reflects this attempt only.</p>
            <div className="exam-module-grid">
              {(isMini?performance:nextSkills).map(row=>{
                const item=resultItems.find(q=>reviewSkill(q)===row.skill)!;
                return <div className="exam-module-description" key={row.skill}>
                  <strong>{skillLabel(row.skill)}</strong>
                  <p className="muted">{item.category}</p>
                  <p>{row.correct}/{row.total} correct</p>
                  <div className="exam-focus-actions">
                    {props.onFocusPractice && row.correct<row.total && (
                      <button type="button" className="btn secondary small" onClick={()=>retry(item)}>Practice this skill</button>
                    )}
                    {props.onAddStudyTask&&(
                      <button type="button" className="btn ghost small"
                        onClick={()=>props.onAddStudyTask?.(item.category)}>
                        Add to study plan
                      </button>
                    )}
                  </div>
                </div>;
              })}
            </div>
          </> : focusReport?.practiceNext.length ? (
            <div className="exam-module-grid">
              {focusReport.practiceNext.map(topic=><div className="exam-module-description" key={topic.section+topic.category}>
                <strong>{topic.category}</strong>
                <p>{topic.correct}/{topic.total} correct</p>
                <div className="exam-focus-actions">
                  {props.onFocusPractice&&<button type="button" className="btn secondary small"
                    onClick={()=>props.onFocusPractice?.(topic.category,5,true,{section:topic.section,difficulty:"all"})}>
                    Practice this topic
                  </button>}
                  {props.onAddStudyTask&&<button type="button" className="btn ghost small"
                    onClick={()=>props.onAddStudyTask?.(topic.category)}>Add to study plan</button>}
                </div>
              </div>)}
            </div>
          ) : <p className="muted">Open a question below to compare your reasoning with its explanation.</p>}
          {focusReport && (
            <p className="muted" style={{marginTop:12}}>
              Unanswered questions: {focusReport.unanswered}
              {focusReport.numericMath.total > 0 && (
                <> · Student-produced Math responses: {focusReport.numericMath.correct}/{focusReport.numericMath.total} correct</>
              )}
            </p>
          )}
        </section>
        <section className="card exam-review-toolbar" aria-label="Answer review filters">
          <div className="card-title">
            <h3>Review your answers</h3>
            <span className="tag">{resultItems.length} questions</span>
          </div>
          <p className="muted">Needs review combines incorrect and unanswered questions. Open any question to see its explanation.</p>
          <div className="exam-review-filters" role="group" aria-label="Filter reviewed answers">
            {([
              ["all","All answers",resultItems.length],
              ["needs-review","Needs review",resultItems.filter(q=>!q.isCorrect).length],
              ["incorrect","Incorrect",filteredExamReview(resultItems,"incorrect").length],
              ["guessed","Guessed",filteredExamReview(resultItems,"guessed").length],
              ["unanswered","Unanswered",filteredExamReview(resultItems,"unanswered").length],
            ] as const).map(([filter,label,count])=>
              <button className={`btn small ${reviewFilter===filter?"secondary":"ghost"}`}
                type="button" key={filter} aria-pressed={reviewFilter===filter}
                onClick={()=>setReviewFilter(filter)}>
                {label} ({count})
              </button>
            )}
          </div>
        </section>
        {selectedResult.modules.map((result) => {
          const visible=filteredExamReview(result.review,reviewFilter);
          return <section className="card exam-review" key={result.index}>
            <div className="card-title">
              <h3>{result.title} · answer review</h3>
              <span className="tag">{visible.length} of {result.review.length} shown</span>
            </div>
            {visible.length===0&&
              <p className="exam-review-empty">No questions match this filter in this module.</p>}
            {visible.map(({question:q,index}) => (
              <details key={q.id}>
                <summary>
                  Question {index + 1} · {skillLabel(reviewSkill(q)) ?? q.category}
                  {" · "}{isUnansweredExamReview(q) ? "Unanswered" : q.isCorrect ? "Correct" : "Incorrect"}
                  {q.guessed && " · Guessed"}
                </summary>
                {q.passage && <p className="passage" lang="en" dir="ltr">{q.passage}</p>}
                <h4>{q.prompt}</h4>
                <p>
                  Your answer:{" "}
                  {q.answerType === "numeric"
                    ? (q.numericResponse?.trim() || "Unanswered")
                    : q.selected < 0 ? "Unanswered" : q.options[q.selected]}
                </p>
                <p>Correct answer: {q.answerType === "numeric"
                  ? q.numericAnswer : q.options[q.correct]}</p>
                <p className="muted"><strong>Reasoning</strong> · {q.explanation}</p>
                {props.onFocusPractice && (!q.isCorrect || q.guessed) && reviewSkill(q) && (
                  <button type="button" className="btn secondary small" onClick={()=>retry(q)}>
                    Retry with fresh questions
                  </button>
                )}
                {props.onBookmark && (
                  <button
                    className="btn ghost small"
                    onClick={() => props.onBookmark?.(q)}
                  >
                    {props.savedQuestionIds?.includes(q.id)
                      ? "Remove bookmark"
                      : "Save question"}
                  </button>
                )}
              </details>
            ))}
          </section>;
        })}
      </>
    );
  }
  if (data.activeExam || (exam && !exam.result))
    return (
      <div className={`exam-session-v3${!module&&exam?.breakUntil?" exam-session-v3--break":""}`}>
        <ExamSessionHeader
          breakActive={Boolean(!module&&exam?.breakUntil)}
          section={module?.section ?? null}
          title={module?.title??"Resume practice"}
          moduleIndex={exam?.publishedForm?.moduleIndex??((exam?.moduleIndex??0)+(exam?.publishedForm?.section==="math"?2:0))}
          standalone={exam?.totalModules === 1}
          remaining={remaining}
          breakRemaining={breakRemaining}
          showClock={clockVisible||finalFive}
          clockLocked={finalFive}
          onToggleClock={()=>setClockVisible(value=>!value)}
          onMathTool={setMathTool}
          onExit={leaveKeepingAttempt}
          onDiscard={busy ? undefined : controller.discard}
          saveIndicator={module&&<div className="exam-compact-save" data-state={saveState.failed>0?"failed":saveState.pending>0?"pending":"ready"}
            role="status" aria-label="Exam answer save status" aria-live="polite">
            {recovery?<CloudAlert size={16} aria-hidden="true"/>:saveState.failed>0?<CloudAlert size={16} aria-hidden="true"/>:saveState.pending>0?<LoaderCircle size={16} className="exam-save-status__spinner" aria-hidden="true"/>:<Cloud size={16} aria-hidden="true"/>}
            <span title={saveState.failed>0?"Some answer changes are not confirmed by the server.":saveState.pending>0?"Keep this tab open until saving finishes.":answeredAt ? "Answer saved at " + new Date(answeredAt).toLocaleTimeString("en-US") : "Answers save automatically."}>
              {recovery?"Review changes":saveState.failed>0?"Save failed":saveState.pending>0?"Saving…":saveState.lastConfirmedAt!==null||answeredCount>0?"Saved":"Autosave on"}
            </span>
            {saveState.failed>0&&remaining>0&&!busy&&!recovery&&<button type="button" className="exam-header-tool" onClick={controller.retryUnsavedAnswers}>Retry unsaved answers</button>}
          </div>}
        />
        {module&&remaining>0&&!recovery&&<div style={{textAlign:"end"}}>
          {module.extended?<small>Extended practice time · 1.5×</small>:exam?.canExtend&&
            <button className="btn ghost small" type="button" disabled={busy}
              onClick={()=>{if(confirm("Add 50% extra practice time for this module?"))void controller.extend();}}>Extend practice time</button>}
        </div>}
        {finalFive&&!warningDismissed&&<div className="exam-five-minute-alert" role="status">
          <Clock3 size={19} aria-hidden="true"/>
          <span><strong>5 minutes or less remaining</strong><small>Review unanswered questions before this module ends.</small></span>
          <button type="button" className="exam-header-tool" onClick={()=>setWarningDismissed(true)}>Dismiss</button>
        </div>}
        {module?.section==="math"&&<ExamMathToolbox key={moduleKey}
          tab={mathTool} onChange={setMathTool} onClose={()=>setMathTool(null)}/>}
        {error && (
          <div className="notice" role="alert">
            {error}
          </div>
        )}
        {module && remaining > 0 && !recovery && !busy && !saveState.pending && (saveState.failed > 0 || error) && (
          <div className="exam-reconnect" role="status">
            <span>Check the latest saved copy if another tab changed your answers. The timer keeps running.</span>
            <button type="button" className="btn secondary small" onClick={controller.retryConnection}>Compare saved answers</button>
          </div>
        )}
        {recovery && module && (
          <section className="card" role="alert" aria-label="Recover exam answers">
            <h3 ref={recoveryHeading} tabIndex={-1}>Unsynced answer changes found in this browser</h3>
            <p className="muted">
              This browser has {recovery.items.length} answer change{recovery.items.length===1?"":"s"}
              {" "}that differ from the exam server, including answers you may have cleared. Choose which copy to use before continuing. We won't overwrite saved answers automatically.
              {recovery.items.some(item=>item.replacesSavedAnswer)
                ? " " + "Some server answers are already filled and may be replaced or cleared if you restore."
                : " " + "These responses have not reached the server."}
            </p>
            <ul className="exam-recovery-list">
              {recovery.items.map(item => (
                <li key={item.questionId}>
                  <strong>Question {module.questions.findIndex(q => q.id === item.questionId) + 1}</strong>
                  <span>Browser · {responseLabel(item.answer)}</span>
                  <span>Saved · {responseLabel(module.answers[item.questionId])}</span>
                </li>
              ))}
            </ul>
            <div className="exam-question-actions">
              <button className="btn primary" type="button" disabled={busy||remaining===0}
                onClick={()=>void controller.restoreBrowserAnswers()}>
                {busy?"Restoring…":"Restore browser answers"}
              </button>
              <button className="btn ghost" type="button" disabled={busy}
                onClick={controller.keepServerAnswers}>
                Keep server answers
              </button>
            </div>
            <Note>
              Recovery is only possible before the module deadline. Only answers confirmed by the server before time expires count.
            </Note>
          </section>
        )}
        {!module && exam?.breakUntil ? (
          <ExamBreakScreen remaining={breakRemaining} busy={busy}
            onContinue={()=>void controller.resumeAfterBreak()}/>
        ) : !module ? (
          <section className="card">
            <p>
              {busy
                ? "Loading your saved exam…"
                : "Your exam could not be resumed."}
            </p>
            {!busy && <>
              <p className="muted">Retry to check your saved answers and remaining time. Active module timers continue while disconnected.</p>
              <button type="button" className="btn primary" onClick={controller.retryConnection}>
                Retry exam connection
              </button>
              <button type="button" className="btn ghost" onClick={controller.discard}>
                Discard attempt
              </button>
            </>}
          </section>
        ) : (
          <>
            {navigatorOpen&&<section id="exam-question-map"
              className="exam-navigation-panel" aria-label="Question progress and navigation">
              <div className="exam-navigation-panel__heading">
                <div>
                  <strong>Question {questionIndex+1} of {module.questions.length}</strong>

                </div>
                <span className="exam-navigation-panel__count">
                  {answeredCount} answered · {unansweredIndexes.length} unanswered
                </span>
              </div>
              <progress className="exam-progress-meter" max={module.questions.length}
                value={answeredCount} aria-label="Questions answered in this module"/>
              <div className="exam-navigation-legend" aria-label="Question map legend">
                <span><i className="exam-legend-dot exam-legend-dot--answered" aria-hidden="true"/>Answered</span>
                <span><i className="exam-legend-dot exam-legend-dot--flagged" aria-hidden="true"/>Flagged</span>
                <span><i className="exam-legend-dot exam-legend-dot--current" aria-hidden="true"/>Current question</span>
              </div>
            <div
              className="exam-question-navigation"
              aria-label="Exam questions"
            >
              {module.questions.map((q, index) => {
                const answered=isAnsweredExamQuestion(q,visibleAnswers[q.id]);
                const flagged=flaggedIds.includes(q.id);
                return <button type="button" key={q.id}
                  aria-label={`Question ${index+1}, ${answered?"answered":"not answered"}${flagged?", flagged for review":""}`}
                  aria-current={questionIndex===index?"step":undefined}
                  ref={questionIndex===index?mapCurrent:undefined}
                  className={`filter-btn exam-nav-question ${questionIndex===index?"selected":""} ${answered?"exam-nav-answered":""} ${flagged?"exam-nav-flagged":""}`}
                  onClick={()=>{controller.move(index);setNavigatorOpen(false);}}
                >
                  <span>{index+1}</span>
                  {answered&&<CheckCircle2 size={11} aria-hidden="true"/>}
                  {flagged&&<Flag size={11} aria-hidden="true"/>}
                </button>;
              })}
            </div>
            <div className="exam-question-actions" aria-label="Module review shortcuts">
              <button
                className="btn ghost small"
                type="button"
                disabled={!unansweredIndexes.length}
                onClick={() => {
                  const index=nextExamReviewIndex(unansweredIndexes,questionIndex);
                  if(index!==null){controller.move(index);setNavigatorOpen(false);}
                }}
              >
                Review unanswered ({unansweredIndexes.length})
              </button>
              <button
                className="btn ghost small"
                type="button"
                disabled={!flaggedIndexes.length}
                onClick={() => {
                  const index=nextExamReviewIndex(flaggedIndexes,questionIndex);
                  if(index!==null){controller.move(index);setNavigatorOpen(false);}
                }}
              >
                <Flag size={14} /> Review flagged ({flaggedIndexes.length})
              </button>
            </div>
            </section>}
            {showingSubmitReview&&
              <section className="card exam-submit-review" role="region"
                aria-label="Review module before submission">
                <div className="exam-submit-review__heading">
                  <span className="tag lime">REVIEW CHECKPOINT</span>
                  <h3 tabIndex={-1} ref={submissionHeading}>Review before submitting</h3>
                  <p>When you submit this module, you cannot return to its questions. Your SAT Studio practice result is calculated after the full exam.</p>
                </div>
                <div className="exam-submit-review__stats">
                  <div><strong>{answeredCount}</strong><span>Answered</span></div>
                  <div><strong>{unansweredIndexes.length}</strong><span>Unanswered</span></div>
                  <div><strong>{flaggedIndexes.length}</strong><span>Flagged</span></div>
                </div>
                <div className="exam-review-question-grid" aria-label="Review module questions">
                  {module.questions.map((q,index)=>{
                    const answered=isAnsweredExamQuestion(q,visibleAnswers[q.id]);
                    const marked=flaggedIds.includes(q.id);
                    return <button type="button" key={q.id} data-answered={answered} data-flagged={marked}
                      aria-label={`Review question ${index+1}, ${answered?"answered":"unanswered"}${marked?", flagged":""}`}
                      onClick={()=>{controller.move(index);setSubmissionReviewKey(null);setNavigatorOpen(false);}}>
                      {index+1}{marked?<Flag size={11} aria-hidden="true"/>:answered?<CheckCircle2 size={11} aria-hidden="true"/>:null}
                    </button>;
                  })}
                </div>
                {unansweredIndexes.length>0&&
                  <p className="exam-submit-review__note" role="note">Unanswered questions count as incorrect. You can still review them before submitting.</p>}
                {(saveState.failed>0||saveState.pending>0)&&
                  <p className="exam-submit-review__note" role="note">
                    {saveState.pending>0?"Your latest edits are still saving. Wait for confirmation before submitting.":"Some individual answer saves failed. Check your connection or retry them. Submission will send the current answers to the server."}
                  </p>}
                <div className="exam-submit-review__actions">
                  {unansweredIndexes.length>0&&
                    <button className="btn ghost" type="button"
                      onClick={()=>{
                        const index=nextExamReviewIndex(unansweredIndexes,questionIndex);
                        if(index!==null)controller.move(index);
                        setSubmissionReviewKey(null);
                      }}>Next unanswered question <ChevronRight size={16}/></button>}
                  {flaggedIndexes.length>0&&
                    <button className="btn ghost" type="button"
                      onClick={()=>{
                        const index=nextExamReviewIndex(flaggedIndexes,questionIndex);
                        if(index!==null)controller.move(index);
                        setSubmissionReviewKey(null);
                      }}>Next flagged question <Flag size={16}/></button>}
                  <button className="btn ghost" type="button"
                    onClick={()=>setSubmissionReviewKey(null)}>Back to questions</button>
                  <button className="btn primary" type="button"
                    disabled={busy||Boolean(recovery)||saveState.pending>0}
                    onClick={()=>void controller.submit(false,true)}>
                    {busy?"Submitting…":(exam?.moduleIndex??0)===(exam?.totalModules??1)-1?"Confirm finish exam":"Confirm submit module"}
                    <CheckCircle2 size={16}/>
                  </button>
                </div>
              </section>}
            {question && !showingSubmitReview && (
              <section className="card exam-question exam-question--focused" onClickCapture={annotations.onNoteAnchorClick}>
                <div className={`exam-hybrid-question-layout ${question.passage ? "has-passage" : ""}`}>
                  {question.passage && (
                    <div className="exam-hybrid-passage">
                      <p className="passage" lang="en" dir="ltr"><HighlightedExamText text={question.passage} id={questionId+":passage"} ranges={annotations.highlights} notes={annotations.notes}/></p>
                    </div>
                  )}
                  <div className="exam-hybrid-answer-area">
                    <div className="exam-question-toolbar">
                      <span className="exam-hybrid-question-number" aria-label={`Question ${questionIndex+1}`}>{questionIndex+1}</span>
                      <button className="exam-header-tool exam-flag-control" type="button" aria-pressed={flaggedIds.includes(question.id)}
                        disabled={remaining===0||busy||Boolean(recovery)} onClick={()=>controller.toggleFlag(question.id)}>
                        <Flag size={16} aria-hidden="true"/>{flaggedIds.includes(question.id)?"Remove review flag":"Flag for review"}
                      </button>
                      <div className="exam-question-utilities" role="group" aria-label="Question tools">
                        {question.answerType!=="numeric"&&<button type="button" className="exam-header-tool" aria-label="Option eliminator" title="Option eliminator" aria-pressed={annotations.eliminator} onClick={()=>annotations.setEliminator(value=>!value)}><Eraser size={17} aria-hidden="true"/></button>}
                        <button type="button" className="exam-header-tool" aria-label="Line reader" title="Line reader" aria-pressed={annotations.lineReader} onClick={()=>annotations.setLineReader(value=>!value)}><Minus size={18} aria-hidden="true"/></button>
                      </div>
                    </div>
                    {annotations.lineReader&&<label className="exam-line-reader-control">Reading guide
                      <input type="range" min={0} max={100} value={annotations.guidePosition}
                        onChange={event=>annotations.setGuidePosition(Number(event.target.value))}/>
                    </label>}
                    <label className="checkline">
                      <input type="checkbox" disabled={remaining===0||busy||Boolean(recovery)}
                        checked={module?.guessedIds?.includes(question.id)??false}
                        onChange={event=>void controller.markGuess(question.id,event.target.checked)}/>
                      I guessed · review after the exam
                    </label>
                    <h3 lang="en" dir="ltr" tabIndex={-1} ref={questionHeading}><HighlightedExamText text={question.prompt} id={questionId+":prompt"} ranges={annotations.highlights} notes={annotations.notes}/></h3>
                {question.answerType === "numeric" ? (
                  <label className="field">
                    <span>Student-produced Math answer (integer, decimal or fraction)</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      maxLength={40}
                      aria-label="Math student-produced response"
                      placeholder="e.g. 3/4 or 0.75"
                      value={typeof visibleAnswers[question.id] === "string"
                        ? visibleAnswers[question.id] as string : ""}
                      disabled={busy || remaining === 0 || Boolean(recovery)}
                      onChange={event => controller.answer(question.id, event.target.value)}
                    />
                  </label>
                ) : (
                <div className="academy-choices">
                  {question.options.map((option, index) => (
                    <div className="exam-answer-option-row" key={index}>
                    <button
                      type="button"
                      aria-pressed={visibleAnswers[question.id] === index}
                      className={`option ${visibleAnswers[question.id] === index ? "selected" : ""} ${annotations.eliminated[questionId]?.includes(index)?"is-eliminated":""}`}
                      disabled={busy || remaining === 0 || Boolean(recovery)}
                      onClick={(event) => {
                        if (event.detail>0&&annotations.hasTextSelection()) return;
                        controller.answer(question.id,index);
                      }}
                    >
                      <span className="option-letter">
                        {String.fromCharCode(65 + index)}
                      </span>
                      <span className="exam-option-text" lang="en" dir="ltr"><HighlightedExamText text={option} id={questionId+":option:"+index} ranges={annotations.highlights} notes={annotations.notes}/></span>
                    </button>
                    {annotations.eliminator&&<button type="button" className="exam-eliminate-option"
                      aria-label={`${annotations.eliminated[questionId]?.includes(index)?"Restore":"Eliminate"} option ${String.fromCharCode(65+index)}`}
                      aria-pressed={Boolean(annotations.eliminated[questionId]?.includes(index))}
                      onClick={()=>annotations.toggleEliminated(questionId,index)}>{String.fromCharCode(65+index)}</button>}
                    </div>
                  ))}
                </div>
                )}
                  </div>
                </div>
                {annotations.lineReader&&<div className="exam-reading-guide" aria-hidden="true" style={{top:`${annotations.guidePosition}%`}}/>}
                <ExamSelectionTools annotations={annotations}/>
                <div className="exam-question-actions exam-session-footer" role="toolbar"
                  aria-label="Exam question controls">
                  <button
                    className="btn ghost"
                    disabled={questionIndex === 0}
                    onClick={() => controller.move(questionIndex - 1)}
                  >
                    <ChevronLeft size={16} />
                    Previous
                  </button>
                  <button type="button" ref={mapToggle} className="btn ghost exam-session-footer-map exam-session-map-toggle"
                    aria-label="Question map" aria-expanded={navigatorOpen} aria-controls={navigatorOpen?"exam-question-map":undefined}
                    onClick={()=>setNavigatorOpen(value=>!value)}>
                    <ListChecks size={16}/> Question {questionIndex+1} / {module.questions.length}
                  </button>
                  {questionIndex < module.questions.length - 1 && (
                    <button
                      className="btn secondary"
                      onClick={() => controller.move(questionIndex + 1)}
                    >
                      Next
                      <ChevronRight size={16} />
                    </button>
                  )}
                  <button
                    className="btn primary"
                    disabled={busy || Boolean(recovery)}
                    onClick={()=>{
                      if(remaining===0)void controller.submit(true);
                      else {setNavigatorOpen(false);setSubmissionReviewKey(moduleKey);}
                    }}
                  >
                    {busy
                      ? "Saving…"
                      : remaining === 0
                        ? "Retry timed submission"
                        : (exam?.moduleIndex ?? 0) === (exam?.totalModules??4)-1
                          ? "Finish exam"
                          : "Submit module"}
                    <CheckCircle2 size={16} />
                  </button>
                </div>
              </section>
            )}
            {remaining === 0 && (
              <Note>
                Time has expired. Only answers saved before the deadline count. A timed submission runs automatically; use Retry timed submission if the connection was interrupted.
              </Note>
            )}
          </>
        )}
      </div>
    );
  if (launchFormat) {
    const selectedFormat = launchFormat;
    return (
      <>
        {error && <div className="notice" role="alert">{error}</div>}
        <ExamLaunchPanel
          format={selectedFormat}
          busy={busy}
          publishedForm={launchForm??undefined}
          onCancel={() => {setLaunchFormat(null);setLaunchForm(null);}}
          onStart={async () => {
            if (await controller.start(selectedFormat,launchForm??undefined)) {setLaunchFormat(null);setLaunchForm(null);}
          }}
        />
      </>
    );
  }
  return (
    <div className="student-exam-catalog">
      <header className="student-exam-catalog__header">
        <h2>SAT Exam Simulator</h2>
        <p>You can resume an unfinished exam for up to 24 hours. Module timers keep running while you’re away. Completed results stay in your history.</p>
      </header>
      {error && <div className="notice" role="alert">{error}</div>}
      {!catalogSection&&<div className="exam-catalog-options student-exam-options" aria-label="Exam categories">
        <article className="card student-exam-format-card" data-tone="blue">
          <div className="student-exam-format-card__header"><span className="student-exam-format-card__icon"><FileCheck2 size={27} aria-hidden="true"/></span></div>
          <h3>Practice Tests</h3><p>Choose a full or compact exam with fixed or adaptive difficulty.</p>
          <button type="button" className="btn primary student-exam-format-card__action" onClick={()=>setCatalogSection("practice")}>
            <span>Open practice tests</span><ChevronRight size={18} aria-hidden="true"/>
          </button>
        </article>
        <article className="card student-exam-format-card" data-tone="violet">
          <div className="student-exam-format-card__header"><span className="student-exam-format-card__icon"><CalendarDays size={27} aria-hidden="true"/></span></div>
          <h3>Latest SAT Exams</h3><p>Choose a full form, a two-module section test or a single timed module.</p>
          <button type="button" className="btn secondary student-exam-format-card__action" onClick={()=>setCatalogSection("latest")}>
            <span>Browse latest SAT exams</span><ChevronRight size={18} aria-hidden="true"/>
          </button>
        </article>
      </div>}
      {!catalogSection && <>
        <div className="card exam-diagnostic-action">
          <div>
            <h3>SAT diagnostic</h3>
            <p>{DIAGNOSTIC_QUESTION_COUNT} untimed questions in Practice. Find out which skills to study first.</p>
          </div>
          <button type="button" className="btn secondary" onClick={props.onDiagnostic}>
            {data.activePractice?.kind === "diagnostic" ? "Open unfinished diagnostic" : "Start SAT diagnostic"}
          </button>
        </div>
        <MiniExamLaunch accountId={props.accountId} busy={busy} onChoose={format => {
          setLaunchForm(null);
          setLaunchFormat(format);
        }}/>
      </>}
      {catalogSection&&<button type="button" className="btn ghost small student-exam-back" onClick={()=>setCatalogSection(null)}><ArrowLeft size={16} aria-hidden="true"/> All exam categories</button>}
      {catalogSection==="latest"&&<LatestSatForms onStart={attempt=>{setLaunchForm(attempt);setLaunchFormat("sat-practice");}}/>}
      {catalogSection==="practice"&&<div className="exam-catalog-options student-exam-options" aria-label="Exam formats">
        {([
          { format: "sat-adaptive", title: "Full-length adaptive", description: "Difficulty adjusts after the first module in each section.", action: "Start 98-question adaptive practice", Icon: Sparkles, tone: "blue" },
          { format: "sat-practice", title: "Full-length fixed", description: "Four timed modules with fixed difficulty.", action: "Start 98-question practice", Icon: FileCheck2, tone: "violet" },
          { format: "adaptive-practice", title: "Compact adaptive", description: "Shorter timed practice with adaptive difficulty.", action: "Start adaptive practice", Icon: Zap, tone: "teal" },
          { format: "compact", title: "Compact mock", description: "Shorter timed practice with fixed difficulty.", action: "Start timed mock", Icon: Layers, tone: "slate" },
        ] as const).map(({ format, title, description, action, Icon, tone }) => {
          const modules = examModules(format);
          const count = modules.reduce((sum, module) => sum + module.count, 0);
          const minutes = modules.reduce((sum, module) => sum + module.durationSeconds, 0) / 60;
          const fullLength = format === "sat-adaptive" || format === "sat-practice";
          return (
            <article key={format} className="card exam-catalog-card student-exam-format-card" data-tone={tone}>
              <div className="student-exam-format-card__header">
                <span className="student-exam-format-card__icon"><Icon size={25} strokeWidth={1.8} aria-hidden="true" /></span>
                <span className="student-exam-format-card__type">{fullLength ? "Full exam" : "Short exam"}</span>
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
              <div className="student-exam-format-card__facts">
                <span><ListChecks size={16} aria-hidden="true" /><strong>{count}</strong> questions</span>
                <span><Clock3 size={16} aria-hidden="true" /><strong>{minutes}</strong> min</span>
                {fullLength && <span className="student-exam-format-card__break">+ {SAT_BREAK_SECONDS / 60} min break</span>}
              </div>
              <button type="button" className={`btn ${format === "sat-adaptive" ? "primary" : "secondary"} student-exam-format-card__action`}
                disabled={busy} onClick={() => {setLaunchForm(null);setLaunchFormat(format);}}>
                <Play size={15} aria-hidden="true" /><span>{action}</span><ChevronRight size={17} aria-hidden="true" />
              </button>
            </article>
          );
        })}
      </div>}
      <section className="card exam-history student-exam-history" aria-labelledby="student-exam-history-title">
        <div className="student-exam-history__header">
          <History size={21} aria-hidden="true" />
          <h3 id="student-exam-history-title">Previous mock exams</h3>
          {!props.historyIncomplete && <span>{data.mockExams?.length ?? 0}</span>}
        </div>
        {(data.mockExams ?? []).length ? (
          <div className="student-exam-history__list">
            {data.mockExams!.map((result) => (
              <button
                type="button"
                className="btn ghost exam-history-row"
                key={result.id}
                onClick={() => controller.setSelectedResult(result)}
              >
                <span>
                  <strong>{isMiniExam(result.format) ? MINI_EXAM_MODULES[result.format].title : result.publishedForm?result.publishedForm.form.title+(result.publishedForm.section?" · "+(result.publishedForm.section==="math"?"Math":"Reading & Writing"):result.publishedForm.moduleIndex!==undefined?" · "+examModules("sat-practice",result.publishedForm.moduleIndex)[0].title:""):result.format === "sat-practice" ? "Full-length fixed" : result.format === "sat-adaptive" ? "Full-length adaptive" : result.format === "adaptive-practice" ? "Compact adaptive" : "Compact mock"}</strong>
                  <small>{new Date(result.completedAt).toLocaleDateString("en-US")} · {result.correct}/{result.total} correct</small>
                </span>
                <span>Review results <ChevronRight size={16} aria-hidden="true" /></span>
              </button>
            ))}
          </div>
        ) : !props.historyIncomplete && <p className="muted student-exam-history__empty">No completed exams yet.</p>}
      </section>
      <p className="student-exam-catalog__footnote">
        These independent exams report practice accuracy. SAT Studio does not issue official scores.
      </p>
    </div>
  );
}
