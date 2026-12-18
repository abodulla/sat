"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight, BookmarkCheck, BookOpen, CheckCircle2, ChevronLeft, ChevronRight,
  CircleHelp, Eye, FolderOpen, Layers, MessageCircle, RotateCcw, Search, Trash2,
} from "lucide-react";
import type { Bookmark } from "@/lib/domain/types";
import { MAX_BOOKMARK_BYTES, MAX_BOOKMARKS } from "@/lib/domain/study";
import {
  filterSavedQuestions, gradeSavedRetry, savedOutcome,
  type SavedOutcome, type SavedSort,
} from "@/lib/domain/saved-questions";
import type { StudyPanelProps } from "./useStudyCalendar";
import styles from "./BookmarksPanel.module.css";

type BookmarksProps = StudyPanelProps & {
  onTutor?: (id: string) => void;
  onOpenPractice?: () => void;
  onOpenBank?: () => void;
  cloudConflict?: string | null;
};
type Attempt = { response: number | string | null; result: "correct" | "incorrect" | "revealed" };
const outcomeLabels: Record<SavedOutcome, string> = {
  correct: "Previously correct", incorrect: "Previously incorrect", skipped: "Previously skipped",
};
const sectionLabel = (section: string) => section === "rw" ? "Reading & Writing" : "Math";
const letter = (index: number) => String.fromCharCode(65 + index);
const savedDate = (date: string) => new Date(date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const selectValue = (value: string | null) => value === null ? "" : "value:" + value;
const selectFilter = (value: string) => value.startsWith("value:") ? value.slice(6) : null;

function QuestionReader({
  bookmark, lists, attempt, locked, onAttempt, onRetry, onRemove, onMove, onFocus, onTutor,
}: {
  bookmark: Bookmark;
  lists: string[];
  attempt?: Attempt;
  locked: boolean;
  onAttempt: (attempt: Attempt) => void;
  onRetry: () => void;
  onRemove: () => void;
  onMove: (list: string) => boolean;
  onFocus: () => void;
  onTutor?: () => void;
}) {
  const { t: ui } = useInterfaceLanguage();
  const question = bookmark.question;
  const numeric = question.answerType === "numeric";
  const [selection, setSelection] = useState<number | null>(null);
  const [response, setResponse] = useState("");
  const [listName, setListName] = useState(bookmark.list);
  const [error, setError] = useState("");
  const selected = attempt ? attempt.response : numeric ? response : selection;
  const checked = Boolean(attempt);
  const correctAnswer = numeric ? question.numericAnswer : letter(question.correct) + ". " + question.options[question.correct];
  const originalAnswer = numeric ? question.numericResponse?.trim() || "Unanswered" : question.selected < 0 ? "Unanswered" : letter(question.selected) + ". " + question.options[question.selected];

  useEffect(() => setListName(bookmark.list), [bookmark.list]);

  function checkAnswer() {
    if (checked) return;
    const result = gradeSavedRetry(question, numeric ? response : selection);
    if (result === null) {
      setError(numeric ? "Enter a valid number, decimal, or fraction." : "Choose an answer first.");
      return;
    }
    setError("");
    onAttempt({ response: numeric ? response : selection, result: result ? "correct" : "incorrect" });
  }

  function resetAnswer() {
    setSelection(null);
    setResponse("");
    setError("");
    onRetry();
  }

  return <div className={styles.questionBody}>
    <div className={styles.questionTop}>
      <div>
        <div className={styles.chips}>
          <span className={styles.chip} data-tone={question.section}>{sectionLabel(question.section)}</span>
          <span className={styles.chip}>{question.category}</span>
          <span className={styles.chip}>{numeric ? ui("Numeric response") : ui("Multiple choice")}</span>
        </div>
        <p className={styles.muted}>{ui("Saved")} {savedDate(bookmark.savedAt)} · {bookmark.list}</p>
      </div>
      <span className={styles.chip} data-tone={savedOutcome(question)}>{outcomeLabels[savedOutcome(question)]}</span>
    </div>
    {question.passage && <div className={styles.passage} aria-label={ui("Reading passage")}>{question.passage}</div>}
    <h3 className={styles.prompt}>{question.prompt}</h3>

    {numeric ? <label className={`field ${styles.numeric}`}>
      <span>{ui("Your answer")}</span>
      <input type="text" maxLength={40} placeholder={ui("Enter a number or fraction")} disabled={checked}
        value={checked ? typeof selected === "string" ? selected : "" : response}
        onChange={event => { setResponse(event.target.value); setError(""); }} />
      <small className={styles.muted}>{ui("Use an exact value, decimal, or fraction.")}</small>
    </label> : <div className={styles.optionList} role="group" aria-label={ui("Answer choices")}>
      {question.options.map((option, index) => {
        const correct = checked && index === question.correct;
        const incorrect = checked && attempt?.result === "incorrect" && attempt.response === index;
        return <button type="button" key={index} disabled={checked}
          className={styles.option} data-selected={!checked && selection === index}
          data-result={correct ? "correct" : incorrect ? "incorrect" : undefined}
          aria-pressed={selected === index} onClick={() => { setSelection(index); setError(""); }}>
          <span className={styles.letter}>{letter(index)}</span>
          <span className={styles.optionText}>{option}
            {correct && <span className={styles.optionMeta} data-tone="correct"><CheckCircle2 size={14} aria-hidden="true" /> {ui("Correct answer")}</span>}
            {incorrect && <span className={styles.optionMeta} data-tone="incorrect">{ui("Your retry answer")}</span>}
          </span>
        </button>;
      })}
    </div>}
    {error && <p role="alert" className="notice">{error}</p>}
    {!attempt ? <div className={styles.actions}>
      <button type="button" className="btn secondary" onClick={() => { setError(""); onAttempt({ response: null, result: "revealed" }); }}><Eye size={16} aria-hidden="true" /> {ui("Show answer and explanation")}</button>
      <button type="button" className="btn primary" disabled={numeric ? !response.trim() : selection === null} onClick={checkAnswer}>{ui("Check answer")} <ArrowRight size={16} aria-hidden="true" /></button>
    </div> : <>
      <section className={styles.result} data-tone={attempt.result} aria-live="polite">
        <h4>{attempt.result === "correct" ? <CheckCircle2 size={19} aria-hidden="true" /> : <CircleHelp size={19} aria-hidden="true" />}
          {attempt.result === "correct" ? ui("Correct!") : attempt.result === "incorrect" ? ui("Not quite — review the explanation") : ui("Answer revealed")}
        </h4>
        <p className={styles.answerText}><strong>{ui("Correct answer:")}</strong> {correctAnswer}</p>
        <p className={styles.answerText}>{question.explanation}</p>
        <details className={styles.original}>
          <summary>{ui("View original answer from your completed session")}</summary>
          <p>{ui("Your original response:")} {originalAnswer}</p>
          <p>{outcomeLabels[savedOutcome(question)]}</p>
        </details>
      </section>
      <div className={styles.actions}>
        <button type="button" className="btn secondary small" onClick={resetAnswer}><RotateCcw size={15} aria-hidden="true" /> {ui("Try again")}</button>
        <button type="button" className="btn ghost small" onClick={onFocus}><BookOpen size={15} aria-hidden="true" /> {ui("Practice topic")}</button>
        {onTutor && <button type="button" className="btn ghost small" onClick={onTutor}><MessageCircle size={15} aria-hidden="true" /> {ui("Ask tutor")}</button>}
      </div>
    </>}

    <div className={styles.manage}>
      <div className={styles.toolbar}>
        <p className={styles.muted}>{ui("Collection:")} <strong>{bookmark.list}</strong></p>
        <button type="button" className="text-btn danger" disabled={locked} onClick={onRemove} aria-label={ui("Remove this saved question")}><Trash2 size={16} aria-hidden="true" /> {ui("Remove")}</button>
      </div>
      <details className={styles.original}>
        <summary>{ui("Move to a review list")}</summary>
        <form className={styles.moveForm} onSubmit={event => { event.preventDefault(); if (onMove(listName)) setListName(listName.trim()); }}>
          <label className="field"><span>{ui("Existing or new list name")}</span>
            <input list="saved-question-list-names" maxLength={60} required disabled={locked} value={listName} onChange={event => setListName(event.target.value)} />
          </label>
          <datalist id="saved-question-list-names">{lists.map(name => <option key={name} value={name} />)}</datalist>
          <button type="submit" className="btn secondary small" disabled={locked || !listName.trim() || listName.trim() === bookmark.list}>{ui("Move to list")}</button>
        </form>
      </details>
    </div>
  </div>;
}

export function BookmarksPanel({
  data, onChange, onToast, onFocus, onTutor, onOpenPractice, onOpenBank, cloudConflict,
}: BookmarksProps) {
  const { t: ui } = useInterfaceLanguage();
  const [list, setList] = useState<string | null>(null);
  const [section, setSection] = useState<"rw" | "math" | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<SavedOutcome | null>(null);
  const [sort, setSort] = useState<SavedSort>("recent");
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<Map<string, Attempt>>(() => new Map());
  const [reviewVersion, setReviewVersion] = useState(0);
  const readerRef = useRef<HTMLElement>(null);
  const bookmarks = useMemo(() => data.bookmarks ?? [], [data.bookmarks]);
  const lists = useMemo(() => [...new Set(bookmarks.map(bookmark => bookmark.list))].sort((a, b) => a.localeCompare(b)), [bookmarks]);
  const categories = useMemo(() => [...new Set(bookmarks.filter(bookmark => section === null || bookmark.question.section === section).map(bookmark => bookmark.question.category))].sort((a, b) => a.localeCompare(b)), [bookmarks, section]);
  const filtered = useMemo(() => filterSavedQuestions(bookmarks, { list, section, category, outcome, query, sort }), [bookmarks, list, section, category, outcome, query, sort]);
  const active = filtered.find(bookmark => bookmark.id === activeId) ?? filtered[0];
  const activeIndex = active ? filtered.findIndex(bookmark => bookmark.id === active.id) : -1;
  const incorrectCount = bookmarks.filter(bookmark => savedOutcome(bookmark.question) === "incorrect").length;
  const skippedCount = bookmarks.filter(bookmark => savedOutcome(bookmark.question) === "skipped").length;
  const readingCount = bookmarks.filter(bookmark => bookmark.question.section === "rw").length;
  const filteredAttempts = filtered.flatMap(bookmark => attempts.has(bookmark.id) ? [attempts.get(bookmark.id)!] : []);
  const answered = filteredAttempts.filter(attempt => attempt.result !== "revealed").length;
  const correct = filteredAttempts.filter(attempt => attempt.result === "correct").length;
  const revealed = filteredAttempts.filter(attempt => attempt.result === "revealed").length;
  const locked = Boolean(cloudConflict);
  const hasFilters = list !== null || section !== null || category !== null || outcome !== null || Boolean(query.trim());

  function choose(id: string, focus = false) {
    setActiveId(id);
    if (focus) requestAnimationFrame(() => {
      readerRef.current?.scrollIntoView({ block: "nearest", behavior: "auto" });
      readerRef.current?.focus({ preventScroll: true });
    });
  }

  function resetFilters() {
    setList(null); setSection(null); setCategory(null); setOutcome(null); setQuery(""); setSort("recent");
  }

  function remove(id: string) {
    if (locked || !window.confirm("Remove this question from your saved collection? Your original completed session will remain unchanged.")) return;
    onChange(previous => ({ ...previous, bookmarks: (previous.bookmarks ?? []).filter(bookmark => bookmark.id !== id) }));
    setAttempts(previous => { const next = new Map(previous); next.delete(id); return next; });
    if (activeId === id) setActiveId(null);
    onToast("Question removed from saved reviews. Account save pending.");
  }

  function move(id: string, nextList: string) {
    if (locked) return false;
    const clean = nextList.trim();
    if (!clean || clean.length > 60) { onToast("Name your review list using 1–60 characters.", true); return false; }
    const moveItems = (items: readonly Bookmark[]) => items.map(bookmark => bookmark.id === id ? { ...bookmark, list: clean } : bookmark);
    const fits = (items: Bookmark[]) => new TextEncoder().encode(JSON.stringify(items)).byteLength <= MAX_BOOKMARK_BYTES;
    if (!fits(moveItems(bookmarks))) { onToast("Your saved-question storage is full. Use a shorter list name or remove a saved question.", true); return false; }
    onChange(previous => {
      const next = moveItems(previous.bookmarks ?? []);
      return fits(next) ? { ...previous, bookmarks: next } : previous;
    });
    if (list !== null) setList(clean);
    setActiveId(id);
    onToast("Review list change requested. Check your workspace save status.");
    return true;
  }

  return <div className={`student-analytics ${styles.root}`}>
    <header className="analytics-header">
      <div><h2>{ui("Saved questions")}</h2><p>{ui("Keep useful questions organized and retry them whenever you need a refresher.")}</p></div>
      <div className={styles.headerActions}>
        {onOpenBank && <button type="button" className="btn secondary" onClick={onOpenBank}><Layers size={16} aria-hidden="true" /> {ui("Question bank")}</button>}
        {onOpenPractice && <button type="button" className="btn primary" onClick={onOpenPractice}><BookOpen size={16} aria-hidden="true" /> {ui("Start practice")}</button>}
      </div>
    </header>
    <section className="analytics-metrics" aria-label={ui("Saved question summary")}>
      {[
        { label: "Saved questions", value: bookmarks.length, detail: bookmarks.length + " / " + MAX_BOOKMARKS + " question limit", Icon: BookmarkCheck, tone: "violet" },
        { label: "Reading & Writing", value: readingCount, detail: "Saved reading and writing questions", Icon: BookOpen, tone: "teal" },
        { label: "Math", value: bookmarks.length - readingCount, detail: "Saved math questions", Icon: Layers, tone: "teal" },
        { label: "Needs another look", value: incorrectCount + skippedCount, detail: incorrectCount + " incorrect · " + skippedCount + " skipped", Icon: RotateCcw, tone: "amber" },
      ].map(({ label, value, detail, Icon, tone }) => <article key={label} className="card analytics-metric" data-tone={tone}>
        <span className="analytics-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></span>
        <div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
      </article>)}
    </section>
    {cloudConflict && <p className="notice" role="alert">{ui("Resolve the workspace sync conflict before removing or moving saved questions. You can still review them.")}</p>}

    {bookmarks.length === 0 ? <section className="card analytics-card">
      <div className={styles.empty}><BookmarkCheck size={36} aria-hidden="true" /><h3>{ui("Build your personal review collection")}</h3>
        <p className={styles.muted}>{ui("After checking answers in a practice session, use Save question. Your saved questions and their explanations will appear here.")}</p>
        {onOpenPractice && <button type="button" className="btn primary" onClick={onOpenPractice}>{ui("Start a practice set")} <ArrowRight size={16} aria-hidden="true" /></button>}
        {onOpenBank && <button type="button" className="btn secondary" onClick={onOpenBank}>{ui("Explore question bank")}</button>}
      </div>
    </section> : <>
      <section className="card analytics-card" aria-label={ui("Saved question filters")}>
        <div className={styles.collectionHead}><h3><FolderOpen size={17} aria-hidden="true" /> {ui("Review lists")}</h3><span className={styles.muted}>{lists.length} {lists.length === 1 ? ui("list") : ui("lists")}</span></div>
        <div className={styles.listNav} role="group" aria-label={ui("Filter by review list")}>
          <button type="button" className={styles.listButton} aria-pressed={list === null} onClick={() => setList(null)}>{ui("All saved")} <span className={styles.listCount}>{bookmarks.length}</span></button>
          {[...new Set([...lists, ...(list === null ? [] : [list])])].map(name => <button key={name} type="button" className={styles.listButton} aria-pressed={list === name} onClick={() => setList(name)}>
            {name}<span className={styles.listCount}>{bookmarks.filter(bookmark => bookmark.list === name).length}</span>
          </button>)}
        </div>
        <div className={styles.toolbar}>
          <label className={styles.search}><Search size={17} aria-hidden="true" />
            <input type="search" aria-label={ui("Search saved questions")} placeholder={ui("Search questions, topics or lists")} value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <div className="analytics-segment" role="group" aria-label={ui("Filter by SAT section")}>
            {([null, "rw", "math"] as const).map(value => <button key={value ?? "all"} type="button" aria-pressed={section === value}
              onClick={() => { setSection(value); setCategory(null); }}>{value === null ? ui("All sections") : sectionLabel(value)}</button>)}
          </div>
        </div>
        <div className={styles.filters}>
          <label className="field"><span>{ui("Topic")}</span><select aria-label={ui("Filter saved question topic")} value={selectValue(category)} onChange={event => setCategory(selectFilter(event.target.value))}>
            <option value="">{ui("All topics")}</option>{[...new Set([...categories, ...(category === null ? [] : [category])])].map(name => <option key={name} value={selectValue(name)}>{name}</option>)}
          </select></label>
          <label className="field"><span>{ui("Original result")}</span><select value={outcome ?? ""} onChange={event => setOutcome(event.target.value ? event.target.value as SavedOutcome : null)}>
            <option value="">{ui("All results")}</option><option value="incorrect">{ui("Incorrect")}</option><option value="skipped">{ui("Skipped")}</option><option value="correct">{ui("Correct")}</option>
          </select></label>
          <label className="field"><span>{ui("Sort by")}</span><select value={sort} onChange={event => setSort(event.target.value as SavedSort)}>
            <option value="recent">{ui("Recently saved")}</option><option value="oldest">{ui("Oldest saved")}</option><option value="mistakes">{ui("Mistakes first")}</option>
          </select></label>
          <button type="button" className="btn ghost small" disabled={!hasFilters && sort === "recent"} onClick={resetFilters}>{ui("Clear filters")}</button>
        </div>
      </section>
      {!active ? <section className="card analytics-card"><div className={styles.empty}><Search size={30} aria-hidden="true" /><h3>{ui("No saved questions match")}</h3><p className={styles.muted}>{ui("Try another list, section, topic, or search term.")}</p><button type="button" className="btn secondary" onClick={resetFilters}>{ui("Clear filters")}</button></div></section> : <div className={styles.layout}>
        <aside className={`card analytics-card ${styles.collection}`} aria-label={ui("Saved question collection")}>
          <div className={styles.collectionHead}><h3>{ui("Question collection")}</h3><span className={styles.muted}>{filtered.length} {ui("of")} {bookmarks.length}</span></div>
          <div className={styles.questionList} role="group" aria-label={ui("Select a saved question")}>
            {filtered.map((bookmark, index) => {
              const question = bookmark.question;
              const retry = attempts.get(bookmark.id);
              return <button key={bookmark.id} type="button" className={styles.questionRow} aria-pressed={bookmark.id === active.id}
                aria-label={"Question " + (index + 1) + ": " + question.prompt} onClick={() => choose(bookmark.id, true)}>
                <span className={styles.rowMeta}><span>#{index + 1} · {sectionLabel(question.section)}</span>{retry && <span>{retry.result === "revealed" ? ui("Revealed") : retry.result === "correct" ? ui("Retry correct") : ui("Retry incorrect")}</span>}</span>
                <span className={styles.rowTitle}>{question.prompt}</span>
                <span className={styles.chips}><span className={styles.chip}>{question.category}</span><span className={styles.chip} data-tone={savedOutcome(question)}>{outcomeLabels[savedOutcome(question)]}</span></span>
              </button>;
            })}
          </div>
          <div className={styles.sessionHead}><h3>{ui("Review progress")}</h3><button type="button" className="btn ghost small" disabled={!attempts.size} onClick={() => { setAttempts(new Map()); setReviewVersion(previous => previous + 1); }}>{ui("Reset")}</button></div>
          <div className={styles.sessionGrid}>
            <div><strong>{answered}</strong><small>{ui("Checked")}</small></div>
            <div><strong>{correct}</strong><small>{ui("Correct")}</small></div>
            <div><strong>{revealed}</strong><small>{ui("Revealed")}</small></div>
          </div>
          <div className={styles.progress} role="progressbar" aria-label={ui("Filtered collection reviewed")} aria-valuemin={0} aria-valuemax={filtered.length} aria-valuenow={filteredAttempts.length}>
            <span key={filteredAttempts.length + ":" + filtered.length} style={{ width: 100 * filteredAttempts.length / filtered.length + "%" }} />
          </div>
          <p className={styles.muted}>{filteredAttempts.length} {ui("of")} {filtered.length} {ui("reviewed in this filtered collection. Retry results are temporary for this visit and do not change your original answers, scores or practice analytics.")}</p>
        </aside>
        <section ref={readerRef} tabIndex={-1} className={`card analytics-card ${styles.reader}`} aria-label={ui("Saved question review")}>
          <div className={styles.nav}>
            <button type="button" className="btn secondary small" aria-label={ui("Previous saved question")} disabled={activeIndex === 0} onClick={() => choose(filtered[activeIndex - 1].id, true)}><ChevronLeft size={17} aria-hidden="true" /> {ui("Previous")}</button>
            <strong style={{ fontSize: 13 }}>{ui("Question")} {activeIndex + 1} {ui("of")} {filtered.length}</strong>
            <button type="button" className="btn secondary small" aria-label={ui("Next saved question")} disabled={activeIndex >= filtered.length - 1} onClick={() => choose(filtered[activeIndex + 1].id, true)}>{ui("Next")} <ChevronRight size={17} aria-hidden="true" /></button>
          </div>
          <QuestionReader key={active.id + ":" + reviewVersion} bookmark={active} lists={lists} locked={locked} attempt={attempts.get(active.id)}
            onAttempt={attempt => setAttempts(previous => { if (previous.has(active.id)) return previous; return new Map(previous).set(active.id, attempt); })}
            onRetry={() => setAttempts(previous => { const next = new Map(previous); next.delete(active.id); return next; })}
            onRemove={() => remove(active.id)} onMove={name => move(active.id, name)}
            onFocus={() => onFocus(active.question.category)} onTutor={onTutor ? () => onTutor(active.question.id) : undefined} />
        </section>
      </div>}
    </>}
  </div>;
}
