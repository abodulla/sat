"use client";

import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type ComponentProps,
} from "react";
import { useStudyPlanAccess } from "@/features/academy/StudyFeatureAccess";
import { ReviewedDraft } from "@/features/academy/ReviewedDraft";
import { useTabDraft } from "@/features/studio/useTabDraft";
import { useTutorChat } from "@/features/academy/useTutorChat";
import { matchOverviewPrompt } from "@/lib/domain/overview";
import {
  restrictedStudyRequest,
  studyRestriction,
} from "@/lib/domain/study-safety";
import "../overview.css";

export const OverviewAI = createContext(false);
type Action = { label: string; onClick: () => void };
type Guide = {
  scope: string;
  insight: string;
  action: Action;
  prompts: { label: string; answer: string; action?: Action }[];
  draft?: Omit<ComponentProps<typeof ReviewedDraft>, "edit"> | null;
  tutorAccount?: string | null;
};

export function Overview({
  assistant,
  children,
}: {
  assistant: Guide;
  children: ReactNode;
}) {
  const ai = useContext(OverviewAI);
  return (
    <div className="ov-layout" data-assistant={ai || undefined}>
      <div className="ov-body">{children}</div>
      <Assistant key={assistant.scope} guide={assistant} active={ai} />
    </div>
  );
}

export function Assistant({ guide, active, internal = false }: { guide: Guide; active: boolean; internal?: boolean }) {
  const [collapsed, setCollapsed] = useState(false);
  const wide = internal ? "(min-width: 1180px)" : "(min-width: 980px)";
  const [topics, showTopics] = useState(true);
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [choice, setChoice] = useState<number | null>(null);
  // Only the learner's own unfinished question may survive a reload. Never
  // serialize a selected learner, permission scope, staff draft or response.
  const pending = useTabDraft<string>(
    guide.tutorAccount ? "overview-question" : "",
  );
  const [initial] = useState(() => pending.read());
  const tutor = useTutorChat(
    "study",
    undefined,
    guide.tutorAccount,
    typeof initial === "string" ? initial.slice(0, 1500) : "",
  );
  useEffect(() => {
    pending.write(tutor.draft || undefined);
  }, [pending, tutor.draft]);
  const { access, error, retry } = useStudyPlanAccess(
    active ? (guide.tutorAccount ?? null) : null,
  );
  const live = Boolean(
    guide.tutorAccount &&
    access &&
    access.features.tutor > 0 &&
    access.usage?.tutor?.remaining !== 0,
  );
  const prompt = choice !== null ? guide.prompts[choice] : undefined;
  const response = choice === null ? tutor.messages.at(-1) : undefined;
  const action = prompt?.action ?? guide.action;
  function toggle() {
    const desktop = matchMedia(wide).matches;
    const closing = desktop ? !collapsed : open;
    if (desktop) setCollapsed(closing);
    else setOpen(!closing);
    requestAnimationFrame(() => (closing ? trigger : panel).current?.focus());
  }
  function submit() {
    const text = tutor.draft.trim();
    if (text.length < 2 || tutor.busy) return;
    if (restrictedStudyRequest(text, [])) {
      setChoice(-2);
      return;
    }
    if (live) {
      setChoice(null);
      void tutor.send();
    } else {
      setChoice(matchOverviewPrompt(text, guide.prompts));
      tutor.setDraft("");
    }
  }
  // Keep a reviewed edit across mode changes. The keyed scope above
  // discards it on a learner, grant, branch or evidence change.
  const [reviewText, setReviewText] = useState<string | null>(null);
  useEffect(() => {
    const desktop = matchMedia(wide);
    function resize() {
      if (desktop.matches) {
        setOpen(false);
        setCollapsed(false);
        if (document.activeElement === trigger.current) panel.current?.focus();
      } else if (panel.current?.contains(document.activeElement)) {
        setOpen(true);
      }
    }
    desktop.addEventListener("change", resize);
    return () => desktop.removeEventListener("change", resize);
  }, [wide]);
  if (!active) return null;
  return (
    <div
      className="ov-helper"
      data-open={open || undefined}
      data-collapsed={collapsed || undefined}
      onKeyDown={(e) => {
        if ((open || (internal && !collapsed && matchMedia(wide).matches)) && e.key === "Escape") {
          e.preventDefault();
          toggle();
        }
      }}
    >
      <button
        ref={trigger}
        className="ov-toggle"
        type="button"
        onClick={toggle}
        aria-controls="overview-assistant"
        aria-expanded={open}
        title="Studio Assistant"
      >
        <Sparkles size={17} aria-hidden /> <span>Studio Assistant</span>
        {open ? (
          <X size={18} aria-hidden />
        ) : (
          <ArrowRight size={18} aria-hidden />
        )}
      </button>
      <aside
        ref={panel}
        id="overview-assistant"
        tabIndex={-1}
        aria-label="Studio Assistant"
      >
        <header>
          <span>
            <Sparkles size={26} aria-hidden />
          </span>
          <h2>Studio Assistant</h2>
          <button
            className="ov-close"
            aria-label="Close assistant"
            type="button"
            onClick={toggle}
          >
            <X size={18} />
          </button>
        </header>
        <div className="ov-insight">
          <span className="ov-kicker">Suggested next step</span>
          <p>{guide.insight}</p>
          <button type="button" onClick={guide.action.onClick}>
            {guide.action.label} <ArrowRight size={16} />
          </button>
        </div>
        <button
          type="button"
          className="ov-topic-toggle"
          aria-controls="overview-topics"
          aria-expanded={topics}
          onClick={() => showTopics(!topics)}
        >
          Suggested questions <ChevronDown size={16} aria-hidden />
        </button>
        <div className="ov-prompts" id="overview-topics">
          {guide.prompts.map(({ label }, i) => (
            <button
              type="button"
              key={label}
              disabled={tutor.busy}
              aria-pressed={choice === i}
              onClick={() => setChoice(i)}
            >
              {label} <ArrowUpRight size={15} aria-hidden />
            </button>
          ))}
        </div>
        <div aria-live="polite" className="ov-answer">
          {choice !== null && (
            <>
              <small>Workspace guidance</small>
              <p>
                {prompt?.answer ??
                  (choice === -2
                    ? studyRestriction
                    : "I can help with the topics above. Choose one to see the next step.")}
              </p>
              {prompt?.action && (
                <button type="button" onClick={action.onClick}>
                  {action.label} <ArrowRight size={15} />
                </button>
              )}
            </>
          )}
          {tutor.busy ? (
            <p>Checking your question…</p>
          ) : (
            response?.role === "assistant" && (
              <>
                <small>
                  {response.mode === "ai"
                    ? "AI Study Tutor"
                    : "Guided response · Live AI unavailable"}
                </small>
                <p>{response.content}</p>
              </>
            )
          )}
          {tutor.error && <p role="alert">{tutor.error}</p>}
          {error && (
            <p role="alert">
              {error}{" "}
              <button type="button" onClick={retry}>
                Retry access
              </button>
            </p>
          )}
        </div>
        {guide.draft && (
          <ReviewedDraft
            {...guide.draft}
            edit={{ text: reviewText, change: setReviewText }}
          />
        )}
        {guide.tutorAccount && access && !live && (
          <p role="status">
            Live tutoring is unavailable on your current allowance. You can
            still check your study plan and mistake log.
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label htmlFor="overview-question">
            {live
              ? "Ask the AI Study Tutor"
              : "Ask about this page · Local guidance"}
          </label>
          <div>
            <input
              id="overview-question"
              type="text"
              value={tutor.draft}
              autoComplete="off"
              maxLength={1500}
              disabled={tutor.busy}
              onChange={(e) => tutor.setDraft(e.target.value)}
              placeholder={live ? "Ask a study question" : "Ask Studio"}
            />
            <button
              type="submit"
              disabled={tutor.busy || tutor.draft.trim().length < 2}
              aria-label={live ? "Send to AI Study Tutor" : "Find guidance"}
            >
              <Send size={18} />
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
