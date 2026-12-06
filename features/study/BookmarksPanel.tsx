"use client";

import { useState } from "react";
import { BookmarkCheck, BookOpen, MessageCircle, Trash2 } from "lucide-react";
import { Empty, SectionHeading } from "@/components/ui/StudioUI";
import type { Bookmark } from "@/lib/domain/types";
import type { StudyPanelProps } from "./useStudyCalendar";

type BookmarksProps = StudyPanelProps & { onTutor?: (id: string) => void };

function SavedQuestion({
  bookmark,
  onRemove,
  onMove,
  onFocus,
  onTutor,
}: {
  bookmark: Bookmark;
  onRemove: () => void;
  onMove: (list: string) => void;
  onFocus: () => void;
  onTutor?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [list, setList] = useState(bookmark.list);
  const question = bookmark.question;
  return (
    <article className="card study-bookmark-card">
      <div className="study-bookmark-heading">
        <div className="study-bookmark-tags">
          <span className="tag">
            {question.section === "rw" ? "READING & WRITING" : "MATH"}
          </span>
          <span className="pill">{question.category}</span>
        </div>
        <button
          className="text-btn danger"
          aria-label={`Remove bookmark: ${question.prompt}`}
          onClick={onRemove}
        >
          <Trash2 size={17} />
        </button>
      </div>
      {question.passage && <div className="passage">{question.passage}</div>}
      <h3>{question.prompt}</h3>
      <p className="muted study-saved-date">
        Saved{" "}
        {new Date(bookmark.savedAt).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric",
        })}{" "}
        ·{" "}
        {question.isCorrect
          ? "Answered correctly"
          : (question.answerType === "numeric" ? !question.numericResponse : question.selected === -1)
            ? "Previously skipped"
            : "Needs another look"}
      </p>
      <button
        className="btn secondary small"
        aria-expanded={expanded}
        onClick={() => setExpanded((previous) => !previous)}
      >
        {expanded
          ? "Hide answer and explanation"
          : "Show answer and explanation"}
      </button>
      {expanded && (
        <div className="study-bookmark-review">
          {question.answerType === "numeric" ? (
            <div className="answer-feedback">
              <strong>Your response: {question.numericResponse || "Unanswered"}</strong>
              <p>Correct response: {question.numericAnswer}</p>
            </div>
          ) : question.options.map((option, index) => (
            <div
              key={index}
              className={`option review-option ${index === question.correct ? "correct" : index === question.selected ? "incorrect" : ""}`}
            >
              <span className="option-letter">
                {String.fromCharCode(65 + index)}
              </span>
              <span>{option}</span>
              {index === question.correct && (
                <BookmarkCheck aria-label="Correct answer" size={18} />
              )}
            </div>
          ))}
          <div className="answer-feedback">
            {question.answerType !== "numeric" && (
              <strong>Correct answer: {String.fromCharCode(65 + question.correct)}</strong>
            )}
            <p>{question.explanation}</p>
          </div>
        </div>
      )}
      <div className="study-bookmark-footer">
        <form
          className="study-inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            onMove(list);
          }}
        >
          <label className="field">
            <span>Review list</span>
            <input
              maxLength={60}
              value={list}
              onChange={(event) => setList(event.target.value)}
              aria-label={`Review list for ${question.id}`}
            />
          </label>
          <button className="btn ghost small" type="submit">
            Move to list
          </button>
        </form>
        <div className="study-task-actions">
          <button className="btn ghost small" onClick={onFocus}>
            <BookOpen size={15} /> Practice topic
          </button>
          {onTutor && (
            <button className="btn ghost small" onClick={onTutor}>
              <MessageCircle size={15} /> Ask tutor
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function BookmarksPanel({
  data,
  onChange,
  onToast,
  onFocus,
  onTutor,
}: BookmarksProps) {
  const [list, setList] = useState("all");
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const bookmarks = data.bookmarks ?? [];
  const lists = [...new Set(bookmarks.map((bookmark) => bookmark.list))].sort();
  const categories = [
    ...new Set(bookmarks.map((bookmark) => bookmark.question.category)),
  ].sort();
  const search = query.trim().toLocaleLowerCase();
  const filtered = bookmarks.filter(
    (bookmark) =>
      (list === "all" || bookmark.list === list) &&
      (category === "all" || bookmark.question.category === category) &&
      (!search ||
        [
          bookmark.question.prompt,
          bookmark.question.passage,
          bookmark.question.category,
          bookmark.list,
        ].some((value) => value.toLocaleLowerCase().includes(search))),
  );

  function remove(id: string) {
    onChange((previous) => ({
      ...previous,
      bookmarks: (previous.bookmarks ?? []).filter(
        (bookmark) => bookmark.id !== id,
      ),
    }));
    onToast("Question removed from saved reviews. Cloud sync pending.");
  }

  function move(id: string, nextList: string) {
    const clean = nextList.trim();
    if (!clean || clean.length > 60)
      return onToast("Name your review list using 1–60 characters.", true);
    onChange((previous) => ({
      ...previous,
      bookmarks: (previous.bookmarks ?? []).map((bookmark) =>
        bookmark.id === id ? { ...bookmark, list: clean } : bookmark,
      ),
    }));
    if (list !== "all") setList(clean);
    onToast(`Question moved to ${clean}. Cloud sync pending.`);
  }

  return (
    <>
      <SectionHeading
        title="Saved questions & review lists"
        description="Keep useful questions from completed sessions and organize them for a focused review."
        action={<span className="tag lime">{bookmarks.length} SAVED</span>}
      />
      <section className="card study-bookmark-controls">
        <label className="field">
          <span>Review list</span>
          <select
            aria-label="Filter review list"
            value={list}
            onChange={(event) => setList(event.target.value)}
          >
            <option value="all">All lists</option>
            {[...new Set([...lists, ...(list === "all" ? [] : [list])])].map(
              (value) => (
                <option key={value}>{value}</option>
              ),
            )}
          </select>
        </label>
        <label className="field">
          <span>Topic</span>
          <select
            aria-label="Filter saved question topic"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="all">All topics</option>
            {categories.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label className="field study-bookmark-search">
          <span>Search saved questions</span>
          <input
            type="search"
            value={query}
            placeholder="Search questions, topics, or lists"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </section>
      {filtered.length > 0 ? (
        <div className="study-bookmark-list">
          {filtered.map((bookmark) => (
            <SavedQuestion
              key={bookmark.id}
              bookmark={bookmark}
              onRemove={() => remove(bookmark.id)}
              onMove={(nextList) => move(bookmark.id, nextList)}
              onFocus={() => onFocus(bookmark.question.category)}
              onTutor={
                onTutor ? () => onTutor(bookmark.question.id) : undefined
              }
            />
          ))}
        </div>
      ) : (
        <section className="card">
          <Empty
            title={
              bookmarks.length
                ? "No saved questions match"
                : "Build your personal review collection"
            }
            detail={
              bookmarks.length
                ? "Try another topic, review list, or search term."
                : "After finishing practice, use Save question in your answer review or Mistake Notebook. You can save teacher-written questions too."
            }
          />
        </section>
      )}
    </>
  );
}
