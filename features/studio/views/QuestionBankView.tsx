"use client";

import { useCallback, useDeferredValue, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Calculator,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Layers,
  Play,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { satSkills, SAT_SKILLS } from "@/lib/domain/sat-skills";
import { request } from "@/lib/client/api";
import type { PublicQuestion } from "@/lib/questions";
import { RW_CATEGORIES, MATH_CATEGORIES, type Data, type ReviewItem, type Section } from "@/lib/core";
import { Badge } from "@/components/atoms/Badge";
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
  const [skillFilter, setSkillFilter] = useState("all");
  const availableSkills = sectionFilter && categoryFilter ? satSkills(sectionFilter, categoryFilter) : [];
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [questions, setQuestions] = useState<PublicQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [explanations, setExplanations] = useState<
    Record<string, { correct: number; explanation: string }>
  >({});
  const [explanationError, setExplanationError] = useState<string | null>(null);
  const [loadingExplId, setLoadingExplId] = useState<string | null>(null);

  const [total, setTotal] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const requestSequence = useRef(0);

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
    } catch (error) {
      if (requestId === requestSequence.current)
        setError(error instanceof Error ? error.message : "Could not load the question bank.");
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, [sectionFilter, categoryFilter, difficultyFilter, skillFilter, search]);

  useEffect(() => {
    void loadQuestions();
    return () => { requestSequence.current += 1; };
  }, [loadQuestions]);

  function openDomain(category: string | null) {
    setQuestions([]);
    setLoading(Boolean(category));
    setError("");
    setCategoryFilter(category);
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

    setLoadingExplId(q.id);
    setExplanationError(null);
    try {
      const solution = await request<{ correct: number; explanation: string }>(
        `/api/questions/${encodeURIComponent(q.id)}/explanation`, "GET", undefined, { timeoutMs: 12000 },
      );
      setExplanations((previous) => ({ ...previous, [q.id]: solution }));
      setExpandedId(q.id);
    } catch {
      setExplanationError(q.id);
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

  if (!section || !categoryFilter) {
    const attempted = data.practices.reduce((count, practice) => count + practice.total, 0);
    const correct = data.practices.reduce((count, practice) => count + practice.correct, 0);
    return (
      <div className="dash-page question-bank-page student-bank">
        {section && <button type="button" className="btn ghost small student-back" onClick={() => setSectionFilter(null)}>
          <ArrowLeft size={16} /> Question Bank
        </button>}
        <header className="role-operation-header">
          <div>
            <h2>{section?.title ?? "Question Bank Explorer"}</h2>
            <p>{section ? "Choose a domain to browse its questions." : "Choose an SAT section to explore its practice domains."}</p>
          </div>
        </header>
        {section ? (
          <div className="student-bank-grid">
            {section.domains.map((domain, index) => (
              <button type="button" className="card student-bank-domain" key={domain} onClick={() => openDomain(domain)}>
                <section.icon size={22} aria-hidden="true" />
                <span><strong>{domain}</strong><small>{section.descriptions[index]}</small></span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="student-bank-grid">
              {sections.map(({ id, title, icon: Icon, domains }) => (
                <button type="button" className={`student-bank-section student-bank-section--${id}`} key={id} onClick={() => setSectionFilter(id)}>
                  <Icon className="student-bank-section-art" size={144} strokeWidth={1} aria-hidden="true" />
                  <strong>{title}</strong>
                  <span>{domains.length} practice domains</span>
                  <span className="student-bank-open">Explore <ChevronRight size={16} /></span>
                </button>
              ))}
            </div>
            <section className="card student-bank-summary">
              <div className="card-title">
                <h3>Your question practice</h3>
                <button type="button" className="btn ghost small" onClick={() => onNavigate("insights")}>View analytics <ChevronRight size={16} /></button>
              </div>
              <dl>
                <div><dt>Questions attempted</dt><dd>{attempted}</dd></div>
                <div><dt>Practice accuracy</dt><dd>{attempted ? `${Math.round(correct * 100 / attempted)}%` : "—"}</dd></div>
                <div><dt>Saved questions</dt><dd>{savedQuestionIds.length}</dd></div>
              </dl>
            </section>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="dash-page role-operation-page question-bank-page student-bank">
      <button type="button" className="btn ghost small student-back" onClick={() => openDomain(null)}>
        <ArrowLeft size={16} /> {section.title}
      </button>
      <header className="role-operation-header">
        <div>
          <h2>{categoryFilter}</h2>
          <p>Browse questions or start a practice set for this domain.</p>
        </div>
        <button type="button" className="btn primary" onClick={() => onFocusPractice(categoryFilter, 8, false, {
          section: section.id, difficulty: difficultyFilter, skill: skillFilter,
        })}>
          <Play size={15} /> Practice with these filters
        </button>
      </header>
      <div className="card student-bank-filters">
        <label className="field">
          <span>Search question bank</span>
          <div className="concept-search-field">
            <Search size={16} aria-hidden="true" />
            <input type="search" maxLength={150} placeholder="Search prompts and answers" value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)} />
          </div>
        </label>
        <div className="field">
          <label htmlFor="question-bank-difficulty">Difficulty</label>
          <select id="question-bank-difficulty" value={difficultyFilter} onChange={(event) => {
            setQuestions([]);
            setLoading(true);
            setDifficultyFilter(event.target.value as PracticeSetup["difficulty"]);
          }}>
            <option value="all">All difficulties</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="question-bank-skill">Skill</label>
          <select id="question-bank-skill" value={skillFilter} onChange={(event) => setSkillFilter(event.target.value)}>
            <option value="all">All skills</option>
            {availableSkills.map((skill) => <option key={skill.id} value={skill.id}>{skill.label}</option>)}
          </select>
        </div>
      </div>

      {loading && questions.length === 0 && (
        <p className="card role-operation-status" role="status">
          Loading questions from bank...
        </p>
      )}

      {loading && questions.length > 0 && (
        <p className="muted" role="status">Loading more questions...</p>
      )}

      {error && (
        <p className="dash-warning" role="alert">
          {error} <button type="button" className="btn ghost small" onClick={() => void loadQuestions()}><RefreshCw size={14} /> Retry</button>
        </p>
      )}

      {questions.length === 0 && !loading && !error && (
        <div className="card role-operation-empty" style={{textAlign:"center",padding:40}}>
          <Layers size={32} style={{color:"var(--muted)",margin:"0 auto 12px"}}/>
          <h3>No questions found</h3>
          <p>Try adjusting your filters or selecting a different category.</p>
        </div>
      )}

      {/* Question list */}
      {questions.length > 0 && (
        <div style={{ display: "grid", gap: 14 }}>
          {questions.map((q, index) => {
              const isRevealed = Boolean(explanations[q.id]);
              const isExpanded = expandedId === q.id;
              const isSaved = savedQuestionIds.includes(q.id);
              const expl = explanations[q.id];

              return (
                <article
                  key={q.id}
                  data-question-id={q.id}
                  className="card"
                  style={{
                    borderLeft: `4px solid ${q.section === "rw" ? "var(--v2-accent)" : "#10b981"}`,
                    padding: "16px 20px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 12,
                      flexWrap: "wrap",
                      marginBottom: 8,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        alignItems: "center",
                        flexWrap: "wrap",
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 700,
                          fontSize: "0.85rem",
                          color: "var(--v2-muted)",
                        }}
                      >
                        #{index + 1}
                      </span>
                      <Badge tone={q.section === "rw" ? "blue" : "lime"}>
                        {q.section === "rw" ? "Reading & Writing" : "Math"}
                      </Badge>
                      <span className="tag">{q.category}</span>
                      {q.skill && <span className="tag">{SAT_SKILLS.find((skill) => skill.id === q.skill)?.label}</span>}
                      <span
                        className={`tag ${q.difficulty?.toLowerCase() === "hard" ? "amber" : q.difficulty?.toLowerCase() === "easy" ? "lime" : ""}`}
                      >
                        {q.difficulty}
                      </span>
                    </div>

                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className={`btn small ${isSaved ? "primary" : "secondary"}`}
                        disabled={loadingExplId === q.id || (!isRevealed && !isSaved)}
                        onClick={() => handleBookmark(q)}
                        title={
                          isSaved ? "Saved to your bookmarks" :
                          isRevealed ? "Save unanswered question for review" :
                          "Reveal the answer and explanation before saving"
                        }
                      >
                        <Bookmark size={14} /> {isSaved ? "Saved" : "Save"}
                      </button>
                      <button
                        type="button"
                        className="btn secondary small"
                        onClick={() => {
                          const level = q.difficulty.toLowerCase();
                          onFocusPractice(q.category, 5, false, {
                            section: q.section,
                            skill: q.skill,
                            difficulty: level === "easy" || level === "medium" || level === "hard" ? level : "all",
                          });
                        }}
                      >
                        Practice skill <Play size={13} />
                      </button>
                    </div>
                  </div>

                  {q.passage && (
                    <p className="passage" style={{ whiteSpace: "pre-wrap" }}>
                      {q.passage}
                    </p>
                  )}
                  <div
                    style={{
                      fontSize: "0.96rem",
                      lineHeight: 1.55,
                      marginBottom: 10,
                    }}
                  >
                    <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>
                      {q.prompt}
                    </p>
                  </div>

                  {/* Question Options */}
                  {q.options && q.options.length > 0 && (
                    <div
                      style={{
                        display: "grid",
                        gap: 6,
                        marginTop: 10,
                        marginBottom: 12,
                      }}
                    >
                      {q.options.map((option, optIdx) => {
                        const letter = String.fromCharCode(65 + optIdx);
                        const isCorrect =
                          isRevealed && optIdx === expl?.correct;
                        return (
                          <div
                            key={optIdx}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              padding: "8px 12px",
                              borderRadius: 8,
                              background: isCorrect
                                ? "rgba(16, 185, 129, 0.12)"
                                : "var(--v2-subtle)",
                              border: `1px solid ${isCorrect ? "#10b981" : "var(--v2-border)"}`,
                              fontSize: "0.9rem",
                            }}
                          >
                            <strong
                              style={{
                                minWidth: 20,
                                color: isCorrect
                                  ? "#10b981"
                                  : "var(--v2-foreground)",
                              }}
                            >
                              {letter}
                            </strong>
                            <span>{option}</span>
                            {isCorrect && (
                              <span
                                style={{
                                  marginLeft: "auto",
                                  color: "#10b981",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                  fontSize: "0.82rem",
                                  fontWeight: 700,
                                }}
                              >
                                <CheckCircle2 size={15} /> Correct
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Explanation reveal button */}
                  <div
                    style={{
                      borderTop: "1px solid var(--v2-border)",
                      paddingTop: 10,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 8,
                    }}
                  >
                    <button
                      type="button"
                      className="btn ghost small"
                      disabled={Boolean(loadingExplId)}
                      onClick={() => void revealExplanation(q)}
                      aria-expanded={isExpanded}
                    >
                      {loadingExplId === q.id
                        ? "Loading explanation..."
                        : isRevealed
                          ? isExpanded
                            ? "Hide explanation"
                            : "Show explanation"
                          : "Reveal answer & explanation"}
                      <ChevronDown
                        size={14}
                        style={{
                          transform: isExpanded ? "rotate(180deg)" : "none",
                          transition: "transform 0.2s",
                        }}
                      />
                    </button>

                    {explanationError === q.id && <p className="muted" role="alert">Couldn’t load the explanation. Try again.</p>}
                  </div>

                  {isExpanded && expl?.explanation && (
                    <div
                      style={{
                        marginTop: 10,
                        padding: "12px 16px",
                        borderRadius: 10,
                        background: "rgba(38, 59, 101, 0.06)",
                        border: "1px solid var(--v2-border)",
                        fontSize: "0.9rem",
                      }}
                    >
                      <strong
                        style={{
                          display: "block",
                          marginBottom: 4,
                          color: "var(--v2-navy)",
                        }}
                      >
                        <Sparkles
                          size={14}
                          style={{ display: "inline", marginRight: 5 }}
                        />
                        Solution & Explanation
                      </strong>
                      <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>
                        {expl.explanation}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
        </div>
      )}

      {questions.length > 0 && nextOffset !== null && (
        <div style={{display:"flex",justifyContent:"center",marginTop:16}}>
          <button
            type="button"
            className="btn secondary"
            disabled={loading}
            onClick={() => void loadQuestions(nextOffset)}
          >
            {loading ? "Loading more questions..." : "Load more questions"}
          </button>
        </div>
      )}

      {questions.length > 0 && !loading && !error && (
        <p className="muted" role="status" style={{textAlign:"center",marginTop:16}}>
          Showing {questions.length} of {total} matching questions.
        </p>
      )}
    </div>
  );
}
