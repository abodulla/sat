"use client";
import { Head, Note } from "@/features/academy/shared";
import { request as api } from "@/lib/client/api";
import type { Data } from "@/lib/core";
import { Sparkles } from "lucide-react";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
export function TutorPanel({
  data,
  initialQuestion,
}: {
  data: Data;
  initialQuestion?: string | null;
}) {
  const reviews = data.practices.flatMap((p) => p.review ?? []).slice(0, 100);
  const [qId, setQId] = useState(initialQuestion || reviews[0]?.id || "");
  useEffect(() => {
    if (initialQuestion) setQId(initialQuestion);
  }, [initialQuestion]);
  const [message, setMessage] = useState(
    "Can you explain the reasoning behind this question?",
  );
  const [answer, setAnswer] = useState("");
  const [mode, setMode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selected = reviews.find((r) => r.id === qId);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!qId) {
      setError(
        "Complete a practice session first to unlock question-specific tutoring.",
      );
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ mode: "ai" | "guided"; message: string }>(
        "/api/tutor",
        "POST",
        { questionId: qId, message, attempted: true },
      );
      setAnswer(res.message);
      setMode(res.mode);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Head
        title="SAT Tutor"
        description="Ask about a question you've worked on, examine your reasoning, and learn from mistakes."
      />
      <section className="card academy-tutor">
        <div className="card-title">
          <h3>One question at a time</h3>
          <span className="tag">GUIDED / AI WHEN CONFIGURED</span>
        </div>
        {reviews.length === 0 ? (
          <Note>
            Complete any Practice Lab session first. Your tutor will then let
            you review the questions and their explanations.
          </Note>
        ) : (
          <>
            <label className="field">
              <span>Choose a completed question</span>
              <select
                value={qId}
                onChange={(e) => {
                  setQId(e.target.value);
                  setAnswer("");
                }}
              >
                {reviews.map((r, i) => (
                  <option key={`${r.id}-${i}`} value={r.id}>
                    {r.category} · {r.prompt.slice(0, 70)}…
                  </option>
                ))}
              </select>
            </label>
            {selected && (
              <div className="academy-question">
                <span className="tag">{selected.category}</span>
                <h3>{selected.prompt}</h3>
                <p className="muted">{selected.explanation}</p>
              </div>
            )}
            <form onSubmit={send}>
              <label className="field">
                <span>What would you like to understand?</span>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                />
              </label>
              <button
                className="btn primary"
                disabled={busy || message.trim().length < 2}
                style={{ marginTop: 14 }}
              >
                <Sparkles size={16} />
                {busy ? "Thinking…" : "Get an explanation"}
              </button>
            </form>
            {error && (
              <p className="academy-error" role="alert">
                {error}
              </p>
            )}
            {answer && (
              <div className="academy-tutor-reply">
                <span className="tag">
                  {mode === "ai"
                    ? "AI-generated explanation"
                    : "Guided explanation (no AI key configured)"}
                </span>
                <p>{answer}</p>
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}
