"use client";
import { StudentMatching } from "./StudentMatching";
import { TutorInput } from "./TutorInput";
import { FirstMistake } from "./FirstMistake";
import { Head, Note } from "@/features/academy/shared";
import type { Data } from "@/lib/core";
import {
  savedTutorReviews,
  type TutorContext,
} from "@/lib/server/tutor-guidance";
import { MessageCircle, Send, Sparkles, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useTutorChat } from "./useTutorChat";

const CONTEXTS: {
  id: TutorContext;
  label: string;
  description: string;
  prompts: string[];
}[] = [
  {
    id: "study",
    label: "SAT study",
    description: "Understand a concept or work through your reasoning.",
    prompts: [
      "How do I choose a method for an algebra question?",
      "How can I find evidence for a reading answer?",
      "Explain semicolons with a simple example.",
    ],
  },
  {
    id: "studio",
    label: "Studio help",
    description: "Get help using your workspace, study tools, and classrooms.",
    prompts: [
      "How do I join a classroom and get approved?",
      "How do I make a study plan and set a daily goal?",
      "How can I back up my progress?",
    ],
  },
  {
    id: "methodology",
    label: "Methodology",
    description:
      "Learn how active recall, spaced review, and error analysis help.",
    prompts: [
      "Why is active recall better than rereading?",
      "How should I review a mistake?",
      "How can I improve timing without rushing?",
    ],
  },
];

export function TutorPanel({
  data,
  accountId,
  accessNotice,
  student,
  initialQuestion,initialDraft,
  initialContext = "study",
}: {
  data: Data;
  accountId?: string | null;
  student?: boolean;
  accessNotice?: ReactNode;
  initialDraft?:string;
  initialQuestion?: string | null;
  initialContext?: TutorContext;
}) {
  const chat = useTutorChat(initialContext, initialQuestion, accountId, initialDraft);
  const reviews = useMemo(() => savedTutorReviews(data), [data]);
  const selected = reviews.find((review) => review.id === chat.questionId);
  const context = CONTEXTS.find((item) => item.id === chat.context)!;
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!chat.messages.length) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    end.current?.scrollIntoView({ behavior: reduceMotion ? "instant" : "smooth", block: "nearest" });
  }, [chat.messages.length]);

  return (
    <>
      <Head
        title="Ask the AI Study Tutor"
        description="Ask about SAT skills, study habits or your account. AI replies depend on service availability."
      />
      {accessNotice}
      {student && accountId && (data.activeExam
        ? <p role="status">Finish your exam to use handwriting review, voice tutoring and matching.</p>
        : <StudentMatching accountId={accountId} />)}
      <section className="card tutor-chat">
        <div className="card-title">
          <h3>
            <MessageCircle size={19} aria-hidden="true" /> Choose a topic
          </h3>
          <button
            type="button"
            className="btn ghost small"
            onClick={chat.clear}
            disabled={chat.busy || chat.messages.length === 0}
          >
            <RotateCcw size={14} /> New chat
          </button>
        </div>
        <div className="tutor-contexts" aria-label="Tutor topic">
          {CONTEXTS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`filter-btn ${chat.context === item.id ? "selected" : ""}`}
              aria-pressed={chat.context === item.id}
              disabled={chat.busy}
              onClick={() => chat.chooseContext(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="muted">{context.description}</p>
        {chat.context === "study" && (
          <label className="field tutor-question-select">
            <span>Question context (optional)</span>
            <select
              value={chat.questionId}
              disabled={chat.busy}
              onChange={(event) => chat.chooseQuestion(event.target.value)}
            >
              <option value="">General question — no practice needed</option>
              {initialQuestion &&
                !reviews.some((review) => review.id === initialQuestion) && (
                  <option value={initialQuestion}>
                    Selected practice question
                  </option>
                )}
              {reviews.map((review) => (
                <option key={review.id} value={review.id}>
                  {review.category} · {review.prompt.slice(0, 70)}
                </option>
              ))}
            </select>
          </label>
        )}
        {chat.context === "study" && selected && (
          <details className="tutor-selected-question">
            <summary>Review your selected question</summary>
            <div className="academy-question">
              <span className="tag">{selected.category}</span>
              {selected.passage && <p className="muted">{selected.passage}</p>}
              <h4>{selected.prompt}</h4>
              <p>{selected.explanation}</p>
            </div>
          </details>
        )}
        {chat.context === "study" && <details key={chat.questionId} open={Boolean(chat.questionId)}
          className="tutor-selected-question" aria-label="Guided learning actions">
          <summary>{chat.questionId ? "Learn from this question" : "Choose a tutoring prompt"}</summary>
          <p className="muted">Choose a step to start a draft. Explain how you chose your answer so the tutor can check your reasoning.</p>
          <div className="tutor-suggestions">
            {[
              {label:"Find my misconception", prompt:"Help me diagnose my mistake. Ask why I chose my answer, identify a possible misconception, and then teach the missing rule."},
              {label:"Give a hint", prompt:"Give me one hint toward this question without revealing an ungraded answer."},
              {label:"Explain the rule", prompt:"Teach the key rule behind this skill with a short original example."},
              {label:"Check understanding", prompt:"Ask me a new short original question on this skill and wait for my reasoning before giving feedback."}
            ].map(action=><button key={action.label} type="button"
              className="tutor-suggestion"
              disabled={chat.busy}
              onClick={()=>chat.setDraft(action.prompt+(selected ? " My current review topic is "+selected.category+"." : ""))}>
                {action.label}
              </button>)}
          </div>
          {selected && data.mistakeReasons?.[selected.id] && data.mistakeReasons[selected.id] !== "unknown" &&
            <p className="muted">Your own mistake label: <strong>{data.mistakeReasons[selected.id]}</strong>. You can discuss or revise this interpretation.</p>}
        </details>}
        {chat.context==="study" && <FirstMistake draft={chat.setDraft}/>}
        <div
          className="tutor-conversation"
          role="log"
          aria-label="Tutor conversation"
          aria-live="polite"
          aria-relevant="additions text"
        >
          {chat.messages.map((message) => (
            <article
              key={message.id}
              className={`tutor-message ${message.role}`}
            >
              <div className="tutor-message-label">
                {message.role === "user"
                  ? "You"
                  : message.mode === "ai"
                    ? "AI tutor"
                    : "Guided help"}
              </div>
              {message.role === "assistant" && message.mode === "guided" && (
                <span className="tutor-mode-note">
                  {message.reason === "provider-unavailable"
                    ? "AI is temporarily unavailable; this reply uses built-in guidance."
                    : message.reason === "learner-account-required"
                      ? "AI tutoring is available in student and instructor workspaces."
                      : message.reason === "plan-limit"
                        ? "Your live AI tutor limit is reached. Built-in guidance is still available."
                        : message.reason === "plan-required"
                          ? "Your plan includes built-in guidance. View Plans & Billing for live AI tutor access."
                          : "Built-in guidance · AI is not connected."}
                </span>
              )}
              <p>{message.content}</p>
            </article>
          ))}
          {chat.busy && (
            <p className="tutor-thinking" role="status">
              Preparing a helpful reply…
            </p>
          )}
          <div ref={end} />
        </div>
        {chat.error && (
          <p className="academy-error" role="alert">
            {chat.error}
          </p>
        )}
        {student && accountId && !data.activeExam && chat.context==="study" && (
          <TutorInput accountId={accountId} draft={chat.draft} setDraft={chat.setDraft} disabled={chat.busy}/>
        )}
        <form
          className="tutor-composer"
          onSubmit={(event) => {
            event.preventDefault();
            void chat.send();
          }}
        >
          <label className="field">
            <span>What would you like to understand?</span>
            <textarea
              rows={3}
              value={chat.draft}
              onChange={(event) => chat.setDraft(event.target.value)}
              minLength={2}
              maxLength={1500}
              required
              disabled={chat.busy}
              placeholder="For example: I understand the formula, but why do we use it here?"
            />
          </label>
          <div className="tutor-composer-actions">
            <small className="muted">{chat.draft.length}/1,500</small>
            <button
              type="submit"
              className="btn primary"
              disabled={chat.busy || chat.draft.trim().length < 2}
            >
              <Send size={16} />
              {chat.busy ? "Sending…" : "Send message"}
            </button>
          </div>
        </form>
        {chat.messages.length === 0 && (
          <div className="tutor-welcome">
            <Sparkles size={26} aria-hidden="true" />
            <h4>Start anywhere you feel stuck</h4>
            <p className="muted">
              Describe what you tried and the step that confused you. You can ask follow-up questions.
            </p>
            <div className="tutor-suggestions">
              {context.prompts.map((prompt) => (
                <button
                  type="button"
                  className="tutor-suggestion"
                  key={prompt}
                  onClick={() => void chat.send(prompt)}
                  disabled={chat.busy}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}
        <Note>
          If AI is unavailable, the tutor can offer built-in guidance. It cannot
          view private classroom files or perform account actions.
        </Note>
      </section>
    </>
  );
}
