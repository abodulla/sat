"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Filter,
  Layers,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
} from "lucide-react";
import type { PublicQuestion } from "@/lib/questions";
import { RW_CATEGORIES, MATH_CATEGORIES, type ReviewItem } from "@/lib/core";
import { Badge } from "@/components/atoms/Badge";
import type { Page, PracticeSetup } from "@/features/studio/model";

type Props = {
  savedQuestionIds?: string[];
  onBookmark?: (review: ReviewItem) => void;
  onFocusPractice: (
    category: string, count: number, freshOnly: boolean,
    filters: Pick<PracticeSetup, "section" | "difficulty">,
  ) => void;
  onNavigate: (page: Page) => void;
};

export function QuestionBankView({
  savedQuestionIds = [],
  onBookmark,
  onFocusPractice,
  onNavigate,
}: Props) {
  const [sectionFilter, setSectionFilter] = useState<PracticeSetup["section"]>(
    "all",
  );
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [difficultyFilter, setDifficultyFilter] = useState<PracticeSetup["difficulty"]>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [questions, setQuestions] = useState<PublicQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [explanations, setExplanations] = useState<
    Record<string, { correct: number; explanation: string }>
  >({});
  const [loadingExplId, setLoadingExplId] = useState<string | null>(null);

  const availableCategories = useMemo(() => {
    if (sectionFilter === "rw") return RW_CATEGORIES;
    if (sectionFilter === "math") return MATH_CATEGORIES;
    return [...RW_CATEGORIES, ...MATH_CATEGORIES];
  }, [sectionFilter]);

  const [hasMore, setHasMore] = useState(true);
  const requestSequence = useRef(0);

  const loadQuestions = useCallback(async (
    append = false,
    excludedIds: string[] = [],
  ) => {
    const requestId = ++requestSequence.current;
    setLoading(true);
    setError("");
    if (!append) {
      setQuestions([]);
      setHasMore(true);
    }
    const params = new URLSearchParams();
    params.set("section", sectionFilter);
    params.set("category", categoryFilter);
    params.set("difficulty", difficultyFilter);
    params.set("count", "27");
    if (append && excludedIds.length) {
      params.set("exclude", excludedIds.join(","));
      params.set("freshOnly", "1");
    }

    try {
      const res = await fetch(`/api/questions?${params.toString()}`);
      if (!res.ok) throw new Error("Could not load question bank.");
      const data = await res.json();
      if (requestId !== requestSequence.current) return;
      const incoming: PublicQuestion[] = Array.isArray(data.questions)
        ? data.questions : [];
      setQuestions(current => append ? [...current, ...incoming] : incoming);
      setHasMore(incoming.length === 27);
    } catch (err) {
      if (requestId === requestSequence.current) {
        setError(
          err instanceof Error ? err.message : "Error fetching questions.",
        );
      }
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, [sectionFilter, categoryFilter, difficultyFilter]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const filteredQuestions = useMemo(() => {
    if (!searchQuery.trim()) return questions;
    const query = searchQuery.toLowerCase();
    return questions.filter((q) => {
      const matchesPrompt = q.prompt.toLowerCase().includes(query);
      const matchesCategory = q.category.toLowerCase().includes(query);
      const matchesOptions = q.options?.some((opt) =>
        opt.toLowerCase().includes(query),
      );
      return matchesPrompt || matchesCategory || matchesOptions;
    });
  }, [questions, searchQuery]);

  const revealExplanation = async (q: PublicQuestion) => {
    if (explanations[q.id]) {
      // Toggle visibility
      setExpandedId(expandedId === q.id ? null : q.id);
      return;
    }

    setLoadingExplId(q.id);
    try {
      const res = await fetch("/api/practice/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: { [q.id]: 0 } }),
      });
      const data = await res.json();
      const reviewItem = data.review?.[0];
      if (reviewItem) {
        setExplanations((prev) => ({
          ...prev,
          [q.id]: {
            correct: reviewItem.correct,
            explanation:
              reviewItem.explanation ||
              "Explanation available from the question bank.",
          },
        }));
        setExpandedId(q.id);
      }
    } catch {
      // ignore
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

  return (
    <div
      className="dash-page role-operation-page question-bank-page"
      style={{ maxWidth: 1100, margin: "0 auto" }}
    >
      <header className="role-operation-header">
        <div>
          <h2>Question Bank Explorer</h2>
          <p>
            Filter questions, search the loaded results or use the filters to set up a practice session.
          </p>
        </div>
        <div className="question-bank-actions">
          <button
            type="button"
            className="btn secondary"
            onClick={() => void loadQuestions()}
            disabled={loading}
          >
            <RefreshCw size={15} /> Refresh
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() =>
              onFocusPractice(categoryFilter, 8, false, {
                section: sectionFilter,
                difficulty: difficultyFilter,
              })
            }
          >
            <Play size={15} /> Practice with these filters
          </button>
        </div>
      </header>

      {/* KPI stats */}
      <div className="role-operation-metrics">
        <div className="card">
          <span>
            <Layers size={15} /> Loaded questions
          </span>
          <strong>{questions.length}</strong>
        </div>
        <div className="card">
          <span>
            <Filter size={15} /> Matching search
          </span>
          <strong>{filteredQuestions.length}</strong>
        </div>
        <div className="card">
          <span>
            <Bookmark size={15} /> Saved in notebook
          </span>
          <strong>{savedQuestionIds.length}</strong>
        </div>
      </div>

      {/* Filters */}
      <div className="card question-bank-filters">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            alignItems: "center",
            marginBottom: 14,
          }}
        >
          <div style={{ position: "relative", flex: "1 1 260px" }}>
            <Search
              size={16}
              style={{
                position: "absolute",
                left: 12,
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--muted)",
              }}
            />
            <input
              type="search"
              aria-label="Search loaded questions"
              placeholder="Search loaded questions"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ width: "100%", paddingLeft: 36 }}
            />
          </div>

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button
              type="button"
              className={`btn small ${sectionFilter === "all" ? "primary" : "secondary"}`}
              onClick={() => {
                setSectionFilter("all");
                setCategoryFilter("all");
              }}
            >
              All Sections
            </button>
            <button
              type="button"
              className={`btn small ${sectionFilter === "rw" ? "primary" : "secondary"}`}
              onClick={() => {
                setSectionFilter("rw");
                setCategoryFilter("all");
              }}
            >
              Reading & Writing
            </button>
            <button
              type="button"
              className={`btn small ${sectionFilter === "math" ? "primary" : "secondary"}`}
              onClick={() => {
                setSectionFilter("math");
                setCategoryFilter("all");
              }}
            >
              Math
            </button>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            alignItems: "center",
          }}
        >
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: "0.85rem",
            }}
          >
            <span style={{ color: "var(--muted)" }}>Category:</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              style={{ padding: "5px 10px", borderRadius: 8 }}
            >
              <option value="all">
                All Categories ({availableCategories.length})
              </option>
              {availableCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: "0.85rem",
            }}
          >
            <span style={{ color: "var(--muted)" }}>Difficulty:</span>
            <select
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value as PracticeSetup["difficulty"])}
              style={{ padding: "5px 10px", borderRadius: 8 }}
            >
              <option value="all">All Difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </label>

          {(searchQuery ||
            sectionFilter !== "all" ||
            categoryFilter !== "all" ||
            difficultyFilter !== "all") && (
            <button
              type="button"
              className="btn ghost small"
              onClick={() => {
                setSearchQuery("");
                setSectionFilter("all");
                setCategoryFilter("all");
                setDifficultyFilter("all");
              }}
            >
              Reset filters
            </button>
          )}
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
          {error}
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
          {filteredQuestions.length === 0 ? (
            <div
              className="card role-operation-empty"
              style={{ textAlign: "center", padding: 40 }}
            >
              <Layers
                size={32}
                style={{ color: "var(--muted)", margin: "0 auto 12px" }}
              />
              <h3>No matching questions</h3>
              <p>
                Try adjusting your search query or selecting a different
                category.
              </p>
            </div>
          ) : (
            filteredQuestions.map((q, index) => {
              const isRevealed = Boolean(explanations[q.id]);
              const isExpanded = expandedId === q.id;
              const isSaved = savedQuestionIds.includes(q.id);
              const expl = explanations[q.id];

              return (
                <article
                  key={q.id}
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
                            section: q.section === "rw" ? "rw" : "math",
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
                      disabled={loadingExplId === q.id}
                      onClick={() => revealExplanation(q)}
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

                    <span
                      style={{ fontSize: "0.8rem", color: "var(--v2-muted)" }}
                    >
                      ID: {q.id}
                    </span>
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
            })
          )}
        </div>
      )}

      {questions.length > 0 && hasMore && (
        <div style={{display:"flex",justifyContent:"center",marginTop:16}}>
          <button
            type="button"
            className="btn secondary"
            disabled={loading}
            onClick={() => void loadQuestions(true, questions.map(question => question.id))}
          >
            {loading ? "Loading more questions..." : "Load more questions"}
          </button>
        </div>
      )}

      {questions.length > 0 && !hasMore && (
        <p className="muted" role="status" style={{textAlign:"center",marginTop:16}}>
          All matching questions are loaded.
        </p>
      )}
    </div>
  );
}
