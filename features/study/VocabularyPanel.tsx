"use client";

import { useState, type FormEvent } from "react";
import { BookOpen, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Empty, SectionHeading } from "@/components/ui/StudioUI";
import type { Data } from "@/lib/domain/types";
import {
  MAX_VOCABULARY_CARDS,
  addStarterVocabulary,
  createVocabularyCard,
  dueVocabularyCards,
  reviewVocabularyCard,
  todayVocabularyKey,
  type ReviewRating,
  type VocabularyCard,
} from "@/lib/domain/vocabulary";

type Props = {
  data: Data;
  onChange: (update: (previous: Data) => Data) => void;
  onToast: (message: string, error?: boolean) => void;
};

export function VocabularyPanel({ data, onChange, onToast }: Props) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [view, setView] = useState<"due" | "all">("due");
  const [query, setQuery] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [definition, setDefinition] = useState("");
  const [example, setExample] = useState("");
  const cards = data.vocabulary ?? [];
  const today = todayVocabularyKey();
  const due = dueVocabularyCards(cards, today);
  const search = query.trim().toLocaleLowerCase();
  const visible = (view === "due" ? due : cards).filter((card) =>
    [card.term, card.definition, card.example].some((part) =>
      part.toLocaleLowerCase().includes(search),
    ),
  );
  const active = visible.find((card) => card.id === activeId) ?? visible[0];
  const completed = cards.filter((card) => card.reviews > 0).length;

  function createDeck() {
    try {
      const added = addStarterVocabulary(cards, today).length - cards.length;
      if (!added) {
        onToast("All starter words are already in your collection.");
        return;
      }
      onChange((previous) => ({
        ...previous,
        vocabulary: addStarterVocabulary(previous.vocabulary ?? [], today),
      }));
      setView("due");
      setActiveId(null);
      setFlipped(false);
      onToast(`Added ${added} SAT vocabulary cards. Cloud sync pending.`);
    } catch (error) {
      onToast((error as Error).message, true);
    }
  }

  function submitCard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      if (cards.length >= MAX_VOCABULARY_CARDS) {
        onToast("The collection is full (120 cards).", true);
        return;
      }
      const card = createVocabularyCard(
        term,
        definition,
        example,
        crypto.randomUUID(),
        today,
      );
      onChange((previous) => ({
        ...previous,
        vocabulary: [...(previous.vocabulary ?? []), card],
      }));
      setTerm("");
      setDefinition("");
      setExample("");
      setFormOpen(false);
      setQuery("");
      setView("due");
      setActiveId(card.id);
      setFlipped(false);
      onToast("Vocabulary card updated. Cloud sync pending.");
    } catch (error) {
      onToast((error as Error).message, true);
    }
  }

  function grade(card: VocabularyCard, rating: ReviewRating) {
    onChange((previous) => ({
      ...previous,
      vocabulary: (previous.vocabulary ?? []).map((item) =>
        item.id === card.id ? reviewVocabularyCard(item, rating, today) : item,
      ),
    }));
    setFlipped(false);
    setActiveId(null);
    onToast(rating === "again" ? "Card kept in today's review. Cloud sync pending." : "Next review scheduled. Cloud sync pending.");
  }

  function removeCard(card: VocabularyCard) {
    if (!window.confirm(`Remove "${card.term}" from your vocabulary collection?`))
      return;
    onChange((previous) => ({
      ...previous,
      vocabulary: (previous.vocabulary ?? []).filter((item) => item.id !== card.id),
    }));
    setActiveId(null);
    setFlipped(false);
    onToast("Vocabulary card removed. Cloud sync pending.");
  }

  return (
    <>
      <SectionHeading
        title="SAT Vocabulary"
        description="Build SAT vocabulary with flashcards and spaced reviews. Your cards and review history stay in your workspace."
        action={<span className="tag lime">{due.length} DUE TODAY</span>}
      />
      <div className="vocab-metrics" aria-label="Vocabulary statistics">
        <div className="card"><strong>{cards.length}</strong><span>Saved cards</span></div>
        <div className="card"><strong>{due.length}</strong><span>Ready to review</span></div>
        <div className="card"><strong>{completed}</strong><span>Practiced at least once</span></div>
      </div>

      <section className="card vocab-toolbar" aria-label="Vocabulary controls">
        <div className="vocab-controls">
          <div className="vocab-tab-group" aria-label="Review filter">
            <button className={`btn small ${view === "due" ? "primary" : "ghost"}`}
              aria-pressed={view === "due"}
              onClick={() => { setView("due"); setActiveId(null); setFlipped(false); }}>
              Due now
            </button>
            <button className={`btn small ${view === "all" ? "primary" : "ghost"}`}
              aria-pressed={view === "all"}
              onClick={() => { setView("all"); setActiveId(null); setFlipped(false); }}>
              All cards
            </button>
          </div>
          <button className="btn secondary small" onClick={createDeck} disabled={cards.length >= MAX_VOCABULARY_CARDS}>
            <BookOpen size={16} /> Add starter words
          </button>
          <button className="btn secondary small" onClick={() => setFormOpen((open) => !open)}
            aria-expanded={formOpen}>
            <Plus size={16} /> Make a card
          </button>
        </div>
        <label className="field">
          <span>Search your vocabulary</span>
          <input type="search" value={query} placeholder="Search by word or definition"
            onChange={(event) => { setQuery(event.target.value); setActiveId(null); setFlipped(false); }} />
        </label>
        {formOpen && (
          <form className="vocab-new-card" onSubmit={submitCard}>
            <label className="field"><span>Word or phrase</span>
              <input required maxLength={70} value={term} onChange={(event) => setTerm(event.target.value)} />
            </label>
            <label className="field"><span>Definition (write it in your own words)</span>
              <textarea required maxLength={350} value={definition}
                onChange={(event) => setDefinition(event.target.value)} />
            </label>
            <label className="field"><span>Example sentence (optional)</span>
              <textarea maxLength={300} value={example} onChange={(event) => setExample(event.target.value)} />
            </label>
            <button type="submit" className="btn primary">Save vocabulary card</button>
          </form>
        )}
      </section>

      {!active ? (
        <section className="card">
          <Empty
            title={cards.length === 0 ? "Start your vocabulary collection" :
              due.length === 0 && view === "due" ? "All caught up for today" : "No matching cards"}
            detail={cards.length === 0
              ? "Add the starter deck or create a word card of your own."
              : due.length === 0 && view === "due"
                ? "Your next review date is saved on each card. Select All cards to practice more."
                : "Try another search or review filter."}
          />
        </section>
      ) : (
        <section className="card vocab-session" aria-label="Flashcard review">
          <div className="vocab-session-top">
            <span className="tag">{active.source === "starter" ? "SAT STARTER" : "YOUR CARD"}</span>
            <span className="muted">Due: {active.dueOn}</span>
          </div>
          <button type="button" className="vocab-flashcard" aria-live="polite"
            onClick={() => setFlipped((value) => !value)}
            aria-label={flipped ? "Showing definition. Click to show the word." : "Showing word. Click to reveal definition."}>
            {flipped ? (
              <div>
                <span className="vocab-side-label">DEFINITION</span>
                <strong>{active.definition}</strong>
                {active.example && <p>{active.example}</p>}
              </div>
            ) : (
              <div>
                <span className="vocab-side-label">WORD</span>
                <strong>{active.term}</strong>
                <p>Think of the definition, then select the card to reveal it.</p>
              </div>
            )}
            <span className="vocab-flip-hint"><RotateCcw size={15} /> Flip card</span>
          </button>
          {flipped ? (
            <div className="vocab-ratings" aria-label="How well did you remember?">
              <p className="muted">How well did you remember this word?</p>
              <div className="vocab-rate-actions">
                {(["again", "hard", "good", "easy"] as const).map((rating) => (
                  <button type="button" key={rating} className="btn secondary"
                    onClick={() => grade(active, rating)}>
                    {rating === "again" ? "Again" : rating === "hard" ? "Hard" :
                      rating === "good" ? "Good" : "Easy"}
                  </button>
                ))}
              </div>
            </div>
          ) : <p className="muted">Reveal the definition before rating your recall.</p>}
          <div className="vocab-session-bottom">
            <span className="muted">{visible.length} card{visible.length === 1 ? "" : "s"} in this view</span>
            <div className="vocab-pagination">
              <button type="button" className="btn ghost small"
                onClick={() => { const i = visible.findIndex((card) => card.id === active.id);
                  setActiveId(visible[(i - 1 + visible.length) % visible.length].id); setFlipped(false); }}>
                Previous
              </button>
              <button type="button" className="btn ghost small"
                onClick={() => { const i = visible.findIndex((card) => card.id === active.id);
                  setActiveId(visible[(i + 1) % visible.length].id); setFlipped(false); }}>
                Next
              </button>
              <button type="button" className="btn ghost small" aria-label={`Remove ${active.term}`}
                onClick={() => removeCard(active)}><Trash2 size={15} /> Remove</button>
            </div>
          </div>
        </section>
      )}
      <p className="muted vocab-disclaimer">
        Review scheduling uses a simple study heuristic, not a validated memory assessment.
        Ratings are self-reported; they do not change SAT exam scores.
      </p>
    </>
  );
}
