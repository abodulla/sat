"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpenCheck, CheckCircle2, ChevronRight, RotateCcw, Search, Target } from "lucide-react";
import { SectionHeading } from "@/components/ui/StudioUI";
import {
  CONCEPT_LESSONS,
  conceptLessonSkill,
  gradeConceptLesson,
  updateConceptProgress,
  type ConceptLesson,
  type ConceptProgress,
} from "@/lib/domain/concepts";
import type { PracticeSetup } from "@/features/studio/model";
import type { Data } from "@/lib/domain/types";

type Props = {
  data: Data;
  onChange: (update: (previous: Data) => Data) => void;
  onToast: (message: string, error?: boolean) => void;
  onFocus: (category: string, count: number, freshOnly: boolean,
    filters: Pick<PracticeSetup, "section" | "difficulty" | "skill">,
  ) => void;
  initialFocus?: {lessonId:string;version:number}|null;
};

function LessonCheck({
  lesson,
  progress,
  onResult,
}: {
  lesson: ConceptLesson;
  progress?: ConceptProgress;
  onResult: (score: number) => void;
}) {
  const [answers, setAnswers] = useState<readonly [number, number]>([-1, -1]);
  const [graded, setGraded] = useState<ReturnType<typeof gradeConceptLesson> | null>(null);

  const allAnswered = answers.every((answer) => answer >= 0);
  const submit = () => {
    if (!allAnswered || graded) return;
    const result = gradeConceptLesson(lesson, answers);
    setGraded(result);
    onResult(result.score);
  };

  return (
    <section className="concept-checks" aria-label="Learning checks">
      <div className="concept-checks-head">
        <h3>Check your understanding</h3>
        <span className="tag">2 PRACTICE QUESTIONS</span>
      </div>
      <p className="muted">
        Answer both questions to check this rule. Get both correct to mark this lesson as completed.
        You can retry without losing earlier progress.
      </p>
      {lesson.checks.map((check, index) => (
        <fieldset key={index} className="concept-question">
          <legend><strong>{index + 1}. {check.prompt}</strong></legend>
          <div className="concept-options">
            {check.options.map((option, choice) => (
              <button
                key={choice}
                type="button"
                className={`concept-option ${answers[index] === choice ? "selected" : ""} ${graded && check.correct === choice ? "correct" : ""} ${graded && answers[index] === choice && !graded.correct[index] ? "incorrect" : ""}`}
                aria-pressed={answers[index] === choice}
                disabled={Boolean(graded)}
                onClick={() => setAnswers((current) =>
                  index === 0 ? [choice, current[1]] : [current[0], choice],
                )}
              >
                <span className="concept-letter">{String.fromCharCode(65 + choice)}</span>
                {option}
              </button>
            ))}
          </div>
          {graded && (
            <div className={`concept-feedback ${graded.correct[index] ? "success" : "needs-review"}`} role="status">
              <strong>{graded.correct[index] ? "Correct" : "Review this rule"}</strong>
              <p>{check.explanation}</p>
            </div>
          )}
        </fieldset>
      ))}
      <div className="concept-check-actions">
        {!graded ? (
          <button type="button" className="btn primary" disabled={!allAnswered} onClick={submit}>
            Check answers
          </button>
        ) : (
          <>
            <div className="concept-score" role="status">
              <CheckCircle2 size={18} />
              <strong>{graded.score} / 2 correct</strong>
              <span className="muted">{graded.score === 2 ? "Lesson completed" : "Review the explanations and try again"}</span>
            </div>
            <button type="button" className="btn secondary" onClick={() => {setAnswers([-1, -1]); setGraded(null);}}>
              <RotateCcw size={16} /> Try again
            </button>
          </>
        )}
      </div>
      {progress && !graded && (
        <p className="muted concept-history">
          Previous attempts: {progress.attempts} · Best score: {progress.bestScore}/2
          {progress.completedAt ? " · Completed" : ""}
        </p>
      )}
    </section>
  );
}

export function ConceptLibraryPanel({ data, onChange, onToast, onFocus, initialFocus }: Props) {
  const [section, setSection] = useState<"all" | "rw" | "math">("all");
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const lessonHeading = useRef<HTMLHeadingElement>(null);
  const libraryHeading = useRef<HTMLDivElement>(null);
  const active = CONCEPT_LESSONS.find((lesson) => lesson.id === selectedId);
  useEffect(() => {
    if (selectedId) lessonHeading.current?.focus();
  }, [selectedId]);
  useEffect(()=>{
    if(!initialFocus)return;
    const lesson=CONCEPT_LESSONS.find(item=>item.id===initialFocus.lessonId);
    if(!lesson)return;
    setSection(lesson.section);
    setCategory("all");
    setQuery("");
    setSelectedId(lesson.id);
  },[initialFocus?.lessonId,initialFocus?.version]);
  const progress = data.conceptProgress ?? [];
  const completed = new Set(progress.filter((record) => record.completedAt).map((record) => record.lessonId));
  const categories = useMemo(() =>
    [...new Set(CONCEPT_LESSONS.filter((lesson) => section === "all" || lesson.section === section).map((lesson) => lesson.category))],
    [section],
  );
  const filtered = useMemo(() => CONCEPT_LESSONS.filter((lesson) =>
    (section === "all" || lesson.section === section) &&
    (category === "all" || lesson.category === category) &&
    (query.trim() === "" || [lesson.title, lesson.summary, lesson.category, lesson.rule].some(
      (part) => part.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
    )),
  ), [section, category, query]);
  const activeProgress = progress.find((record) => record.lessonId === active?.id);
  const suggested = CONCEPT_LESSONS.find((lesson) => !completed.has(lesson.id));
  const activeIndex = active ? filtered.indexOf(active) : -1;
  const next = activeIndex >= 0 ? filtered[activeIndex + 1] : undefined;
  const units = (["rw", "math"] as const).map((id) => ({
    id,
    title: id === "rw" ? "Reading & Writing" : "Math",
    groups: categories.map((skill) => ({
      skill,
      lessons: filtered.filter((lesson) => lesson.section === id && lesson.category === skill),
    })).filter(({ lessons }) => lessons.length > 0),
  })).filter(({ groups }) => groups.length > 0);

  function recordResult(lesson: ConceptLesson, score: number) {
    onChange((previous) => ({
      ...previous,
      conceptProgress: updateConceptProgress(previous.conceptProgress ?? [], lesson.id, score),
    }));
    onToast(score === 2
      ? "Lesson completed. Cloud sync pending."
      : "Result recorded. Cloud sync pending. Review the explanations and retry.");
  }

  if (active) {
    return (
      <div className="concept-library student-lesson">
        <button type="button" className="btn ghost small student-back" onClick={() => {
          setSelectedId(null);
          requestAnimationFrame(() => libraryHeading.current?.focus());
        }}><ArrowLeft size={16} /> Concept Library</button>
        <header className="student-lesson-header">
          <p>{active.section === "rw" ? "Reading & Writing" : "Math"} / {active.category}</p>
          <h2 tabIndex={-1} ref={lessonHeading}>{active.title}</h2>
          <p>{active.summary}</p>
          {completed.has(active.id) && <span className="student-lesson-done"><CheckCircle2 size={17} /> Completed</span>}
        </header>
        <div className="student-lesson-content">
          <article className="card student-lesson-reading" key={active.id}>
            <section className="concept-rule">
              <h3>How it works</h3>
              <p>{active.rule}</p>
            </section>
            <section className="concept-example">
              <h3>Worked example</h3>
              <p>{active.example}</p>
            </section>
            <section className="concept-tips">
              <h3>What to remember</h3>
              <ul>{active.tips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
            </section>
          </article>
          <div className="card student-lesson-quiz">
            <LessonCheck key={active.id} lesson={active} progress={activeProgress}
              onResult={(score) => recordResult(active, score)} />
          </div>
          <div className="student-lesson-footer">
            <button type="button" className="btn secondary" onClick={() => onFocus(active.category, 5, false, {
              section: active.section, difficulty: "all", skill: conceptLessonSkill(active),
            })}>
              <Target size={16} /> Practice this skill
            </button>
            {next && <button type="button" className="btn primary" onClick={() => setSelectedId(next.id)}>
              Next lesson <ArrowRight size={16} />
            </button>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="concept-library student-concepts">
      <div tabIndex={-1} ref={libraryHeading}>
        <SectionHeading title="SAT Concept Library" description="Learn a skill, study a worked example, then try it yourself." />
      </div>
      <section className="student-concept-progress" aria-label="Course progress">
        <div>
          <h3>Your course progress</h3>
          <p>{completed.size} of {CONCEPT_LESSONS.length} lessons completed</p>
          <progress max={CONCEPT_LESSONS.length} value={completed.size} aria-label="Lessons completed" />
        </div>
        {suggested && <button type="button" className="btn primary" onClick={() => {
          setSection(suggested.section);
          setCategory("all");
          setQuery("");
          setSelectedId(suggested.id);
        }}>{completed.size ? "Continue learning" : "Start learning"} <ArrowRight size={16} /></button>}
      </section>
      <section className="card concept-filter-card" aria-label="Find a lesson">
        <div className="concept-section-switch">
          {([["all", "All lessons"], ["rw", "Reading & Writing"], ["math", "Math"]] as const).map(([value, label]) => (
            <button key={value} type="button" className={`btn small ${section === value ? "primary" : "ghost"}`}
              aria-pressed={section === value} onClick={() => { setSection(value); setCategory("all"); }}>{label}</button>
          ))}
        </div>
        <div className="concept-filter-fields">
          <label className="field">
            <span>Search lessons</span>
            <div className="concept-search-field">
              <Search size={16} aria-hidden="true" />
              <input type="search" placeholder="Slope, commas, transitions…" value={query} onChange={(event) => setQuery(event.target.value)} />
            </div>
          </label>
          <label className="field">
            <span>Domain</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="all">All domains</option>
              {categories.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
        </div>
      </section>
      {units.map(({ id, title, groups }) => (
        <section key={id} className="student-concept-section" aria-labelledby={`concept-section-${id}`}>
          <h3 id={`concept-section-${id}`}>{title}</h3>
          <div className="student-concept-units">
            {groups.map(({ skill, lessons }) => (
              <article className="card student-concept-unit" key={skill}>
                <header>
                  <h4>{skill}</h4>
                  <small>{lessons.filter((lesson) => completed.has(lesson.id)).length} / {lessons.length} complete</small>
                </header>
                <ul>
                  {lessons.map((lesson) => (
                    <li key={lesson.id}>
                      <button type="button" className="concept-list-item" onClick={() => setSelectedId(lesson.id)}>
                        <span className="concept-list-icon">
                          {completed.has(lesson.id) ? <CheckCircle2 aria-label="Completed" size={18} /> : <BookOpenCheck aria-hidden="true" size={18} />}
                        </span>
                        <span className="concept-list-text"><strong>{lesson.title}</strong></span>
                        <ChevronRight size={16} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      ))}
      {!units.length && <p className="card muted" role="status">No lessons match your search. Try another skill or clear the domain filter.</p>}
    </div>
  );
}
