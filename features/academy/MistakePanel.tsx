"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { fmtDate, Head, Note } from "@/features/academy/shared";
import {
  completedMistakes,
  filterCompletedMistakes,
  paginateCompletedMistakes,
  summarizeCompletedMistakes,
  type MistakeSectionFilter,
  type MistakeSourceFilter,
} from "@/lib/domain/completed-mistakes";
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
  const { t: ui } = useInterfaceLanguage();
  const wrong = completedMistakes(data);
  const summary = summarizeCompletedMistakes(wrong);
  const [category, setCategory] = useState("all");
  const [section, setSection] = useState<MistakeSectionFilter>("all");
  const [source, setSource] = useState<MistakeSourceFilter>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<string | null>(null);

  const frequency = new Map<string, number>();
  for (const item of wrong) {
    frequency.set(item.review.category, (frequency.get(item.review.category) ?? 0) + 1);
  }
  const topics = [...frequency.keys()].sort(
    (a, b) => (frequency.get(b) ?? 0) - (frequency.get(a) ?? 0) || a.localeCompare(b),
  );
  const selectedCategory = category === "all" || topics.includes(category) ? category : "all";
  const filtered = filterCompletedMistakes(wrong, {
    category: selectedCategory,
    section,
    source,
    query,
  });
  // Respect the active section/source filters when recommending a practice topic.
  const filteredFrequency = new Map<string, number>();
  for (const item of filtered) {
    filteredFrequency.set(
      item.review.category,
      (filteredFrequency.get(item.review.category) ?? 0) + 1,
    );
  }
  const suggestedTopic = [...filteredFrequency.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  const { entries: visible, page: currentPage, pageCount } = paginateCompletedMistakes(filtered, page);
  const clearFilters = () => {
    setCategory("all");
    setSection("all");
    setSource("all");
    setQuery("");
    setPage(1);
    setExpanded(null);
  };
  const hasFilters = selectedCategory !== "all" || section !== "all" || source !== "all" || query.trim() !== "";

  return (
    <>
      <Head
        title={ui("Mistake-to-Mastery")}
        description="Review missed SAT questions, understand why an answer was incorrect, and choose a focused way to revisit the skill."
      />
      <div className="academy-metrics">
        <div className="card">
          <span className="muted">{ui("Questions to review")}</span>
          <strong>{summary.totalQuestions}</strong>
        </div>
        <div className="card">
          <span className="muted">{ui("Most missed topic")}</span>
          <strong style={{ fontSize: 18 }}>{topics[0] || "Not yet"}</strong>
        </div>
        <div className="card">
          <span className="muted">{ui("Sessions with mistakes")}</span>
          <strong>{summary.sessions}</strong>
        </div>
      </div>
      <section className="card" aria-label={ui("Completed mistake review")}>
        <div className="notebook-filters">
          <label className="field">
            <span>{ui("Search question")}</span>
            <input
              type="search"
              placeholder={ui("Words from the question")}
              value={query}
              onChange={(event) => { setQuery(event.target.value); setPage(1); }}
            />
          </label>
          <label className="field">
            <span>{ui("SAT section")}</span>
            <select value={section} onChange={(event) => {
              setSection(event.target.value as MistakeSectionFilter);
              setPage(1);
            }}>
              <option value="all">{ui("Reading & Writing + Math")}</option>
              <option value="rw">{ui("Reading & Writing")}</option>
              <option value="math">{ui("Math")}</option>
            </select>
          </label>
          <label className="field">
            <span>{ui("Source")}</span>
            <select value={source} onChange={(event) => {
              setSource(event.target.value as MistakeSourceFilter);
              setPage(1);
            }}>
              <option value="all">{ui("All completed work")}</option>
              <option value="sat-exam">{ui("Completed SAT exams")}</option>
              <option value="practice">{ui("Practice sessions")}</option>
            </select>
          </label>
          <label className="field">
            <span>{ui("Topic")}</span>
            <select value={selectedCategory} onChange={(event) => {
              setCategory(event.target.value);
              setPage(1);
            }}>
              <option value="all">{ui("All topics")}</option>
              {topics.map((topic) => (
                <option value={topic} key={topic}>
                  {topic} ({frequency.get(topic)})
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="academy-controls notebook-toolbar">
          <p className="muted" role="status" aria-live="polite">
            {filtered.length === 0
              ? ui("No matching mistakes")
              : "Showing " + ((currentPage - 1) * 10 + 1) + "–" +
                Math.min(currentPage * 10, filtered.length) + " of " + filtered.length + " mistakes"}
            {" · " + summary.examMistakes + " SAT exam · " + summary.practiceMistakes + " practice"}
          </p>
          <div className="academy-actions">
            {hasFilters && (
              <button type="button" className="btn ghost small" onClick={clearFilters}>
                {ui("Clear filters")}
              </button>
            )}
            <button
              type="button"
              className="btn primary"
              disabled={!suggestedTopic}
              onClick={() => { if (suggestedTopic) onFocus(suggestedTopic); }}
            >
              {ui("Practice a missed topic")} <ArrowRight size={15} />
            </button>
          </div>
        </div>
        {wrong.length === 0 ? (
          <Note>
            {ui("Missed answers appear here after a graded Practice Lab session, numeric-entry exercise, or completed SAT-style exam. Complete a session to create your first review.")}
          </Note>
        ) : filtered.length === 0 ? (
          <Note>{ui("No mistakes match these filters. Change the filters or clear them to review your completed work.")}</Note>
        ) : (
          <>
            <div className="academy-stack">
              {visible.map(({ review: r, session }, index) => {
                const itemKey = session.source + ":" + session.id + ":" + r.id + ":" + ((currentPage - 1) * 10 + index);
                const explanationId = "notebook-explanation-" + currentPage + "-" + index;
                const saved = data.bookmarks?.some((bookmark) => bookmark.question.id === r.id) ?? false;
                return (
                  <article className="academy-question" key={itemKey}>
                    <div className="academy-row">
                      <span className="tag">{r.category}</span>
                      <small className="muted">
                        {session.source === "sat-exam" ? ui("Completed SAT exam") : r.answerType === "numeric" ? ui("Numeric-entry practice") : ui("Practice Lab")}
                        {" · "}{r.section === "math" ? ui("Math") : ui("Reading & Writing")}
                        {" · "}{fmtDate(session.date)}
                      </small>
                    </div>
                    {r.passage?.trim() && (
                      <div className="passage" aria-label={ui("Question passage")} style={{ whiteSpace: "pre-wrap" }}>
                        {r.passage}
                      </div>
                    )}
                    <h3>{r.prompt}</h3>
                    <div className="academy-answer wrong">
                      {ui("Your answer:")}{" "}
                      {r.answerType === "numeric"
                        ? r.numericResponse || "Skipped"
                        : r.selected < 0 ? ui("Skipped") : r.options[r.selected]}
                    </div>
                    <div className="academy-answer good">
                      {ui("Correct:")} {r.answerType === "numeric" ? r.numericAnswer : r.options[r.correct]}
                    </div>
                    {onTag && (
                      <label className="field" style={{ marginTop: 12 }}>
                        <span>{ui("Why do you think you missed this? (your own reflection)")}</span>
                        <select
                          aria-label={"Mistake cause for " + r.category}
                          value={data.mistakeReasons?.[r.id] ?? "unknown"}
                          onChange={(event) => onTag(r.id, event.target.value as MistakeReason)}
                        >
                          <option value="unknown">{ui("Not sure yet")}</option>
                          <option value="concept">{ui("Didn't understand the concept")}</option>
                          <option value="evidence">{ui("Misread or missed the evidence")}</option>
                          <option value="calculation">{ui("Calculation or process error")}</option>
                          <option value="timing">{ui("Ran out of time / rushed")}</option>
                          <option value="careless">{ui("Missed a detail")}</option>
                        </select>
                      </label>
                    )}
                    <div className="notebook-item-actions">
                      <button
                        type="button"
                        className="btn ghost small"
                        aria-expanded={expanded === itemKey}
                        aria-controls={explanationId}
                        onClick={() => setExpanded(expanded === itemKey ? null : itemKey)}
                      >
                        {expanded === itemKey ? ui("Hide explanation") : ui("Explain this mistake")}
                      </button>
                      {onBookmark && (
                        <button
                          type="button"
                          className="btn ghost small"
                          aria-pressed={saved}
                          onClick={() => onBookmark(r)}
                        >
                          {saved ? ui("Saved question") : ui("Save question")}
                        </button>
                      )}
                      {onLesson && CONCEPT_LESSONS.filter(
                        (lesson) => lesson.category === r.category && lesson.section === r.section,
                      ).slice(0, 1).map((lesson) => (
                        <button type="button" className="btn secondary small" key={lesson.id}
                          onClick={() => onLesson(lesson.id)}>
                          <BookOpenCheck size={15} /> {ui("Study lesson:")} {lesson.title}
                        </button>
                      ))}
                      {onAgent && (
                        <button
                          type="button"
                          className="btn secondary small"
                          onClick={() => onAgent(r.id)}
                          aria-label={"Investigate this completed mistake with AI for " + r.category}
                        >
                          <BrainCircuit size={15} /> {ui("Investigate with AI Agent")}
                        </button>
                      )}
                      <button type="button" className="btn ghost small" onClick={() => onTutor(r.id)}>
                        {ui("Ask the SAT Study Tutor")}
                      </button>
                    </div>
                    {expanded === itemKey && (
                      <p id={explanationId} className="academy-explanation">{r.explanation}</p>
                    )}
                  </article>
                );
              })}
            </div>
            {pageCount > 1 && (
              <nav className="notebook-pagination" aria-label={ui("Mistake notebook pages")}>
                <button type="button" className="btn ghost small"
                  disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>
                  {ui("Previous")}
                </button>
                <span className="muted">{ui("Page")} {currentPage} {ui("of")} {pageCount}</span>
                <button type="button" className="btn ghost small"
                  disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>
                  {ui("Next")}
                </button>
              </nav>
            )}
          </>
        )}
      </section>
    </>
  );
}
