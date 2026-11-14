"use client";
import { SectionHeading } from "@/components/ui/StudioUI";
import {nextMissedPracticeFocus} from "@/lib/domain/practice-recovery-focus";
import type { PracticeRecord, ReviewItem } from "@/lib/core";
import { formatMinutes } from "@/lib/core";
import { Bookmark as BookmarkIcon, Check, RotateCcw, X } from "lucide-react";
export function ReviewPanel({
  record,
  onAgain,
  onPracticeMisses,
  onBookmark,
  savedQuestionIds = [],
}: {
  record: PracticeRecord;
  onAgain: () => void;
  onPracticeMisses?: (category: string) => void;
  onBookmark?: (question: ReviewItem) => void;
  savedQuestionIds?: string[];
}) {
  const percent = Math.round((100 * record.correct) / record.total);
  const missedFocus=nextMissedPracticeFocus(record.review??[]);
  return (
    <>
      <SectionHeading
        title="Session complete"
        description="Review every explanation. That's where the learning happens."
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
            {record.category} · {formatMinutes(record.seconds)} of practice
          </p>
          <div
            className="score-split"
            style={{ justifyContent: "center", marginTop: 17 }}
          >
            <span>
              <strong>{record.correct}</strong> correct
            </span>
            <span>
              <strong>{record.total - record.correct}</strong> incorrect or
              unanswered
            </span>
            <span>
              <strong>{record.total}</strong> questions
            </span>
          </div>
        </div>
        {missedFocus && onPracticeMisses && (
          <div className="dash-focus" style={{marginTop:18}}>
            <strong>Turn your mistakes into a new practice session</strong>
            <p className="muted">{missedFocus.missed} missed out of {missedFocus.attempted}
              {" "}answered in {missedFocus.category}. A fresh question set helps you
              check your understanding, not memorize the same answers.</p>
            <button type="button" className="btn primary"
              onClick={()=>onPracticeMisses(missedFocus.category)}>
              Practice this missed skill
            </button>
          </div>
        )}
      </section>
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
                {q.isCorrect ? "Correct" : "Review needed"}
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
          </div>
        ))}
      </section>
    </>
  );
}
