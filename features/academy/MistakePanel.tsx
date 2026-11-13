"use client";
import { fmtDate, Head, Note } from "@/features/academy/shared";
import { completedMistakes } from "@/lib/domain/completed-mistakes";
import { CONCEPT_LESSONS } from "@/lib/domain/concepts";
import type { Data, ReviewItem } from "@/lib/core";
import type { MistakeReason } from "@/lib/domain/mistakes";
import { ArrowRight, BrainCircuit, BookOpenCheck } from "lucide-react";
import { useState } from "react";
export function MistakePanel({
  data,
  onFocus,
  onTutor,
  onAgent,
  onLesson,
  onBookmark,
  onTag,
}: {
  data: Data;
  onFocus: (category: string) => void;
  onTutor: (questionId: string) => void;
  onBookmark?: (question: ReviewItem) => void;
  onAgent?: (questionId: string) => void;
  onLesson?: (lessonId: string) => void;
  onTag?: (questionId: string, reason: MistakeReason) => void;
}) {
  const wrong = completedMistakes(data);
  const [cat, setCat] = useState("all");
  const [show, setShow] = useState<string | null>(null);
  const filtered = wrong.filter(
    (x) => cat === "all" || x.review.category === cat,
  );
  const frequency = new Map<string, number>();
  for (const item of wrong) frequency.set(item.review.category,
    (frequency.get(item.review.category) ?? 0) + 1);
  const counts = [...frequency.keys()].sort((a,b)=>
    (frequency.get(b)??0)-(frequency.get(a)??0) || a.localeCompare(b));
  return (
    <>
      <Head
        title="Mistake Notebook"
        description="Every missed question is an opportunity. Review explanations, then retry the topic."
      />
      <div className="academy-metrics">
        <div className="card">
          <span className="muted">Questions to review</span>
          <strong>{wrong.length}</strong>
        </div>
        <div className="card">
          <span className="muted">Weakest topic</span>
          <strong style={{ fontSize: 18 }}>{counts[0] || "Not yet"}</strong>
        </div>
        <div className="card">
          <span className="muted">Reviewed sessions</span>
          <strong>
            {data.practices.filter((p) => p.review?.length).length}
          </strong>
        </div>
      </div>
      <div className="card">
        <div className="academy-controls">
          <label className="academy-select-label">
            Topic
            <select value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="all">All mistakes</option>
              {counts.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <button
            className="btn primary"
            onClick={() =>
              onFocus(cat === "all" ? (counts[0] ?? "Craft & Structure") : cat)
            }
          >
            Practice weak topic <ArrowRight size={15} />
          </button>
        </div>
        {filtered.length === 0 ? (
          <Note>
            Your notebook fills after graded Practice Lab sessions or completed
            SAT-style exams. Finish a practice session to get your first review.
          </Note>
        ) : (
          <div className="academy-stack">
            {filtered.map(({ review: r, session }, index) => (
              <article
                className="academy-question"
                key={`${session.id}-${r.id}-${index}`}
              >
                <div className="academy-row">
                  <span className="tag">{r.category}</span>
                  <small className="muted">
                    {session.source==="sat-exam"?"Completed SAT exam":"Practice Lab"} · {fmtDate(session.date)}
                  </small>
                </div>
                <h3>{r.prompt}</h3>
                <div className="academy-answer wrong">
                  Your answer:{" "}
                  {r.answerType === "numeric"
                    ? (r.numericResponse || "Skipped")
                    : r.selected < 0 ? "Skipped" : r.options[r.selected]}
                </div>
                <div className="academy-answer good">
                  Correct: {r.answerType === "numeric" ? r.numericAnswer : r.options[r.correct]}
                </div>
                {onTag && <label className="field" style={{marginTop:12}}>
                  <span>Why do you think you missed this? (your own reflection)</span>
                  <select aria-label={"Mistake cause for "+r.category}
                    value={data.mistakeReasons?.[r.id] ?? "unknown"}
                    onChange={e=>onTag(r.id,e.target.value as MistakeReason)}>
                    <option value="unknown">Not sure yet</option>
                    <option value="concept">Didn't understand the concept</option>
                    <option value="evidence">Misread or missed the evidence</option>
                    <option value="calculation">Calculation or process error</option>
                    <option value="timing">Ran out of time / rushed</option>
                    <option value="careless">Missed a detail</option>
                  </select>
                </label>}
                <button
                  className="btn ghost small"
                  onClick={() => setShow(show === r.id ? null : r.id)}
                >
                  {show === r.id ? "Hide explanation" : "Explain this mistake"}
                </button>
                {show === r.id && (
                  <p className="academy-explanation">{r.explanation}</p>
                )}
                {onBookmark && (
                  <button
                    className="btn ghost small"
                    aria-pressed={
                      data.bookmarks?.some((b) => b.question.id === r.id) ??
                      false
                    }
                    onClick={() => onBookmark(r)}
                  >
                    {data.bookmarks?.some((b) => b.question.id === r.id)
                      ? "Saved question"
                      : "Save question"}
                  </button>
                )}
                {onLesson && CONCEPT_LESSONS.filter(
                  lesson=>lesson.category===r.category && lesson.section===r.section,
                ).slice(0,1).map(lesson=>(
                  <button type="button" className="btn secondary small"
                    key={lesson.id} onClick={()=>onLesson(lesson.id)}>
                    <BookOpenCheck size={15}/> Study lesson: {lesson.title}
                  </button>
                ))}
                {onAgent && (
                  <button
                    type="button"
                    className="btn secondary small"
                    onClick={() => onAgent(r.id)}
                    aria-label={"Investigate this completed mistake with AI for " + r.category}
                  >
                    <BrainCircuit size={15} /> Investigate with AI Agent
                  </button>
                )}
                <button
                  className="btn ghost small"
                  onClick={() => onTutor(r.id)}
                >
                  Discuss with tutor
                </button>
              </article>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
