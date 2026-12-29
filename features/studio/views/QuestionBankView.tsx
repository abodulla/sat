"use client";
import { showStreaks } from "@/lib/domain/study-options";

import { useCallback, useDeferredValue, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bookmark,
  Calculator,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  FileQuestion,
  ListChecks,
  Play,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { satSkills } from "@/lib/domain/sat-skills";
import { BankQuestionDrill } from "./BankQuestionDrill";
import { request } from "@/lib/client/api";
import type { listQuestions, PublicQuestion } from "@/lib/questions";
import { RW_CATEGORIES, MATH_CATEGORIES, type Data, type ReviewItem } from "@/lib/core";
import type { Page, PracticeSetup } from "@/features/studio/model";

const sections = [
  { id: "rw", title: "Reading & Writing", icon: BookOpen, domains: RW_CATEGORIES,
    descriptions: ["Vocabulary, text structure, and paired passages", "Central ideas, evidence, and inferences", "Sentence structure, punctuation, and usage", "Transitions and rhetorical synthesis"] },
  { id: "math", title: "Math", icon: Calculator, domains: MATH_CATEGORIES,
    descriptions: ["Linear equations, inequalities, and systems", "Nonlinear equations and equivalent expressions", "Ratios, statistics, and probability", "Area, circles, triangles, and trigonometry"] },
] as const;

const scopes = [...sections, {
  id:"all", title:"All sections", domains:[...RW_CATEGORIES,...MATH_CATEGORIES],
  icon:BookOpen, descriptions:sections.flatMap(item=>item.descriptions),
}] as const;

function readBankLocation(key:string) {
  try {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("question");
    const jump = id && /^[\w.:-]{1,100}$/.test(id) && params.get("view")==="question-bank";
    const value = jump
      ? {section:params.get("section"),category:params.get("category"),id,search:"#"+id}
      : JSON.parse(localStorage.getItem(key) ?? "null");
    const section = scopes.find(item => item.id === value?.section);
    if (!section) return null;
    const category = value.category==="all" ? "all" : section.domains.find(item=>item===value.category) ?? null;
    const skill = category && satSkills(section.id,category).find(s=>s.id===value.skill)?.id || "all";
    return {section:section.id,category,skill,
      difficulty:["easy","medium","hard"].includes(value.difficulty) ? value.difficulty as PracticeSetup["difficulty"] : "all" as const,
      search:typeof value.search==="string"?value.search.slice(0,150):"",
      id:typeof value.id==="string"?value.id.slice(0,100):"",
      loaded:Number.isSafeInteger(value.loaded)?Math.max(0,value.loaded):0,
      index:Number.isSafeInteger(value.index)&&value.index>=0?value.index:0};
  } catch { return null; }
}

type Props = {
  accountId:string|null;
  data: Data;
  savedQuestionIds?: string[];
  onBookmark?: (review: ReviewItem) => void;
  onFocusPractice: (
    category: string, count: number, freshOnly: boolean,
    filters: Pick<PracticeSetup, "section" | "difficulty" | "skill" | "practiceTotal">,
  ) => void;
  onNavigate: (page: Page) => void;
};

export function QuestionBankView({
  accountId,
  data,
  savedQuestionIds = [],
  onBookmark,
  onFocusPractice,
  onNavigate,
}: Props) {
  const storageKey = "sat-bank-v1:"+accountId;
  const [saved] = useState(()=>accountId ? readBankLocation(storageKey) : null);
  useEffect(()=>{
    const url = new URL(window.location.href);
    if (url.searchParams.get("view")!=="question-bank" || !url.searchParams.has("question")) return;
    for (const key of ["question","section","category"]) url.searchParams.delete(key);
    window.history.replaceState(window.history.state,"",url);
  },[]);
  const [sectionFilter, setSectionFilter] = useState<PracticeSetup["section"] | null>(saved?.section ?? null);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(saved?.category ?? null);
  const section = scopes.find((item) => item.id === sectionFilter);
  const [difficultyFilter, setDifficultyFilter] = useState<PracticeSetup["difficulty"]>(saved?.difficulty ?? "all");
  const [searchQuery, setSearchQuery] = useState(saved?.search ?? "");
  const search = useDeferredValue(searchQuery);
  const searchPending = search !== searchQuery;
  const [skillFilter, setSkillFilter] = useState<string>(saved?.skill ?? "all");
  const availableSkills = sectionFilter && categoryFilter ? satSkills(sectionFilter, categoryFilter) : [];

  const [questions, setQuestions] = useState<PublicQuestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadedKey, setLoadedKey] = useState("");
  const [error, setError] = useState("");

  const [total, setTotal] = useState(0);
  const [practiceTotal, setPracticeTotal] = useState<number>();
  const [skillTotals, setSkillTotals] = useState<Record<string, number>>({});
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const requestSequence = useRef(0);
  const searchInput = useRef<HTMLInputElement>(null);
  const filterDetails = useRef<HTMLDetailsElement>(null);
  const locationHeading = useRef<HTMLHeadingElement>(null);
  const focusLocation = useRef(false);
  const filterKey = JSON.stringify([sectionFilter, categoryFilter, difficultyFilter, skillFilter, search]);
  const position = useRef({key:filterKey,id:saved?.id??"",loaded:saved?.loaded??0,index:saved?.index ?? 0});
  const remember = useCallback((index:number,id="",loaded=0) => {
    const key = JSON.stringify([sectionFilter,categoryFilter,difficultyFilter,skillFilter,searchQuery]);
    position.current = {key,index,id,loaded};
    if(accountId) try {
      localStorage.setItem(storageKey,JSON.stringify({section:sectionFilter,category:categoryFilter,
        difficulty:difficultyFilter,skill:skillFilter,search:searchQuery,index,id,loaded}));
    } catch { /* Browser storage is optional. */ }
  },[accountId,storageKey,sectionFilter,categoryFilter,difficultyFilter,skillFilter,searchQuery]);
  useEffect(()=>{
    const key = JSON.stringify([sectionFilter,categoryFilter,difficultyFilter,skillFilter,searchQuery]);
    if(position.current.key!==key) remember(0);
  },[remember,sectionFilter,categoryFilter,difficultyFilter,skillFilter,searchQuery]);
  const currentResults = loadedKey === filterKey && !searchPending;
  const visibleQuestions = currentResults ? questions : [];
  const isLoading = Boolean(categoryFilter && (loading || !currentResults || searchPending));

  const loadQuestions = useCallback(async (offset = 0) => {
    if (!sectionFilter || !categoryFilter) return false;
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
      const page = () => request<ReturnType<typeof listQuestions>>(
        `/api/questions?${params}`, "GET", undefined, { timeoutMs: 12000, accountId:accountId??undefined },
      );
      const result = await page();
      if (requestId !== requestSequence.current) return false;
      while (!offset && position.current.key===filterKey && result.nextOffset!==null &&
             (result.nextOffset<=Math.min(Math.max(position.current.index,position.current.loaded-1),result.total-1) ||
             (position.current.id && !result.questions.some(q=>q.id===position.current.id)))) {
        params.set("offset",String(result.nextOffset));
        const next = await page();
        if (requestId !== requestSequence.current) return false;
        result.questions.push(...next.questions);
        result.nextOffset=next.nextOffset;
      }
      if(!offset && position.current.key===filterKey && position.current.id){
        const selected=result.questions.findIndex(q=>q.id===position.current.id);
        if(selected>=0) position.current.index=selected;
      }
      setQuestions((current) => offset > 0 ? [...current, ...result.questions] : result.questions);
      setTotal(result.total);
      setPracticeTotal(result.practiceTotal);
      setSkillTotals(result.skillTotals);
      setNextOffset(result.nextOffset);
      setLoadedKey(filterKey);
      return result.questions.length > 0;
    } catch (error) {
      if (requestId === requestSequence.current) {
        setError(error instanceof Error ? error.message : "Could not load the question bank.");
        setLoadedKey(filterKey);
      }
      return false;
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, [accountId, sectionFilter, categoryFilter, difficultyFilter, skillFilter, search, filterKey]);

  useEffect(() => {
    void loadQuestions();
    return () => { requestSequence.current += 1; };
  }, [loadQuestions]);

  useEffect(() => {
    if (!focusLocation.current) return;
    focusLocation.current = false;
    locationHeading.current?.focus();
  }, [sectionFilter, categoryFilter]);

  function openDomain(category: string | null, moveFocus = false) {
    focusLocation.current = moveFocus;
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
  }

  function openSection(next: PracticeSetup["section"] | null) {
    openDomain(null, true);
    setSectionFilter(next);
  }

  function clearSearch() {
    setSearchQuery("");
    if (filterDetails.current) filterDetails.current.open = true;
    searchInput.current?.focus();
  }

  function resetFilters() {
    setDifficultyFilter("all");
    setSkillFilter("all");
    clearSearch();
  }

  const topicLabel = categoryFilter==="all" ? "All topics" : categoryFilter;
  const attempted = data.practices.reduce((count, practice) => count + practice.total, 0);
  const correct = data.practices.reduce((count, practice) => count + practice.correct, 0);
  const hasFilters = difficultyFilter !== "all" || skillFilter !== "all" || searchQuery.trim() !== "";

  return (
    <div className="dash-page question-bank-page student-bank bank-library">
      {section && <nav className="bank-library__breadcrumbs" aria-label="Question bank location">
        <button type="button" onClick={() => openSection(null)}><ArrowLeft size={15} aria-hidden="true"/> Question Bank</button>
        <ChevronRight size={14} aria-hidden="true"/>
        {categoryFilter
          ? <><button type="button" onClick={() => openDomain(null, true)}>{section.title}</button><ChevronRight size={14} aria-hidden="true"/><span aria-current="page">{topicLabel}</span></>
          : <span aria-current="page">{section.title}</span>}
      </nav>}

      <header className="bank-library__header">
        <div>
          <h2 ref={locationHeading} tabIndex={-1}>{topicLabel ?? section?.title ?? "Question Bank"}</h2>
          <p>{!showStreaks(data.studyOptions) ? "Choose a topic and check each answer for an explanation." : categoryFilter ? "Check each answer to see the explanation. Skipping or revealing resets your streak." : section ? "Choose a topic to check answers here or set up timed practice." : "Search across both sections or choose a subject and topic."}</p>
        </div>
        <div className="bank-library__header-actions">
          {!categoryFilter && <button type="button" className="btn primary" onClick={()=>{
            setSectionFilter(sectionFilter??"all");
            openDomain("all",true);
          }}><Search size={16} aria-hidden="true"/>{section?"Search all topics":"Search all questions"}</button>}
          {(!categoryFilter || savedQuestionIds.length>0) && <button type="button" className="btn secondary bank-library__saved-link" onClick={() => onNavigate("bookmarks")}><Bookmark size={16} aria-hidden="true"/> Saved Questions</button>}
          {section && categoryFilter && <button type="button" className="btn primary" onClick={() => onFocusPractice(categoryFilter, 8, false, {
            section: section.id, difficulty: difficultyFilter, skill: skillFilter,
            practiceTotal: currentResults && !error ? practiceTotal : undefined,
          })}><Play size={15} aria-hidden="true"/> Set up practice</button>}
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
            {label:"Questions attempted",value:attempted.toLocaleString("en-US"),Icon:ListChecks,tone:"blue",destination:"insights" as const},
            {label:"Practice accuracy",value:attempted?`${Math.round(correct*100/attempted)}%`:"—",Icon:ChartNoAxesCombined,tone:"teal",destination:"insights" as const},
            {label:"Saved questions",value:savedQuestionIds.length.toLocaleString("en-US"),Icon:Bookmark,tone:"violet",destination:"bookmarks" as const},
          ].map(({label,value,Icon,tone,destination})=><button type="button" className="card bank-library__stat" data-tone={tone} key={label}
            onClick={()=>onNavigate(destination)} aria-label={`${label} ${value}. ${(destination==="bookmarks"?"Open saved questions":"View analytics")}`}>
            <span className="bank-library__stat-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true"/></span>
            <span className="bank-library__stat-details"><span>{label}</span>{" "}<strong>{value}</strong></span>
            <ChevronRight size={17} aria-hidden="true"/>
          </button>)}
        </section>
      </> : !categoryFilter ? (
        <div className="bank-library__domains" aria-label={section.title+" domains"}>
        {section.domains.map((domain,index)=><button type="button" className="card bank-library__domain" data-subject={section.id} key={domain} aria-label={domain+" · "+satSkills(section.id,domain).length+" skills"} onClick={()=>openDomain(domain, true)}>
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
        <details ref={filterDetails} className="card bank-library__filters bank-library__filter-disclosure" open>
          <summary>Question filters <ChevronDown size={16} aria-hidden="true"/></summary>
          <div className="bank-library__field">
            <label htmlFor="question-bank-section">Section</label>
            <div className="bank-library__select">
              <select id="question-bank-section" value={section.id} onChange={event=>{
                setSectionFilter(event.target.value as PracticeSetup["section"]);
                setCategoryFilter("all");
                setSkillFilter("all");
              }}>
                {scopes.map(scope=><option key={scope.id} value={scope.id}>{scope.title}</option>)}
              </select><ChevronDown size={15} aria-hidden="true"/>
            </div>
          </div>
          <div className="bank-library__filter-top" style={{marginTop:12}}>
            <div className="bank-library__field">
              <label htmlFor="question-bank-search">Search question bank</label>
              <span className="bank-library__search">
                <Search size={18} aria-hidden="true"/>
                <input ref={searchInput} id="question-bank-search" type="search" maxLength={150} placeholder="Search questions..." value={searchQuery}
                  onChange={event=>setSearchQuery(event.target.value)}/>
                {searchQuery&&<button type="button" onClick={clearSearch} aria-label="Clear search"><X size={16} aria-hidden="true"/></button>}
              </span>
            </div>
            <div className="bank-library__field">
              <label htmlFor="question-bank-topic">Topic</label>
              <div className="bank-library__select">
                <select id="question-bank-topic" value={categoryFilter} onChange={event=>{setCategoryFilter(event.target.value);setSkillFilter("all");}}>
                  <option value="all">All topics</option>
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
                  setDifficultyFilter(event.target.value as PracticeSetup["difficulty"]);
                }}>
                  <option value="all">All difficulties</option>
                  <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
                </select><ChevronDown size={15} aria-hidden="true"/>
              </div>
            </div>
            <div className="bank-library__field">
              <label htmlFor="question-bank-skill">Skill</label>
              <div className="bank-library__select">
                <select id="question-bank-skill" value={skillFilter} onChange={event=>setSkillFilter(event.target.value)}>
                  <option value="all">All skills</option>
                  {availableSkills.map(skill=><option key={skill.id} value={skill.id}>{skill.label}</option>)}
                </select><ChevronDown size={15} aria-hidden="true"/>
              </div>
            </div>
            <button type="button" className="btn ghost small bank-library__reset" disabled={!hasFilters} onClick={resetFilters}><RefreshCw size={15} aria-hidden="true"/> Reset filters</button>
          </div>
        </details>
        <div className="bank-library__results-header">
          <h3 aria-live="polite">{currentResults&&!error?`${total.toLocaleString("en-US")} ${total===1?"question":"questions"}`:"Questions"}</h3>
          {searchQuery.trim() ? <span>Practice uses your subject, topic, skill and difficulty. Text search only filters this list.</span> : currentResults&&!error&&total>0&&<span>One question at a time</span>}
        </div>
        {isLoading && visibleQuestions.length===0 && <div className="card bank-library__state" role="status">
          <RefreshCw size={24} className="bank-library__loading-icon" aria-hidden="true"/><p>Loading questions...</p>
        </div>}
        {currentResults&&error&&<div className="card bank-library__state" role="alert">
          <p>{error}</p><button type="button" className="btn secondary small" onClick={()=>void loadQuestions(visibleQuestions.length>0&&nextOffset!==null?nextOffset:0)}><RefreshCw size={15} aria-hidden="true"/> Retry</button>
        </div>}
        {!isLoading&&currentResults&&!error&&visibleQuestions.length===0&&<div className="card bank-library__state">
          <FileQuestion size={31} aria-hidden="true"/><h3>No questions found</h3>
          <p>{searchQuery.trim() && practiceTotal
            ? `Try fewer words. ${practiceTotal} ${practiceTotal === 1 ? "question matches" : "questions match"} these filters without the search text.`
            : "Try another topic, skill or difficulty level."}</p>
          {searchQuery.trim() && practiceTotal ? <button type="button" className="btn secondary small" onClick={clearSearch}>
            Clear search and keep filters
          </button> : hasFilters && <button type="button" className="btn secondary small" onClick={resetFilters}>Browse whole topic</button>}
        </div>}

        {visibleQuestions.length>0&&<BankQuestionDrill quiet={!showStreaks(data.studyOptions)}
          key={filterKey} accountId={accountId}
          initialIndex={position.current.key===filterKey ? position.current.index : 0} onPosition={remember}
          questions={visibleQuestions}
          total={total}
          hasMore={nextOffset!==null}
          loading={loading||searchPending}
          onLoadMore={()=>nextOffset===null?Promise.resolve(false):loadQuestions(nextOffset)}
          savedQuestionIds={savedQuestionIds}
          onBookmark={onBookmark}
          onPracticeSkill={question => onFocusPractice(question.category, 5, false, {
            section: question.section, difficulty: difficultyFilter, skill: question.skill,
            practiceTotal: question.skill ? skillTotals[question.skill] : undefined,
          })}
        />}
      </>}
    </div>
  );
}
