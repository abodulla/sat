"use client";
import { Head, Note, secs } from "@/features/academy/shared";
import { CheckCircle2, Timer } from "lucide-react";
import { QuestionDrawing } from "./ClassroomQuestionPreview";
import { parseMathResponse } from "@/lib/domain/math-number";
import type { ClassroomsViewProps } from "./useClassroomsController";
export function ClassroomAttempt({
  title,
  activity,
  description,
  kind,
  responses,
  remaining,
  section,
  difficulty,
  setResponses,
  chooseAnswer,
  retryUnsavedQuizAnswers,
  answerSaveError,
  answerSavesPending,
  timedSubmitError,
  timedSubmitClosed,
  submit,
  busy,
}: Pick<
  ClassroomsViewProps,
  | "title"
  | "activity"
  | "description"
  | "kind"
  | "responses"
  | "remaining"
  | "section"
  | "difficulty"
  | "setResponses"
  | "chooseAnswer"
  | "retryUnsavedQuizAnswers"
  | "answerSaveError"
  | "answerSavesPending"
  | "timedSubmitError"
  | "timedSubmitClosed"
  | "submit"
  | "busy"
> & { activity: NonNullable<ClassroomsViewProps["activity"]> }) {
  const invalid = (answer: number | string) =>
    typeof answer === "string" && answer.trim() !== "" && parseMathResponse(answer) === null;
  return (
    <>
      <Head
        title={activity.assignment.title}
        description={`${activity.assignment.kind.toUpperCase()} · ${activity.questions.length} questions · ${activity.assignment.durationMinutes} minute limit`}
      />
      <div className="academy-row" style={{ marginBottom: 18 }}>
        <span className="tag">
          {Object.values(responses).filter(value=>typeof value === "string"
            ? parseMathResponse(value) !== null : Number.isInteger(value)&&value>=0).length}
          {" "}/ {activity.questions.length} answered
        </span>
        <span className="muted" role="status">
          {answerSaveError?"Some answers not yet saved":answerSavesPending>0?"Saving quiz answers…":
            Object.keys(responses).length>0?"Answer changes confirmed":"Ready to save answers"}
        </span>
        <span className={`academy-clock ${remaining < 60 ? "danger" : ""}`}>
          <Timer size={16} /> {secs(remaining)}
        </span>
      </div>
      {answerSaveError && <div className="notice" role="alert">
        <p>{answerSaveError} Once time expires, only answers already confirmed by the server can be graded.</p>
        {remaining > 0 && <button type="button" className="btn secondary small"
          disabled={busy || answerSavesPending > 0}
          onClick={retryUnsavedQuizAnswers}>
          Retry unsaved answers
        </button>}
      </div>}
      {timedSubmitError && remaining===0 && <div className="notice" role="alert">
        {timedSubmitError}
      </div>}
      {activity.questions.map((q, i) => (
        <section className="card academy-question" key={q.id}>
          <div className="academy-row">
            <span className="tag">
              Question {i + 1} · {q.category}
            </span>
            <span className="muted">{q.difficulty}</span>
          </div>
          {q.passage && <div className="passage">{q.passage}</div>}
          <h3>{q.prompt}</h3>
          {q.diagram && <QuestionDrawing diagram={q.diagram}/>}
          {q.answerType === "numeric" && <label className="field">
            <span>Numeric answer for question {i + 1}</span>
            <input maxLength={40} disabled={remaining === 0 || busy}
              value={typeof responses[q.id] === "string" ? responses[q.id] : ""}
              autoComplete="off" aria-invalid={invalid(responses[q.id])}
              onChange={event => chooseAnswer(q.id, event.target.value)} />
            <small className="muted">{invalid(responses[q.id]) ? "Check your entry. " : ""}
              Use an integer, decimal or fraction up to ±1,000,000. Leave empty to skip.
            </small>
          </label>}
          <div className="academy-choices">
            {q.options.map((option, j) => (
              <button
                key={j}
                className={`option ${responses[q.id] === j ? "selected" : ""}`}
                onClick={() => chooseAnswer(q.id,j)}
                disabled={remaining === 0 || busy}
              >
                <span className="option-letter">
                  {String.fromCharCode(65 + j)}
                </span>
                {option}
              </button>
            ))}
          </div>
        </section>
      ))}
      <div className="card academy-row">
        <span className="muted">
          Answers are privately saved on the server and restored if you reopen this activity. Unanswered questions count incorrect. The timer continues after refresh.
        </span>
        <button
          className="btn primary"
          onClick={()=>void submit()}
          disabled={busy || timedSubmitClosed || (remaining > 0 && Object.values(responses).some(invalid))}
        >
          {remaining===0 ? "Retry timed submission" : "Submit answers"} <CheckCircle2 size={16} />
        </button>
      </div>
      {remaining === 0 && (
        <Note>
          {timedSubmitClosed
            ? "The timed submission window has closed. Ask your teacher to assign a new session if your answers were not graded."
            : "Time expired. SAT Studio is submitting your previously saved answers automatically. If the connection fails, it retries for up to one minute. You can also retry manually."}
        </Note>
      )}
    </>
  );
}
