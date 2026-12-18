"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
import { adaptivePracticeRoute, examModules, SAT_BREAK_SECONDS } from "@/lib/domain/mock-exams";
import { useMockExam } from "./useMockExam";
import { ExamSessionHeader } from "./ExamSessionHeader";
import { ExamBreakScreen } from "./ExamBreakScreen";
import { ExamResultsOverview,type StudentNextPage } from "./ExamResultsOverview";
import { ExamMathToolbox, type ExamToolTab } from "./ExamMathToolbox";
import { ExamLaunchPanel } from "./ExamLaunchPanel";
import type { ExamFormat, PublishedSatAttempt } from "@/lib/domain/exam-types";
import { LatestSatForms } from "./LatestSatForms";
import { examFocusReport,filteredExamReview,type ExamReviewFilter } from "@/lib/domain/exam-insights";
import { isAnsweredExamQuestion,unansweredExamQuestionIndexes,nextExamReviewIndex } from "@/lib/domain/exam-answer-progress";

type Props = {
  accountId:string|null;
  data: Data;
  onChange: (update: (previous: Data) => Data) => void;
  onToast: (message: string, error?: boolean) => void;
  onBookmark?: (review: ReviewItem) => void;
  savedQuestionIds?: string[];
  /** Leave the focused exam screen without discarding the saved attempt. */
  onLeaveExamView?: () => void;
  onOpenStudentPage?: (page:StudentNextPage)=>void;
  onFocusPractice?: (category:string)=>void;
  onAddStudyTask?: (category:string)=>void;
};
const clock = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
export function MockExamsPanel(props: Props) {
  const { t: ui } = useInterfaceLanguage();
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
  const controller = useMockExam(props);
  const { exam, busy, error, remaining, breakRemaining, selectedResult, recovery, saveState } = controller;
  const module = exam?.module;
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
    if (!moduleKey || recovery || showingSubmitReview) return;
    const frame = requestAnimationFrame(() => questionHeading.current?.focus({preventScroll:true}));
    return () => cancelAnimationFrame(frame);
  }, [moduleKey, questionIndex, recovery, showingSubmitReview]);
  useEffect(()=>{
    if(!showingSubmitReview)return;
    const frame=requestAnimationFrame(()=>submissionHeading.current?.focus());
    return()=>cancelAnimationFrame(frame);
  },[showingSubmitReview]);
  if (selectedResult)
    return (
      <>
        <ExamResultsOverview result={selectedResult}
          onBack={()=>{controller.setSelectedResult(null);setCatalogSection(null);}}
          onOpenStudentPage={props.onOpenStudentPage}/>
        <p className="muted" style={{overflowWrap:"anywhere"}}>{ui("Submission receipt ·")} {selectedResult.receiptId??"SAT-"+selectedResult.id}</p>
        <div className="exam-module-grid">
          {selectedResult.modules.map((result) => (
            <article className="card" key={result.index}>
              <h3>{result.title}</h3>
              <p>
                {result.correct}/{result.total} {ui("correct")}
              </p>
              <small className="muted">
                {clock(result.seconds)}
                {result.timedOut ? " " + ui("· Time expired") : ""}
              </small>
              {(selectedResult.format === "sat-adaptive" ||
                selectedResult.format === "adaptive-practice") &&
                (result.index === 1 || result.index === 3) && (
                  <p className="muted">
                    {ui("Educational difficulty route:")}{" "}
                    {adaptivePracticeRoute(
                      selectedResult.modules[result.index - 1].correct,
                      selectedResult.modules[result.index - 1].total,
                    ) === "challenge" ? ui("Challenge questions") : ui("Core practice questions")}{ui(". This is not official SAT routing or scaled scoring.")}
                  </p>
                )}
            </article>
          ))}
        </div>
        <section className="card" aria-labelledby="exam-focus-title">
          <div className="card-title">
            <h3 id="exam-focus-title">{ui("Exam results and review")}</h3>
            <span className="tag lime">{ui("OBSERVED PRACTICE")}</span>
          </div>
          <p className="muted">
            {ui("Based only on the questions in this attempt. Review categories with enough questions to identify a helpful starting point; this is not a calibrated score prediction.")}
          </p>
          {focusReport && focusReport.practiceNext.length ? (
        <div className="exam-module-grid">
              {focusReport.practiceNext.map(skill => (
                <div className="exam-module-description" key={skill.section + ":" + skill.category}>
                  <strong>{skill.category}</strong>
                  <p className="muted">{skill.section === "rw" ? ui("Reading & Writing") : ui("Math")}</p>
                  <p>{skill.correct}/{skill.total} {ui("correct (")}{Math.round(100 * skill.accuracy)}%)</p>
                  <p className="muted">{ui("Next step: revisit these answer explanations, then practice similar questions in Practice Lab.")}</p>
                  <div className="exam-focus-actions">
                    {props.onFocusPractice&&(
                      <button type="button" className="btn secondary small"
                        onClick={()=>props.onFocusPractice?.(skill.category)}>
                        {ui("Practice this skill")}
                      </button>
                    )}
                    {props.onAddStudyTask&&(
                      <button type="button" className="btn ghost small"
                        onClick={()=>props.onAddStudyTask?.(skill.category)}>
                        {ui("Add to study plan")}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">
              {ui("There are no multi-question categories with missed items in this attempt. Review your answer explanations below to choose further practice.")}
            </p>
          )}
          {focusReport && (
            <p className="muted" style={{marginTop:12}}>
              {ui("Unanswered questions:")} {focusReport.unanswered}
              {focusReport.numericMath.total > 0 && (
                <> {ui("· Student-produced Math responses:")} {focusReport.numericMath.correct}/{focusReport.numericMath.total} {ui("correct")}</>
              )}
            </p>
          )}
        </section>
        <section className="card exam-review-toolbar" aria-label={ui("Answer review filters")}>
          <div className="card-title">
            <h3>{ui("Review your answers")}</h3>
            <span className="tag">{resultItems.length} {ui("questions")}</span>
          </div>
          <p className="muted">{ui("Filter questions to focus on mistakes and skipped responses. Correct answers and explanations remain available in every view.")}</p>
          <div className="exam-review-filters" role="group" aria-label={ui("Filter reviewed answers")}>
            {([
              ["all","All answers",resultItems.length],
              ["needs-review","Needs review",resultItems.filter(q=>!q.isCorrect).length],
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
              <h3>{result.title} {ui("· answer review")}</h3>
              <span className="tag">{visible.length} {ui("of")} {result.review.length} {ui("shown")}</span>
            </div>
            {visible.length===0&&
              <p className="exam-review-empty">{ui("No questions match this filter in this module.")}</p>}
            {visible.map(({question:q,index}) => (
              <details key={q.id}>
                <summary>
                  {q.isCorrect ? "✓" : "○"} {ui("Question")} {index + 1} · {q.category}
                </summary>
                {q.passage && <p className="passage" lang="en" dir="ltr">{q.passage}</p>}
                <h4>{q.prompt}</h4>
                <p>
                  {ui("Your answer:")}{" "}
                  {q.answerType === "numeric"
                    ? (q.numericResponse || "Unanswered")
                    : q.selected < 0 ? ui("Unanswered") : q.options[q.selected]}
                </p>
                <p>{ui("Correct answer:")} {q.answerType === "numeric"
                  ? q.numericAnswer : q.options[q.correct]}</p>
                <p className="muted">{q.explanation}</p>
                {props.onBookmark && (
                  <button
                    className="btn ghost small"
                    onClick={() => props.onBookmark?.(q)}
                  >
                    {props.savedQuestionIds?.includes(q.id)
                      ? ui("Remove bookmark")
                      : ui("Save question")}
                  </button>
                )}
              </details>
            ))}
          </section>;
        })}
      </>
    );
  if (data.activeExam || (exam && !exam.result))
    return (
      <div className={`exam-session-v3${!module&&exam?.breakUntil?" exam-session-v3--break":""}`}>
        <ExamSessionHeader
          breakActive={Boolean(!module&&exam?.breakUntil)}
          section={module?.section ?? null}
          title={module?.title??"Resume practice"}
          moduleIndex={exam?.publishedForm?.moduleIndex??((exam?.moduleIndex??0)+(exam?.publishedForm?.section==="math"?2:0))}
          standalone={exam?.publishedForm?.moduleIndex!==undefined}
          remaining={remaining}
          breakRemaining={breakRemaining}
          showClock={clockVisible||finalFive}
          clockLocked={finalFive}
          onToggleClock={()=>setClockVisible(value=>!value)}
          onMathTool={setMathTool}
          onExit={leaveKeepingAttempt}
          onDiscard={controller.discard}
          saveIndicator={module&&<div className="exam-compact-save" data-state={saveState.failed>0?"failed":saveState.pending>0?"pending":"ready"}
            role="status" aria-label={ui("Exam answer save status")} aria-live="polite">
            {saveState.failed>0?<CloudAlert size={16} aria-hidden="true"/>:saveState.pending>0?<LoaderCircle size={16} className="exam-save-status__spinner" aria-hidden="true"/>:<Cloud size={16} aria-hidden="true"/>}
            <span title={saveState.failed>0?ui("Some answer changes are not confirmed by the server."):saveState.pending>0?ui("Keep this tab open until saving finishes."):saveState.lastConfirmedAt!==null?ui("Latest answers saved to exam server"):ui("Answers save automatically.")}>
              {saveState.failed>0?ui("Save failed"):saveState.pending>0?ui("Saving…"):saveState.lastConfirmedAt!==null||answeredCount>0?ui("Saved"):ui("Autosave on")}
            </span>
            {saveState.failed>0&&remaining>0&&!busy&&!recovery&&<button type="button" className="exam-header-tool" onClick={controller.retryUnsavedAnswers}>{ui("Retry unsaved answers")}</button>}
          </div>}
        />
        {module&&remaining>0&&!recovery&&<div style={{textAlign:"end"}}>
          {module.extended?<small>{ui("Extended practice time · 1.5×")}</small>:exam?.canExtend&&
            <button className="btn ghost small" type="button" disabled={busy}
              onClick={()=>{if(confirm("Add 50% extra practice time for this module?"))void controller.extend();}}>{ui("Extend practice time")}</button>}
        </div>}
        {finalFive&&!warningDismissed&&<div className="exam-five-minute-alert" role="status">
          <Clock3 size={19} aria-hidden="true"/>
          <span><strong>{ui("5 minutes or less remaining")}</strong><small>{ui("Review unanswered questions before this module ends.")}</small></span>
          <button type="button" className="exam-header-tool" onClick={()=>setWarningDismissed(true)}>{ui("Dismiss")}</button>
        </div>}
        {mathTool&&module?.section==="math"&&<ExamMathToolbox
          tab={mathTool} onChange={setMathTool} onClose={()=>setMathTool(null)}/>}
        {error && (
          <div className="notice" role="alert">
            {error}
          </div>
        )}
        {recovery && module && (
          <section className="card" role="alert" aria-label={ui("Recover exam answers")}>
            <h3>{ui("Unsynced answer changes found in this browser")}</h3>
            <p className="muted">
              {ui("This browser has")} {recovery.items.length} {ui("answer change")}{recovery.items.length===1?"":ui("s")}
              {" "}{ui("that differ from the exam server, including answers you may have cleared. Choose which copy to use before continuing. We won't overwrite saved answers automatically.")}
              {recovery.items.some(item=>item.replacesSavedAnswer)
                ? " " + ui("Some server answers are already filled and may be replaced or cleared if you restore.")
                : " " + ui("These responses have not reached the server.")}
            </p>
            <div className="exam-question-actions">
              <button className="btn primary" type="button" disabled={busy||remaining===0}
                onClick={()=>void controller.restoreBrowserAnswers()}>
                {busy?ui("Restoring…"):ui("Restore browser answers")}
              </button>
              <button className="btn ghost" type="button" disabled={busy}
                onClick={controller.keepServerAnswers}>
                {ui("Keep server answers")}
              </button>
            </div>
            <Note>
              {ui("Recovery is only possible before the module deadline. Only answers confirmed by the server before time expires count.")}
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
                ? ui("Loading your saved exam…")
                : ui("Your exam could not be resumed.")}
            </p>
            <button className="btn ghost" onClick={controller.discard}>
              {ui("Leave this attempt")}
            </button>
          </section>
        ) : (
          <>
            {navigatorOpen&&<section id="exam-question-map"
              className="exam-navigation-panel" aria-label={ui("Question progress and navigation")}>
              <div className="exam-navigation-panel__heading">
                <div>
                  <strong>{ui("Question")} {questionIndex+1} {ui("of")} {module.questions.length}</strong>

                </div>
                <span className="exam-navigation-panel__count">
                  {answeredCount} {ui("answered ·")} {unansweredIndexes.length} {ui("unanswered")}
                </span>
              </div>
              <progress className="exam-progress-meter" max={module.questions.length}
                value={answeredCount} aria-label={ui("Questions answered in this module")}/>
              <div className="exam-navigation-legend" aria-label={ui("Question map legend")}>
                <span><i className="exam-legend-dot exam-legend-dot--answered" aria-hidden="true"/>{ui("Answered")}</span>
                <span><i className="exam-legend-dot exam-legend-dot--flagged" aria-hidden="true"/>{ui("Flagged")}</span>
                <span><i className="exam-legend-dot exam-legend-dot--current" aria-hidden="true"/>{ui("Current question")}</span>
              </div>
            <div
              className="exam-question-navigation"
              aria-label={ui("Exam questions")}
            >
              {module.questions.map((q, index) => {
                const answered=isAnsweredExamQuestion(q,visibleAnswers[q.id]);
                const flagged=flaggedIds.includes(q.id);
                return <button type="button" key={q.id}
                  aria-label={`Question ${index+1}, ${answered?"answered":"not answered"}${flagged?", flagged for review":""}`}
                  aria-current={questionIndex===index?"step":undefined}
                  className={`filter-btn exam-nav-question ${questionIndex===index?"selected":""} ${answered?"exam-nav-answered":""} ${flagged?"exam-nav-flagged":""}`}
                  onClick={()=>{controller.move(index);setNavigatorOpen(false);}}
                >
                  <span>{index+1}</span>
                  {answered&&<CheckCircle2 size={11} aria-hidden="true"/>}
                  {flagged&&<Flag size={11} aria-hidden="true"/>}
                </button>;
              })}
            </div>
            <div className="exam-question-actions" aria-label={ui("Module review shortcuts")}>
              <button
                className="btn ghost small"
                type="button"
                disabled={!unansweredIndexes.length}
                onClick={() => {
                  const index=nextExamReviewIndex(unansweredIndexes,questionIndex);
                  if(index!==null){controller.move(index);setNavigatorOpen(false);}
                }}
              >
                {ui("Review unanswered (")}{unansweredIndexes.length})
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
                <Flag size={14} /> {ui("Review flagged (")}{flaggedIndexes.length})
              </button>
            </div>
            </section>}
            {showingSubmitReview&&
              <section className="card exam-submit-review" role="region"
                aria-label={ui("Review module before submission")}>
                <div className="exam-submit-review__heading">
                  <span className="tag lime">{ui("REVIEW CHECKPOINT")}</span>
                  <h3 tabIndex={-1} ref={submissionHeading}>{ui("Review before submitting")}</h3>
                  <p>{ui("When you submit this module, you cannot return to its questions. Your SAT Studio practice result is calculated after the full exam.")}</p>
                </div>
                <div className="exam-submit-review__stats">
                  <div><strong>{answeredCount}</strong><span>{ui("Answered")}</span></div>
                  <div><strong>{unansweredIndexes.length}</strong><span>{ui("Unanswered")}</span></div>
                  <div><strong>{flaggedIndexes.length}</strong><span>{ui("Flagged")}</span></div>
                </div>
                <div className="exam-review-question-grid" aria-label={ui("Review module questions")}>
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
                  <p className="exam-submit-review__note" role="note">{ui("Unanswered questions count as incorrect. You can still review them before submitting.")}</p>}
                {(saveState.failed>0||saveState.pending>0)&&
                  <p className="exam-submit-review__note" role="note">
                    {saveState.pending>0?ui("Your latest edits are still saving. Wait for confirmation before submitting."):ui("Some individual answer saves failed. Check your connection or retry them. Submission will send the current answers to the server.")}
                  </p>}
                <div className="exam-submit-review__actions">
                  {unansweredIndexes.length>0&&
                    <button className="btn ghost" type="button"
                      onClick={()=>{
                        const index=nextExamReviewIndex(unansweredIndexes,questionIndex);
                        if(index!==null)controller.move(index);
                        setSubmissionReviewKey(null);
                      }}>{ui("Next unanswered question")} <ChevronRight size={16}/></button>}
                  {flaggedIndexes.length>0&&
                    <button className="btn ghost" type="button"
                      onClick={()=>{
                        const index=nextExamReviewIndex(flaggedIndexes,questionIndex);
                        if(index!==null)controller.move(index);
                        setSubmissionReviewKey(null);
                      }}>{ui("Next flagged question")} <Flag size={16}/></button>}
                  <button className="btn ghost" type="button"
                    onClick={()=>setSubmissionReviewKey(null)}>{ui("Back to questions")}</button>
                  <button className="btn primary" type="button"
                    disabled={busy||Boolean(recovery)||saveState.pending>0}
                    onClick={()=>void controller.submit(false,true)}>
                    {busy?ui("Submitting…"):(exam?.moduleIndex??0)===(exam?.totalModules??1)-1?ui("Confirm finish exam"):ui("Confirm submit module")}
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
                        <Flag size={16} aria-hidden="true"/>{flaggedIds.includes(question.id)?ui("Remove review flag"):ui("Flag for review")}
                      </button>
                      <div className="exam-question-utilities" role="group" aria-label={ui("Question tools")}>
                        {question.answerType!=="numeric"&&<button type="button" className="exam-header-tool" aria-label={ui("Option eliminator")} title={ui("Option eliminator")} aria-pressed={annotations.eliminator} onClick={()=>annotations.setEliminator(value=>!value)}><Eraser size={17} aria-hidden="true"/></button>}
                        <button type="button" className="exam-header-tool" aria-label={ui("Line reader")} title={ui("Line reader")} aria-pressed={annotations.lineReader} onClick={()=>annotations.setLineReader(value=>!value)}><Minus size={18} aria-hidden="true"/></button>
                      </div>
                    </div>
                    {annotations.lineReader&&<label className="exam-line-reader-control">{ui("Reading guide")}
                      <input type="range" min={0} max={100} value={annotations.guidePosition}
                        onChange={event=>annotations.setGuidePosition(Number(event.target.value))}/>
                    </label>}
                    <label className="checkline">
                      <input type="checkbox" disabled={remaining===0||busy||Boolean(recovery)}
                        checked={module?.guessedIds?.includes(question.id)??false}
                        onChange={event=>void controller.markGuess(question.id,event.target.checked)}/>
                      {ui("I guessed · review after the exam")}
                    </label>
                    <h3 lang="en" dir="ltr" tabIndex={-1} ref={questionHeading}><HighlightedExamText text={question.prompt} id={questionId+":prompt"} ranges={annotations.highlights} notes={annotations.notes}/></h3>
                {question.answerType === "numeric" ? (
                  <label className="field">
                    <span>{ui("Student-produced Math answer (integer, decimal or fraction)")}</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      maxLength={40}
                      aria-label={ui("Math student-produced response")}
                      placeholder={ui("e.g. 3/4 or 0.75")}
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
                  aria-label={ui("Exam question controls")}>
                  <button
                    className="btn ghost"
                    disabled={questionIndex === 0}
                    onClick={() => controller.move(questionIndex - 1)}
                  >
                    <ChevronLeft size={16} />
                    {ui("Previous")}
                  </button>
                  <button type="button" ref={mapToggle} className="btn ghost exam-session-footer-map exam-session-map-toggle"
                    aria-label={ui("Question map")} aria-expanded={navigatorOpen} aria-controls={navigatorOpen?"exam-question-map":undefined}
                    onClick={()=>setNavigatorOpen(value=>!value)}>
                    <ListChecks size={16}/> {ui("Question")} {questionIndex+1} / {module.questions.length}
                  </button>
                  {questionIndex < module.questions.length - 1 && (
                    <button
                      className="btn secondary"
                      onClick={() => controller.move(questionIndex + 1)}
                    >
                      {ui("Next")}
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
                      ? ui("Saving…")
                      : remaining === 0
                        ? ui("Retry timed submission")
                        : (exam?.moduleIndex ?? 0) === (exam?.totalModules??4)-1
                          ? ui("Finish exam")
                          : ui("Submit module")}
                    <CheckCircle2 size={16} />
                  </button>
                </div>
              </section>
            )}
            {remaining === 0 && (
              <Note>
                {ui("Time has expired. Only answers saved before the deadline count. A timed submission runs automatically; use Retry timed submission if the connection was interrupted.")}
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
        <h2>{ui("SAT Exam Simulator")}</h2>
        <p>{ui("Resume within 24 hours of starting. Module timers keep running. Completed results stay in Previous mock exams.")}</p>
      </header>
      {error && <div className="notice" role="alert">{error}</div>}
      {!catalogSection&&<div className="exam-catalog-options student-exam-options" aria-label={ui("Exam categories")}>
        <article className="card student-exam-format-card" data-tone="blue">
          <div className="student-exam-format-card__header"><span className="student-exam-format-card__icon"><FileCheck2 size={27} aria-hidden="true"/></span></div>
          <h3>{ui("Practice Tests")}</h3><p>{ui("Full-length and compact timed SAT Studio exams.")}</p>
          <button type="button" className="btn primary student-exam-format-card__action" onClick={()=>setCatalogSection("practice")}>
            <span>{ui("Open practice tests")}</span><ChevronRight size={18} aria-hidden="true"/>
          </button>
        </article>
        <article className="card student-exam-format-card" data-tone="violet">
          <div className="student-exam-format-card__header"><span className="student-exam-format-card__icon"><CalendarDays size={27} aria-hidden="true"/></span></div>
          <h3>{ui("Latest SAT Exams")}</h3><p>{ui("Browse published SAT forms by date and region.")}</p>
          <button type="button" className="btn secondary student-exam-format-card__action" onClick={()=>setCatalogSection("latest")}>
            <span>{ui("Browse latest SAT exams")}</span><ChevronRight size={18} aria-hidden="true"/>
          </button>
        </article>
      </div>}
      {catalogSection&&<button type="button" className="btn ghost small student-exam-back" onClick={()=>setCatalogSection(null)}><ArrowLeft size={16} aria-hidden="true"/> {ui("All exam categories")}</button>}
      {catalogSection==="latest"&&<LatestSatForms onStart={attempt=>{setLaunchForm(attempt);setLaunchFormat("sat-practice");}}/>}
      {catalogSection==="practice"&&<div className="exam-catalog-options student-exam-options" aria-label={ui("Exam formats")}>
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
                <span className="student-exam-format-card__type">{fullLength ? ui("Full exam") : ui("Short exam")}</span>
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
              <div className="student-exam-format-card__facts">
                <span><ListChecks size={16} aria-hidden="true" /><strong>{count}</strong> {ui("questions")}</span>
                <span><Clock3 size={16} aria-hidden="true" /><strong>{minutes}</strong> {ui("min")}</span>
                {fullLength && <span className="student-exam-format-card__break">+ {SAT_BREAK_SECONDS / 60} {ui("min break")}</span>}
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
          <h3 id="student-exam-history-title">{ui("Previous mock exams")}</h3>
          <span>{(data.mockExams ?? []).length}</span>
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
                  <strong>{result.publishedForm?result.publishedForm.form.title+(result.publishedForm.section?" · "+(result.publishedForm.section==="math"?"Math":"Reading & Writing"):result.publishedForm.moduleIndex!==undefined?" · "+examModules("sat-practice",result.publishedForm.moduleIndex)[0].title:""):result.format === "sat-practice" ? ui("Full-length fixed") : result.format === "sat-adaptive" ? ui("Full-length adaptive") : result.format === "adaptive-practice" ? ui("Compact adaptive") : ui("Compact mock")}</strong>
                  <small>{new Date(result.completedAt).toLocaleDateString()} · {result.correct}/{result.total} {ui("correct")}</small>
                </span>
                <span>{ui("Review results")} <ChevronRight size={16} aria-hidden="true" /></span>
              </button>
            ))}
          </div>
        ) : <p className="muted student-exam-history__empty">{ui("No completed exams yet.")}</p>}
      </section>
      <p className="student-exam-catalog__footnote">
        {ui("Independent SAT-style practice, not official SAT scoring.")}
      </p>
    </div>
  );
}
