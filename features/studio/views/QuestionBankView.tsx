"use client";

import { useCallback, useDeferredValue, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bookmark,
  Calculator,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FileQuestion,
  ListChecks,
  Play,
  RefreshCw,
  Search,
  Lightbulb,
  X,
} from "lucide-react";
import { satSkills, SAT_SKILLS } from "@/lib/domain/sat-skills";
import { request } from "@/lib/client/api";
import type { PublicQuestion } from "@/lib/questions";
import { RW_CATEGORIES, MATH_CATEGORIES, type Data, type ReviewItem, type Section } from "@/lib/core";
import type { Page, PracticeSetup } from "@/features/studio/model";

const sections = [
  { id: "rw", title: "Reading & Writing", icon: BookOpen, domains: RW_CATEGORIES,
    descriptions: ["Vocabulary, text structure, and paired passages", "Central ideas, evidence, and inferences", "Sentence structure, punctuation, and usage", "Transitions and rhetorical synthesis"] },
  { id: "math", title: "Math", icon: Calculator, domains: MATH_CATEGORIES,
    descriptions: ["Linear equations, inequalities, and systems", "Nonlinear equations and equivalent expressions", "Ratios, statistics, and probability", "Area, circles, triangles, and trigonometry"] },
] as const;

type Props = {
  data: Data;
  savedQuestionIds?: string[];
  onBookmark?: (review: ReviewItem) => void;
  onFocusPractice: (
    category: string, count: number, freshOnly: boolean,
    filters: Pick<PracticeSetup, "section" | "difficulty" | "skill">,
  ) => void;
  onNavigate: (page: Page) => void;
};

export function QuestionBankView({
  data,
  savedQuestionIds = [],
  onBookmark,
  onFocusPractice,
  onNavigate,
}: Props) {
  const [sectionFilter, setSectionFilter] = useState<Section | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const section = sections.find((item) => item.id === sectionFilter);
  const [difficultyFilter, setDifficultyFilter] = useState<PracticeSetup["difficulty"]>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const search = useDeferredValue(searchQuery);
  const searchPending = search !== searchQuery;
  const [skillFilter, setSkillFilter] = useState("all");
  const availableSkills = sectionFilter && categoryFilter ? satSkills(sectionFilter, categoryFilter) : [];
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [questions, setQuestions] = useState<PublicQuestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadedKey, setLoadedKey] = useState("");
  const [error, setError] = useState("");
  const [explanations, setExplanations] = useState<
    Record<string, { correct: number; explanation: string }>
  >({});
  const [explanationError, setExplanationError] = useState<string | null>(null);
  const [loadingExplId, setLoadingExplId] = useState<string | null>(null);

  const [total, setTotal] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const requestSequence = useRef(0);
  const filterKey = JSON.stringify([sectionFilter, categoryFilter, difficultyFilter, skillFilter, search]);
  const currentResults = loadedKey === filterKey && !searchPending;
  const visibleQuestions = currentResults ? questions : [];
  const isLoading = Boolean(categoryFilter && (loading || !currentResults || searchPending));

  const loadQuestions = useCallback(async (offset = 0) => {
    if (!sectionFilter || !categoryFilter) return;
    const requestId = ++requestSequence.current;
    setLoading(true);
    setError("");
    if (offset === 0) {
      setQuestions([]);
      setTotal(0);
      setNextOffset(null);
    }
    const params = new URLSearchParams({
      view: "bank", section: sectionFilter, category: categoryFilter,
      difficulty: difficultyFilter, skill: skillFilter, q: search, offset: String(offset), count: "27",
    });
    try {
      const result = await request<{ questions: PublicQuestion[]; total: number; nextOffset: number | null }>(
        `/api/questions?${params}`, "GET", undefined, { timeoutMs: 12000 },
      );
      if (requestId !== requestSequence.current) return;
      setQuestions((current) => offset > 0 ? [...current, ...result.questions] : result.questions);
      setTotal(result.total);
      setNextOffset(result.nextOffset);
      setLoadedKey(filterKey);
    } catch (error) {
      if (requestId === requestSequence.current) {
        setError(error instanceof Error ? error.message : "Could not load the question bank.");
        setLoadedKey(filterKey);
      }
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, [sectionFilter, categoryFilter, difficultyFilter, skillFilter, search, filterKey]);

  useEffect(() => {
    void loadQuestions();
    return () => { requestSequence.current += 1; };
  }, [loadQuestions]);

  function openDomain(category: string | null) {
    requestSequence.current += 1;
    setLoadedKey("");
    setQuestions([]);
    setTotal(0);
    setNextOffset(null);
    setLoading(Boolean(category));
    setError("");
    setCategoryFilter(category);
    setDifficultyFilter("all");
    setSkillFilter("all");
    setSearchQuery("");
    setExpandedId(null);
    setExplanationError(null);
  }

  function openSection(next: Section | null) {
    openDomain(null);
    setSectionFilter(next);
  }

  function resetFilters() {
    setDifficultyFilter("all");
    setSkillFilter("all");
    setSearchQuery("");
    setExpandedId(null);
    setExplanationError(null);
  }

  const revealExplanation = async (q: PublicQuestion) => {
    if (explanations[q.id]) {
      // Toggle visibility
      setExpandedId(expandedId === q.id ? null : q.id);
      return;
    }

    const activeRequest = requestSequence.current;
    setLoadingExplId(q.id);
    setExplanationError(null);
    try {
      const solution = await request<{ correct: number; explanation: string }>(
        `/api/questions/${encodeURIComponent(q.id)}/explanation`, "GET", undefined, { timeoutMs: 12000 },
      );
      setExplanations((previous) => ({ ...previous, [q.id]: solution }));
      if (activeRequest === requestSequence.current) setExpandedId(q.id);
    } catch {
      if (activeRequest === requestSequence.current) setExplanationError(q.id);
    } finally {
      setLoadingExplId(null);
    }
  };

  const handleBookmark = (q: PublicQuestion) => {
    if (!onBookmark) return;
    const expl = explanations[q.id];
    // Existing bookmarks can always be removed, even before this page has
    // loaded their saved explanation into local component state.
    if (!expl && savedQuestionIds.includes(q.id)) {
      onBookmark({
        id: q.id, prompt: q.prompt, passage: q.passage ?? "",
        options: q.options ?? [], selected: -1, correct: -1,
        isCorrect: false, explanation: "", category: q.category,
        section: q.section,
      });
      return;
    }
    // A new bank bookmark is not a learner attempt. Keep it explicitly
    // unanswered so it cannot be counted as a correct response.
    if (!expl) return;
    const reviewItem: ReviewItem = {
      id: q.id,
      prompt: q.prompt,
      passage: q.passage ?? "",
      options: q.options ?? [],
      selected: -1,
      correct: expl.correct,
      isCorrect: false,
      explanation: expl.explanation,
      category: q.category,
      section: q.section,
    };
    onBookmark(reviewItem);
  };

  const attempted = data.practices.reduce((count, practice) => count + practice.total, 0);
  const correct = data.practices.reduce((count, practice) => count + practice.correct, 0);
  const hasFilters = difficultyFilter !== "all" || skillFilter !== "all" || searchQuery.trim() !== "";

  return (
    <div className="dash-page question-bank-page student-bank bank-library">
      {section && <nav className="bank-library__breadcrumbs" aria-label="Question bank location">
        <button type="button" onClick={() => openSection(null)}><ArrowLeft size={15} aria-hidden="true"/> Question Bank</button>
        <ChevronRight size={14} aria-hidden="true"/>
        {categoryFilter
          ? <><button type="button" onClick={() => openDomain(null)}>{section.title}</button><ChevronRight size={14} aria-hidden="true"/><span aria-current="page">{categoryFilter}</span></>
          : <span aria-current="page">{section.title}</span>}
      </nav>}

      <header className="bank-library__header">
        <div>
          <h2>{categoryFilter ?? section?.title ?? "Question Bank"}</h2>
          <p>{categoryFilter ? "Explore questions and review their solutions." : section ? "Choose a topic to explore its questions." : "Explore SAT questions by subject and skill."}</p>
        </div>
        <div className="bank-library__header-actions">
          {!categoryFilter && <button type="button" className="btn secondary bank-library__saved-link" onClick={() => onNavigate("bookmarks")}><Bookmark size={16} aria-hidden="true"/> Saved Questions</button>}
          {section && categoryFilter && <button type="button" className="btn primary" onClick={() => onFocusPractice(categoryFilter, 8, false, {
            section: section.id, difficulty: difficultyFilter, skill: skillFilter,
          })}><Play size={15} aria-hidden="true"/> Practice with these filters</button>}
        </div>
      </header>

      {!section ? <>
        <div className="bank-library__subjects">
          {sections.map(({ id, title, icon: Icon, domains }) => <button key={id} type="button"
            className="bank-library__subject" data-subject={id} onClick={() => openSection(id)}>
            <Icon className="bank-library__subject-art" size={150} strokeWidth={1} aria-hidden="true"/>
            <span className="bank-library__subject-icon"><Icon size={28} strokeWidth={1.8} aria-hidden="true"/></span>
            <strong>{title}</strong>
            <span className="bank-library__subject-details">{domains.length} practice domains · {satSkills(id).length} skills</span>
            <span className="bank-library__subject-open">Explore questions <ArrowRight size={17} aria-hidden="true"/></span>
          </button>)}
        </div>
        <section className="bank-library__stats" aria-label="Your question practice">
          {[
            {label:"Questions attempted",value:attempted.toLocaleString(),Icon:ListChecks,tone:"blue",destination:"insights" as const},
            {label:"Practice accuracy",value:attempted?`${Math.round(correct*100/attempted)}%`:"—",Icon:ChartNoAxesCombined,tone:"teal",destination:"insights" as const},
            {label:"Saved questions",value:savedQuestionIds.length.toLocaleString(),Icon:Bookmark,tone:"violet",destination:"bookmarks" as const},
          ].map(({label,value,Icon,tone,destination})=><button type="button" className="card bank-library__stat" data-tone={tone} key={label}
            onClick={()=>onNavigate(destination)} aria-label={`${label}: ${value}. ${destination==="bookmarks"?"Open saved questions":"View analytics"}`}>
            <span className="bank-library__stat-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true"/></span>
            <span className="bank-library__stat-details"><span>{label}</span><strong>{value}</strong></span>
            <ChevronRight size={17} aria-hidden="true"/>
          </button>)}
        </section>
      </> : !categoryFilter ? (
        <div className="bank-library__domains" aria-label={section.title+" domains"}>
          {section.domains.map((domain,index)=><button type="button" className="card bank-library__domain" data-subject={section.id} key={domain} aria-label={domain+" · "+satSkills(section.id,domain).length+" skills"} onClick={()=>openDomain(domain)}>
            <span className="bank-library__domain-top">
              <span className="bank-library__subject-icon"><section.icon size={24} strokeWidth={1.8} aria-hidden="true"/></span>
              <span className="bank-library__domain-count">{satSkills(section.id,domain).length} skills</span>
            </span>
            <strong>{domain}</strong>
            <span className="bank-library__domain-description">{section.descriptions[index]}</span>
            <span className="bank-library__domain-open">Browse questions <ArrowRight size={17} aria-hidden="true"/></span>
          </button>)}
        </div>
      ) : <>
        <section className="card bank-library__filters" aria-label="Question bank filters">
          <div className="bank-library__filter-top">
            <div className="bank-library__field">
              <label htmlFor="question-bank-search">Search question bank</label>
              <span className="bank-library__search">
                <Search size={18} aria-hidden="true"/>
                <input id="question-bank-search" type="search" maxLength={150} placeholder="Search questions..." value={searchQuery}
                  onChange={event=>setSearchQuery(event.target.value)}/>
                {searchQuery&&<button type="button" onClick={()=>setSearchQuery("")} aria-label="Clear search"><X size={16} aria-hidden="true"/></button>}
              </span>
            </div>
            <div className="bank-library__field">
              <label htmlFor="question-bank-topic">Topic</label>
              <div className="bank-library__select">
                <select id="question-bank-topic" value={categoryFilter} onChange={event=>openDomain(event.target.value)}>
                  {section.domains.map(domain=><option key={domain} value={domain}>{domain}</option>)}
                </select><ChevronDown size={15} aria-hidden="true"/>
              </div>
            </div>
          </div>
          <div className="bank-library__filter-bottom">
            <div className="bank-library__field">
              <label htmlFor="question-bank-difficulty">Difficulty</label>
              <div className="bank-library__select">
                <select id="question-bank-difficulty" value={difficultyFilter} onChange={event=>{
                  setDifficultyFilter(event.target.value as PracticeSetup["difficulty"]);setExpandedId(null);
                }}>
                  <option value="all">All difficulties</option>
                  <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
                </select><ChevronDown size={15} aria-hidden="true"/>
              </div>
            </div>
            <div className="bank-library__field">
              <label htmlFor="question-bank-skill">Skill</label>
              <div className="bank-library__select">
                <select id="question-bank-skill" value={skillFilter} onChange={event=>{setSkillFilter(event.target.value);setExpandedId(null);}}>
                  <option value="all">All skills</option>
                  {availableSkills.map(skill=><option key={skill.id} value={skill.id}>{skill.label}</option>)}
                </select><ChevronDown size={15} aria-hidden="true"/>
              </div>
            </div>
            <button type="button" className="btn ghost small bank-library__reset" disabled={!hasFilters} onClick={resetFilters}><RefreshCw size={15} aria-hidden="true"/> Reset filters</button>
          </div>
        </section>
        <div className="bank-library__results-header">
          <h3>{currentResults&&!error?`${total.toLocaleString()} ${total===1?"question":"questions"}`:"Questions"}</h3>
          {currentResults&&!error&&total>0&&<span role="status">Showing {visibleQuestions.length} of {total}</span>}
        </div>
        {isLoading && visibleQuestions.length===0 && <div className="card bank-library__state" role="status">
          <RefreshCw size={24} className="bank-library__loading-icon" aria-hidden="true"/><p>Loading questions...</p>
        </div>}
        {currentResults&&error&&<div className="card bank-library__state" role="alert">
          <p>{error}</p><button type="button" className="btn secondary small" onClick={()=>void loadQuestions()}><RefreshCw size={15} aria-hidden="true"/> Retry</button>
        </div>}
        {!isLoading&&currentResults&&!error&&visibleQuestions.length===0&&<div className="card bank-library__state">
          <FileQuestion size={31} aria-hidden="true"/><h3>No questions found</h3><p>Try another skill or adjust your filters.</p>
          {hasFilters&&<button type="button" className="btn secondary small" onClick={resetFilters}>Reset filters</button>}
        </div>}

        <div className="bank-library__questions">
          {visibleQuestions.map((q,index)=>{
            const expl=explanations[q.id];
            const isRevealed=Boolean(expl);
            const isExpanded=expandedId===q.id;
            const isSaved=savedQuestionIds.includes(q.id);
            const difficulty=q.difficulty.toLowerCase();
            const skill=SAT_SKILLS.find(item=>item.id===q.skill)?.label;
            const correctLetter=expl&&Number.isInteger(expl.correct)&&expl.correct>=0&&expl.correct<q.options.length
              ?String.fromCharCode(65+expl.correct):null;
            const promptId=`bank-prompt-${q.id}`;
            return <article key={q.id} data-question-id={q.id} className="card bank-question bank-question--paper" data-subject={q.section} aria-labelledby={promptId}>
              <header className="bank-question__header">
                <div className="bank-question__metadata">
                  <span className="bank-question__number" aria-label={`Question ${index+1}`}>{String(index+1).padStart(2,"0")}</span>
                  <div className="bank-question__labels">
                    <span className="bank-question__topic">{q.category}</span>
                    {skill&&<span className="bank-question__skill">{skill}</span>}
                  </div>
                </div>
                <div className="bank-question__header-actions">
                  <span className="bank-question__difficulty" data-level={difficulty}>
                    <span className="bank-question__difficulty-bars" aria-hidden="true"><i/><i/><i/></span>
                    {q.difficulty}
                  </span>
                  {onBookmark&&<button type="button" className="bank-question__bookmark" aria-pressed={isSaved}
                    aria-label={isSaved?"Remove saved question":"Save question"} disabled={loadingExplId===q.id||(!isRevealed&&!isSaved)}
                    onClick={()=>handleBookmark(q)}
                    title={isSaved?"Remove from saved questions":isRevealed?"Save unanswered question for review":"Reveal the solution before saving"}>
                    <Bookmark size={19} fill={isSaved?"currentColor":"none"} aria-hidden="true"/>
                  </button>}
                </div>
              </header>

              <div className={`bank-question__body${q.passage?" bank-question__body--passage":""}`}>
                {q.passage&&<section className="bank-question__passage" aria-label="Reading passage">
                  <p>{q.passage}</p>
                </section>}
                <div className="bank-question__answer">
                  <h3 id={promptId} className="bank-question__prompt">{q.prompt}</h3>
                  <ol className="bank-question__options" aria-label="Answer choices">
                    {q.options.map((option,optIdx)=>{
                      const isCorrect=isExpanded&&expl?.correct===optIdx;
                      return <li key={optIdx} className="bank-question__option" data-correct={isCorrect}>
                        <span className="bank-question__letter">{String.fromCharCode(65+optIdx)}</span>
                        <span className="bank-question__option-text">{option}</span>
                        {isCorrect&&<span className="bank-question__correct"><CheckCircle2 size={17} aria-hidden="true"/> Correct</span>}
                      </li>;
                    })}
                  </ol>
                </div>
              </div>

              {isExpanded&&expl&&<section id={`bank-solution-${q.id}`} className="bank-question__solution" aria-label="Solution and explanation">
                <div className="bank-question__solution-header">
                  <h4><span className="bank-question__solution-icon"><Lightbulb size={19} strokeWidth={1.8} aria-hidden="true"/></span> Solution &amp; Explanation</h4>
                  {correctLetter&&<span className="bank-question__solution-answer"><CheckCircle2 size={15} aria-hidden="true"/> Answer {correctLetter}</span>}
                </div>
                {expl.explanation&&<p>{expl.explanation}</p>}
              </section>}
              {explanationError===q.id&&<p className="bank-question__error" role="alert">Couldn’t load the explanation. Try again.</p>}
              <footer className="bank-question__footer">
                <button type="button" className="btn secondary small bank-question__reveal" disabled={Boolean(loadingExplId)}
                  aria-expanded={isExpanded} aria-controls={isExpanded?`bank-solution-${q.id}`:undefined}
                  onClick={()=>void revealExplanation(q)}>
                  {isExpanded?<EyeOff size={18} aria-hidden="true"/>:<Eye size={18} aria-hidden="true"/>}
                  {loadingExplId===q.id?"Loading explanation...":isExpanded?"Hide explanation":isRevealed?"Show explanation":"Reveal answer & explanation"}
                  <ChevronDown size={15} aria-hidden="true" className="bank-question__reveal-chevron"/>
                </button>
                <button type="button" className="btn ghost small bank-question__practice" onClick={()=>onFocusPractice(q.category,5,false,{
                  section:q.section,skill:q.skill,difficulty:difficulty==="easy"||difficulty==="medium"||difficulty==="hard"?difficulty:"all",
                })}>Practice skill <ArrowRight size={15} aria-hidden="true"/></button>
              </footer>
            </article>;
          })}
        </div>
        {visibleQuestions.length>0&&nextOffset!==null&&<div className="bank-library__pagination">
          <button type="button" className="btn secondary" disabled={loading||searchPending} onClick={()=>void loadQuestions(nextOffset)}>
            {loading?"Loading more questions...":"Load more questions"} <ChevronDown size={16} aria-hidden="true"/>
          </button>
        </div>}
      </>}
    </div>
  );
}
