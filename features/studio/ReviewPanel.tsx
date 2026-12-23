"use client";
import { CompareWithSolution } from "./ChoiceComparison";
import { SessionReplay, ReflectionHistory } from "./PracticeReflection";
import { SectionHeading } from "@/components/ui/StudioUI";
import {nextMissedPracticeFocus} from "@/lib/domain/practice-recovery-focus";
import { diagnosticBreakdown, diagnosticHighlights } from "@/lib/domain/diagnostic";
import type { PracticeRecord, ReviewItem } from "@/lib/core";
import { formatMinutes } from "@/lib/core";
import { Bookmark as BookmarkIcon, Check, RotateCcw, X } from "lucide-react";
export function ReviewPanel({
  record,
  onAgain,
  onPracticeMisses,
  onOpenPlan,
  onBookmark,
  savedQuestionIds = [],
}: {
  record: PracticeRecord;
  onAgain: () => void;
  onPracticeMisses?: (category: string,skill?:string,section?:"rw"|"math") => void;
  onOpenPlan?: () => void;
  onBookmark?: (question: ReviewItem) => void;
  savedQuestionIds?: string[];
}) {
  const percent = Math.round((100 * record.correct) / record.total);
  const missedFocus=nextMissedPracticeFocus(record.review??[]);
  const diagnostic = record.kind === "diagnostic";
  const { fullMarks, review } = diagnosticHighlights(record);
  return (
    <>
      <SectionHeading
        title={diagnostic ? "SAT diagnostic results" : "Session complete"}
        description={diagnostic ? "Use this short sample to choose what to study next." : "Review the explanations and practice the skills you missed."}
        action={
          <button className="btn ghost" onClick={onAgain}>
            <RotateCcw size={16} /> New session
          </button>
        }
      />
      <section className="card">
        <div className="review-header">
          <div className="count-circle">
            <strong>{percent}%</strong>
            <small>ACCURACY</small>
          </div>
          <h2>
            {record.correct} of {record.total} correct
          </h2>
          <p className="muted" style={{ marginTop: 8 }}>
            {diagnostic ? "SAT diagnostic" : record.category} · {formatMinutes(record.seconds)} of practice
          </p>
          {diagnostic ? (
            onOpenPlan && <button type="button" className="btn primary diagnostic-plan-action" onClick={onOpenPlan}>
              Build my study plan
            </button>
          ) : (
            <div className="score-split" style={{ justifyContent: "center", marginTop: 17 }}>
              <span><strong>{record.correct}</strong> correct</span>
              <span><strong>{record.total - record.correct}</strong> incorrect or unanswered</span>
              <span><strong>{record.total}</strong> questions</span>
            </div>
          )}
        </div>
        {diagnostic && (
          <section className="diagnostic-summary" aria-label="Diagnostic breakdown">
            {fullMarks.length > 0 && <p><strong>Full marks in this sample</strong> · {fullMarks.map(domain => domain.category).join(", ")}</p>}
            {review && <p><strong>Review {review.category}</strong> · {review.correct} of {review.total} correct. Read the explanations below, then try a fresh set.</p>}
            {!review && record.total === record.correct && <p>You answered every question correctly. Try a timed set to check your pace.</p>}
            <div className="table-wrapper">
              <table className="data-table">
                <thead><tr><th scope="col">SAT section and domain</th><th scope="col">Correct</th></tr></thead>
                {diagnosticBreakdown(record).filter(({ total }) => total > 0).map(({ section, label, correct, total, domains }) => (
                  <tbody key={section}>
                    <tr><th scope="rowgroup">{label}</th><td><strong>{correct} / {total}</strong></td></tr>
                    {domains.map((domain) => (
                      <tr key={domain.category}>
                        <th scope="row">{domain.category}</th><td>{domain.correct} / {domain.total}</td>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
            <p className="muted">This sample measures question accuracy only. Review your available time in Study Planner before adding tasks to your calendar.</p>
          </section>
        )}
        {missedFocus && onPracticeMisses && (
          <div className="dash-focus" style={{marginTop:18}}>
            <strong>Turn your mistakes into a new practice session</strong>
            <p className="muted">{missedFocus.missed} to review out of {missedFocus.attempted}
              {" "}questions in {missedFocus.category}. A fresh question set helps you check your understanding, not memorize the same answers.</p>
            <button type="button" className="btn primary"
              onClick={()=>onPracticeMisses(missedFocus.category,missedFocus.skill,missedFocus.section)}>
              Practice this missed skill
            </button>
          </div>
        )}
      </section>
      <SessionReplay key={record.id} record={record}/>
      <section className="card" style={{ marginTop: 18 }}>
        <div className="card-title">
          <h3>Answer-by-answer review</h3>
          <span className="tag">EXPLANATIONS</span>
        </div>
        {record.review?.map((q, i) => (
          <div className="review-item" key={`${q.id}-${i}`}>
            <div className="history-card-head">
              <span className="muted tiny">
                QUESTION {i + 1} · {q.category}
              </span>
              <span className={`pill ${q.isCorrect ? "green" : "orange"}`}>
                {q.guessed ? (q.isCorrect ? "Correct · guessed" : "Review needed · guessed") : q.isCorrect ? "Correct" : "Review needed"}
              </span>
            </div>
            {q.passage && <div className="passage">{q.passage}</div>}
            <h4>{q.prompt}</h4>
            {onBookmark && (
              <button
                className="btn ghost small"
                aria-pressed={savedQuestionIds.includes(q.id)}
                onClick={() => onBookmark(q)}
              >
                <BookmarkIcon size={15} />
                {savedQuestionIds.includes(q.id)
                  ? "Saved question"
                  : "Save question"}
              </button>
            )}
            {q.answerType === "numeric" ? (
              <div className="answer-feedback">
                <strong>Your response: {q.numericResponse || "Unanswered"}</strong>
                <p>Correct response: {q.numericAnswer}</p>
              </div>
            ) : q.options.map((op, j) => (
              <div
                className={`option review-option ${j === q.correct ? "correct" : j === q.selected ? "incorrect" : ""}`}
                key={j}
                style={{ cursor: "default" }}
              >
                <span className="option-letter">
                  {String.fromCharCode(65 + j)}
                </span>
                <span>{op}</span>
                {j === q.correct && (
                  <Check
                    size={17}
                    style={{ marginLeft: "auto", color: "var(--lime)" }}
                  />
                )}
                {j === q.selected && j !== q.correct && (
                  <X
                    size={17}
                    style={{ marginLeft: "auto", color: "var(--red)" }}
                  />
                )}
              </div>
            ))}
            <div className="answer-feedback">
              <strong>
                {q.answerType === "numeric"
                  ? (q.isCorrect ? "Well done!" : "Review the numeric response above")
                  : q.selected === -1
                  ? "Not answered"
                  : q.isCorrect
                    ? "Well done!"
                    : "Correct answer: " + String.fromCharCode(65 + q.correct)}
              </strong>
              <p style={{ marginTop: 6 }}>{q.explanation}</p>
            </div>
            {q.answerType !== "numeric" && <CompareWithSolution
              options={q.options} selected={q.selected} solution={q}
              compare={record.reflections?.[q.id]?.compare}/>}
            {(q.assisted || q.guessed || q.reviewRequested || record.reflections?.[q.id]?.note ||
              record.reflections?.[q.id]?.compare) && (
              <details className="choice-review">
                <summary>Reasoning & help history</summary>
                <ReflectionHistory q={q} detail={record.reflections?.[q.id]}/>
              </details>
            )}
          </div>
        ))}
      </section>
    </>
  );
}
