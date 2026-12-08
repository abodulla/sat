"use client";
import {useEffect,useRef,useState} from "react";
import {
  Clock3,
  ChevronLeft,
  ChevronRight,
  Play,
  ExternalLink,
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
  NotebookPen,
  Highlighter,
  Minus,
} from "lucide-react";
import { Note } from "@/features/academy/shared";
import { useExamAnnotations, HighlightedExamText } from "./ExamAnnotations";
import type { Data, ReviewItem } from "@/lib/core";
import { adaptivePracticeRoute, examModules, SAT_BREAK_SECONDS } from "@/lib/domain/mock-exams";
import { useMockExam } from "./useMockExam";
import { ExamSessionHeader } from "./ExamSessionHeader";
import { ExamJourney } from "./ExamJourney";
import { ExamResultsOverview,type StudentNextPage } from "./ExamResultsOverview";
import { ExamMathToolbox, type ExamToolTab } from "./ExamMathToolbox";
import { ExamLaunchPanel } from "./ExamLaunchPanel";
import type { ExamFormat } from "@/lib/domain/exam-types";
import { examFocusReport,filteredExamReview,type ExamReviewFilter } from "@/lib/domain/exam-insights";
import { isAnsweredExamQuestion,unansweredExamQuestionIndexes,nextExamReviewIndex } from "@/lib/domain/exam-answer-progress";

type Props = {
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
  const { data } = props;
  const [reviewFilter,setReviewFilter]=useState<ExamReviewFilter>("all");
  const [navigatorOpen,setNavigatorOpen]=useState(false);
  const [clockVisible,setClockVisible]=useState(true);
  const [mathTool,setMathTool]=useState<ExamToolTab|null>(null);
  const [launchFormat,setLaunchFormat]=useState<ExamFormat|null>(null);
  const [catalogSection,setCatalogSection]=useState<"practice"|"latest"|null>(null);
  const [warningDismissed,setWarningDismissed]=useState(false);
  const [showInstructions,setShowInstructions]=useState(false);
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
  const annotations=useExamAnnotations(moduleKey);
  const finalFive=Boolean(module && remaining>0 && remaining<=300);
  const questionId=question?.id ?? "";
  useEffect(()=>{
    setNavigatorOpen(false);
    setMathTool(null);
    setShowInstructions(false);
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
  const showingSubmitReview=moduleKey!==null &&
    submissionReviewKey===moduleKey && remaining>0;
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
        <div className="exam-module-grid">
          {selectedResult.modules.map((result) => (
            <article className="card" key={result.index}>
              <h3>{result.title}</h3>
              <p>
                {result.correct}/{result.total} correct
              </p>
              <small className="muted">
                {clock(result.seconds)}
                {result.timedOut ? " · Time expired" : ""}
              </small>
              {(selectedResult.format === "sat-adaptive" ||
                selectedResult.format === "adaptive-practice") &&
                (result.index === 1 || result.index === 3) && (
                  <p className="muted">
                    Educational difficulty route:{" "}
                    {adaptivePracticeRoute(
                      selectedResult.modules[result.index - 1].correct,
                      selectedResult.modules[result.index - 1].total,
                    ) === "challenge" ? "Challenge questions" : "Core practice questions"}.
                    This is not official SAT routing or scaled scoring.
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
          <p className="muted">
            Based only on the questions in this attempt. Review
            categories with enough questions to identify a helpful starting point;
            this is not a calibrated score prediction.
          </p>
          {focusReport && focusReport.practiceNext.length ? (
            <div className="exam-module-grid">
              {focusReport.practiceNext.map(skill => (
                <div className="exam-module-description" key={skill.section + ":" + skill.category}>
                  <strong>{skill.category}</strong>
                  <p className="muted">{skill.section === "rw" ? "Reading & Writing" : "Math"}</p>
                  <p>{skill.correct}/{skill.total} correct ({Math.round(100 * skill.accuracy)}%)</p>
                  <p className="muted">Next step: revisit these answer explanations, then
                    practice similar questions in Practice Lab.</p>
                  <div className="exam-focus-actions">
                    {props.onFocusPractice&&(
                      <button type="button" className="btn secondary small"
                        onClick={()=>props.onFocusPractice?.(skill.category)}>
                        Practice this skill
                      </button>
                    )}
                    {props.onAddStudyTask&&(
                      <button type="button" className="btn ghost small"
                        onClick={()=>props.onAddStudyTask?.(skill.category)}>
                        Add to study plan
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">
              There are no multi-question categories with missed items in this attempt.
              Review your answer explanations below to choose further practice.
            </p>
          )}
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
          <p className="muted">Filter questions to focus on mistakes and skipped responses. Correct answers and explanations remain available in every view.</p>
          <div className="exam-review-filters" role="group" aria-label="Filter reviewed answers">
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
              <h3>{result.title} · answer review</h3>
              <span className="tag">{visible.length} of {result.review.length} shown</span>
            </div>
            {visible.length===0&&
              <p className="exam-review-empty">No questions match this filter in this module.</p>}
            {visible.map(({question:q,index}) => (
              <details key={q.id}>
                <summary>
                  {q.isCorrect ? "✓" : "○"} Question {index + 1} · {q.category}
                </summary>
                {q.passage && <p className="passage">{q.passage}</p>}
                <h4>{q.prompt}</h4>
                <p>
                  Your answer:{" "}
                  {q.answerType === "numeric"
                    ? (q.numericResponse || "Unanswered")
                    : q.selected < 0 ? "Unanswered" : q.options[q.selected]}
                </p>
                <p>Correct answer: {q.answerType === "numeric"
                  ? q.numericAnswer : q.options[q.correct]}</p>
                <p className="muted">{q.explanation}</p>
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
  if (data.activeExam || (exam && !exam.result))
    return (
      <div className="exam-session-v3">
        <ExamSessionHeader
          section={module?.section ?? null}
          title={module?.title??"Resume practice"}
          moduleIndex={exam?.moduleIndex??0}
          totalModules={exam?.totalModules??4}
          remaining={remaining}
          breakRemaining={breakRemaining}
          showClock={clockVisible||finalFive}
          clockLocked={finalFive}
          onToggleClock={()=>setClockVisible(value=>!value)}
          onMathTool={setMathTool}
          onInstructions={()=>setShowInstructions(value=>!value)}
          onExit={leaveKeepingAttempt}
        />
        <ExamJourney
          moduleIndex={exam?.moduleIndex ?? 0}
          isBreak={Boolean(exam?.breakUntil && !module)}
          format={exam?.format}
        />
        {finalFive&&!warningDismissed&&<div className="exam-five-minute-alert" role="status">
          <Clock3 size={19} aria-hidden="true"/>
          <span><strong>5 minutes or less remaining</strong><small>Review unanswered questions before this module ends.</small></span>
          <button type="button" className="exam-header-tool" onClick={()=>setWarningDismissed(true)}>Dismiss</button>
        </div>}
        {mathTool&&module?.section==="math"&&<ExamMathToolbox
          tab={mathTool} onChange={setMathTool} onClose={()=>setMathTool(null)}/>}
        {showInstructions&&<section className="card exam-session-instructions"
          aria-label="SAT Studio practice exam instructions">
          <div className="card-title">
            <h2>Exam instructions</h2>
            <button type="button" className="btn ghost small"
              onClick={()=>setShowInstructions(false)}>Close instructions</button>
          </div>
          <p>Complete one timed module at a time. You may move between questions within
            the current module and mark questions for review. When a module is submitted,
            you cannot return to its questions.</p>
          <p>Module deadlines are enforced by the server. Your answers save as you work;
            check the server-save status before leaving. If time expires, the module
            submits automatically and only confirmed responses count.</p>
          <p>Full-length practice includes a break between Reading &amp; Writing and Math.
            SAT Studio practice questions and accuracy reports are not official
            College Board tests or score predictions.</p>
        </section>}
        {error && (
          <div className="notice" role="alert">
            {error}
          </div>
        )}
        {recovery && module && (
          <section className="card" role="alert" aria-label="Recover exam answers">
            <h3>Unsynced answer changes found in this browser</h3>
            <p className="muted">
              This browser has {recovery.items.length} answer change{recovery.items.length===1?"":"s"}
              {" "}that differ from the exam server, including answers you may have cleared.
              Choose which copy to use before continuing. We won't overwrite saved answers automatically.
              {recovery.items.some(item=>item.replacesSavedAnswer)
                ? " Some server answers are already filled and may be replaced or cleared if you restore."
                : " These responses have not reached the server."}
            </p>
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
              Recovery is only possible before the module deadline.
              Only answers confirmed by the server before time expires count.
            </Note>
          </section>
        )}
        {!module && exam?.breakUntil ? (
          <section className="card exam-question" aria-label="Scheduled exam break">
            <span className="tag lime">READING & WRITING COMPLETE</span>
            <h3>10-minute break before Math</h3>
            <p className="muted">
              Your Reading & Writing modules are submitted. Math questions are
              locked during the break. Your 35-minute Math timer will begin
              only after you choose Continue to Math.
            </p>
            <strong className="exam-time" aria-label="Break remaining">
              <Clock3 size={18} />
              {clock(breakRemaining)}
            </strong>
            <div className="exam-question-actions">
              <button
                className="btn primary"
                disabled={busy || breakRemaining > 0}
                onClick={() => void controller.resumeAfterBreak()}
              >
                <Play size={16} />
                {busy ? "Starting Math…" : "Continue to Math"}
              </button>
            </div>
            <Note>
              {breakRemaining > 0
                ? "The break is enforced by the server. You can safely reload this page."
                : "The break is complete. Continue when you are ready; your Math clock has not started yet."}
            </Note>
            <div className="exam-session-end-actions">
              <button type="button" className="btn secondary" onClick={leaveKeepingAttempt}>
                Exit to workspace (keep attempt)
              </button>
              <button type="button" className="btn-link" onClick={controller.discard}>
                Discard this attempt
              </button>
            </div>
          </section>
        ) : !module ? (
          <section className="card">
            <p>
              {busy
                ? "Loading your saved exam…"
                : "Your exam could not be resumed."}
            </p>
            <button className="btn ghost" onClick={controller.discard}>
              Leave this attempt
            </button>
          </section>
        ) : (
          <>
            <div className="exam-session-statusline">
              <span className="exam-session-statusline__module">
                {module.section==="rw"?"Reading & Writing":"Math"} · Module {(exam?.moduleIndex ?? 0)+1}
              </span>
              <span className="exam-session-statusline__count">
                {answeredCount} of {module.questions.length} answered · {flaggedIndexes.length} flagged
              </span>
              <progress className="exam-session-answer-progress"
                aria-label="Questions answered in current module"
                max={module.questions.length} value={answeredCount}/>
              <button type="button" ref={mapToggle} className="exam-session-map-toggle"
                aria-expanded={navigatorOpen} aria-controls="exam-question-map"
                onClick={()=>setNavigatorOpen(value=>!value)}>
                <ListChecks size={16}/>
                {navigatorOpen?"Hide question map":"Question map"}
              </button>
            </div>
            {navigatorOpen&&<section id="exam-question-map"
              className="exam-navigation-panel" aria-label="Question progress and navigation">
              <div className="exam-navigation-panel__heading">
                <div>
                  <strong>Question {questionIndex+1} of {module.questions.length}</strong>
                  <p>Choose any question below. The save indicator confirms when edits reach the server.</p>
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
            <div className={`exam-save-status ${saveState.failed>0?"exam-save-status--failed":""}`}
              role="status" aria-label="Exam answer save status" aria-live="polite">
              <span className="exam-save-status__icon" aria-hidden="true">
                {saveState.failed>0?<CloudAlert size={18}/>:
                  saveState.pending>0?<LoaderCircle size={18} className="exam-save-status__spinner"/>:
                  <Cloud size={18}/>}
              </span>
              <div className="exam-save-status__copy">
                <strong>{saveState.failed>0
                  ? `${saveState.failed} answer change${saveState.failed===1?"":"s"} not confirmed`
                  : saveState.pending>0
                  ? `Saving ${saveState.pending} answer change${saveState.pending===1?"":"s"}…`
                  : saveState.lastConfirmedAt!==null
                  ? "Latest answers saved to exam server"
                  : answeredCount>0?"Saved exam answers loaded":"Ready to save your answers"}</strong>
                <p>{saveState.failed>0
                  ? remaining>0
                    ? "These edits are still in this browser. Retry before the timer ends."
                    : "Time has expired. Only answers saved before the deadline count."
                  : saveState.pending>0?"Keep this tab open until saving finishes."
                  : "The question map shows browser answers; this indicator tracks server confirmation."}</p>
              </div>
              {saveState.failed>0&&remaining>0&&!busy&&!recovery&&
                <button className="btn secondary small" type="button"
                  onClick={controller.retryUnsavedAnswers}>
                  Retry unsaved answers
                </button>}
            </div>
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
              <section className="card exam-question">
                <div className="exam-question-actions" style={{ justifyContent: "space-between" }}>
                  <span className="exam-question-context">Question {questionIndex+1} of {module.questions.length}</span>
                  <button
                    className="btn ghost small"
                    type="button"
                    aria-pressed={flaggedIds.includes(question.id)}
                    disabled={remaining === 0 || busy || Boolean(recovery)}
                    onClick={() => controller.toggleFlag(question.id)}
                  >
                    <Flag size={15} />
                    {flaggedIds.includes(question.id) ? "Remove review flag" : "Flag for review"}
                  </button>
                </div>
                <div className="exam-annotation-toolbar" role="group" aria-label="Question tools">
                  {question.answerType!=="numeric"&&<button type="button" aria-pressed={annotations.eliminator}
                    onClick={()=>annotations.setEliminator(value=>!value)}><Eraser size={15} aria-hidden="true"/> Option eliminator</button>}
                  <button type="button" onMouseDown={event=>event.preventDefault()} onClick={()=>annotations.highlightSelection(questionId)}>
                    <Highlighter size={15} aria-hidden="true"/> Highlight selection</button>
                  <button type="button" aria-pressed={annotations.notesOpen} onClick={()=>annotations.setNotesOpen(value=>!value)}>
                    <NotebookPen size={15} aria-hidden="true"/> Notes</button>
                  <button type="button" aria-pressed={annotations.lineReader} onClick={()=>annotations.setLineReader(value=>!value)}>
                    <Minus size={15} aria-hidden="true"/> Line reader</button>
                  {annotations.hasHighlights(questionId)&&<button type="button" onClick={()=>annotations.clearHighlights(questionId)}>Clear highlights</button>}
                  {annotations.lineReader&&<label className="exam-line-reader-control">Reading guide
                    <input type="range" min={0} max={100} value={annotations.guidePosition}
                      onChange={event=>annotations.setGuidePosition(Number(event.target.value))}/></label>}
                </div>
                {annotations.message&&<p className="exam-annotation-message" role="status">{annotations.message}</p>}
                {annotations.notesOpen&&<label className="exam-question-notes">
                  <span>Question notes (temporary, this module only)</span>
                  <textarea value={annotations.notes[questionId]??""} maxLength={2000} rows={3}
                    onChange={event=>annotations.setNotes(previous=>({...previous,[questionId]:event.target.value}))}/>
                </label>}
                <div className={`exam-hybrid-question-layout ${question.passage ? "has-passage" : ""}`}>
                  {question.passage && (
                    <div className="exam-hybrid-passage">
                      <span>TEXT PASSAGE</span>
                      <p className="passage"><HighlightedExamText text={question.passage} id={questionId+":passage"} ranges={annotations.highlights}/></p>
                    </div>
                  )}
                  <div className="exam-hybrid-answer-area">
                    <span className="exam-hybrid-question-number" aria-label={`Question ${questionIndex+1}`}>
                      {questionIndex+1}
                    </span>
                    <h3 tabIndex={-1} ref={questionHeading}><HighlightedExamText text={question.prompt} id={questionId+":prompt"} ranges={annotations.highlights}/></h3>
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
                      onClick={() => controller.answer(question.id, index)}
                    >
                      <span className="option-letter">
                        {String.fromCharCode(65 + index)}
                      </span>
                      <span className="exam-option-text"><HighlightedExamText text={option} id={questionId+":option:"+index} ranges={annotations.highlights}/></span>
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
                  <button type="button" className="btn ghost exam-session-footer-map"
                    aria-expanded={navigatorOpen} aria-controls="exam-question-map"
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
                      else setSubmissionReviewKey(moduleKey);
                    }}
                  >
                    {busy
                      ? "Saving…"
                      : remaining === 0
                        ? "Retry timed submission"
                        : (exam?.moduleIndex ?? 0) === 3
                          ? "Finish exam"
                          : "Submit module"}
                    <CheckCircle2 size={16} />
                  </button>
                </div>
              </section>
            )}
            {remaining === 0 && (
              <Note>
                Time has expired. Only answers saved before the deadline count.
                A timed submission runs automatically; use Retry timed
                submission if the connection was interrupted.
              </Note>
            )}
            <div className="exam-session-end-actions">
              <button type="button" className="btn secondary" onClick={leaveKeepingAttempt}>
                Exit to workspace (keep attempt)
              </button>
              <button type="button" className="btn-link" onClick={controller.discard}>
                Discard this attempt
              </button>
            </div>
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
          onCancel={() => setLaunchFormat(null)}
          onStart={async () => {
            if (await controller.start(selectedFormat)) setLaunchFormat(null);
          }}
        />
      </>
    );
  }
  return (
    <div className="student-exam-catalog">
      <header className="student-exam-catalog__header">
        <h2>SAT Exam Simulator</h2>
        <p>Practice with SAT Studio or explore official SAT resources.</p>
      </header>
      {error && <div className="notice" role="alert">{error}</div>}
      {!catalogSection&&<div className="exam-catalog-options student-exam-options" aria-label="Exam categories">
        <article className="card student-exam-format-card" data-tone="blue">
          <div className="student-exam-format-card__header"><span className="student-exam-format-card__icon"><FileCheck2 size={27} aria-hidden="true"/></span></div>
          <h3>Practice Tests</h3><p>Full-length and compact timed SAT Studio exams.</p>
          <button type="button" className="btn primary student-exam-format-card__action" onClick={()=>setCatalogSection("practice")}>
            <span>Open practice tests</span><ChevronRight size={18} aria-hidden="true"/>
          </button>
        </article>
        <article className="card student-exam-format-card" data-tone="violet">
          <div className="student-exam-format-card__header"><span className="student-exam-format-card__icon"><CalendarDays size={27} aria-hidden="true"/></span></div>
          <h3>Latest SAT Exams</h3><p>Official released practice resources and exam materials.</p>
          <button type="button" className="btn secondary student-exam-format-card__action" onClick={()=>setCatalogSection("latest")}>
            <span>Browse latest SAT exams</span><ChevronRight size={18} aria-hidden="true"/>
          </button>
        </article>
      </div>}
      {catalogSection&&<button type="button" className="btn ghost small student-exam-back" onClick={()=>setCatalogSection(null)}><ArrowLeft size={16} aria-hidden="true"/> All exam categories</button>}
      {catalogSection==="latest"&&<section className="card student-exam-latest" aria-label="Latest SAT Exams">
        <CalendarDays size={27} aria-hidden="true"/>
        <h3>Official SAT practice resources</h3>
        <p>No verified recent official exam papers have been added to SAT Studio yet. Use College Board's current practice tests directly in Bluebook.</p>
        <a className="btn primary" href="https://satsuite.collegeboard.org/practice/practice-tests/bluebook" target="_blank" rel="noopener noreferrer">Open official practice tests <ExternalLink size={15} aria-hidden="true"/></a>
      </section>}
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
                disabled={busy} onClick={() => setLaunchFormat(format)}>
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
                  <strong>{result.format === "sat-practice" ? "Full-length fixed" : result.format === "sat-adaptive" ? "Full-length adaptive" : result.format === "adaptive-practice" ? "Compact adaptive" : "Compact mock"}</strong>
                  <small>{new Date(result.completedAt).toLocaleDateString()} · {result.correct}/{result.total} correct</small>
                </span>
                <span>Review results <ChevronRight size={16} aria-hidden="true" /></span>
              </button>
            ))}
          </div>
        ) : <p className="muted student-exam-history__empty">No completed exams yet.</p>}
      </section>
      <p className="student-exam-catalog__footnote">
        Independent SAT-style practice, not official SAT scoring.
      </p>
    </div>
  );
}
