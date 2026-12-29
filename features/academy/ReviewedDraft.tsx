"use client";
import { useEffect, useRef, useState } from "react";
import {
  teachingTopics,
  teachingDrafts,
  type DraftKind,
} from "@/lib/domain/assistant";
import { request } from "@/lib/client/api";
type Props = {
  accountId: string;
  kind: DraftKind;
  subject?: string;
  edit?: { text: string | null; change: (text: string) => void };
  evidence?: { classroom: string; source: string; topic: string };
};
const notices = {
  lesson:
    "Choose a task and topic. Only the topic and type of draft go to the provider. A successful response uses your tutoring allowance.",
  family:
    "Only shared study and score totals for this learner go to the provider. Names and personal notes are excluded.",
  rooms:
    "Only room capacities, accessibility and counts of reservations go to the provider.",
  case: "Only the assigned case category, workflow steps and review rule go to the provider. Report text stays private.",
  quality:
    "Only aggregate case counts and token totals from the last seven complete UTC days go to the provider. Prices and spending stay private.",
};

export function ReviewedDraft(props: Props) {
  return (
    <DraftEditor
      key={JSON.stringify([
        props.accountId,
        props.kind,
        props.subject,
        props.evidence?.source,
      ])}
      {...props}
    />
  );
}

function DraftEditor({ accountId, kind, subject, evidence, edit }: Props) {
  const [pending, setPending] = useState(false),
    [localDraft, setLocalDraft] = useState<string | null>(null),
    [error, setError] = useState("");
  const draft = edit?.text ?? localDraft;
  const setDraft = edit?.change ?? setLocalDraft;
  const [action, select] = useState<string>(kind),
    [topic, choose] = useState<string>(teachingTopics[0]);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function run() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    setError("");
    try {
      const result = await request<{ draft: string }>(
        "/api/assistant",
        "POST",
        {
          kind: action,
          confirmed: true,
          subject,
          ...(evidence
            ? { classroom: evidence.classroom, source: evidence.source }
            : { topic }),

          requestId: crypto.randomUUID(),
        },
        {
          accountId,
          fetcher: (url, init) =>
            fetch(url, {
              ...init,
              signal: AbortSignal.any([
                controller.signal,
                AbortSignal.timeout(25000),
              ]),
            }),
        },
      );
      if (!controller.signal.aborted) setDraft(result.draft);
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(
        (e as Error).name === "TimeoutError"
          ? "The draft took too long. Continue manually or try again."
          : (e as Error).message,
      );
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }
  return (
    <details
      className="card"
      style={{ marginBlock: 12, overflowWrap: "anywhere" }}
    >
      <summary style={{ cursor: "pointer" }}>
        AI draft for review ·{" "}
        {evidence
          ? "Class warm-up"
          : kind === "lesson"
            ? "Teaching materials"
            : kind === "family"
              ? "Study summary"
              : kind === "rooms"
                ? "Scheduling suggestions"
                : kind === "case"
                  ? "Case workflow"
                  : "Service quality"}
      </summary>
      <p>
        {evidence
          ? `Generate a short lesson on ${evidence.topic}. Only the topic and aggregate correct and response counts go to the provider. This uses your tutoring allowance.`
          : (notices[kind as keyof typeof notices] ?? notices.lesson)}{" "}
        Review and edit the result before using it. Nothing is sent to another
        user or applied automatically.
      </p>
      {kind === "lesson" && !evidence && (
        <div className="form-grid">
          <label>
            Draft type
            <select
              disabled={pending}
              value={action}
              onChange={(e) => {
                select(e.target.value);
                setLocalDraft(null);
              }}
            >
              {teachingDrafts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label>
            Teaching topic
            <select
              disabled={pending}
              value={topic}
              onChange={(e) => {
                choose(e.target.value);
                setLocalDraft(null);
              }}
            >
              {teachingTopics.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <button
        type="button"
        className="btn secondary"
        disabled={pending}
        onClick={() => void run()}
      >
        {pending ? "Preparing…" : "Confirm and generate"}
      </button>
      {error && <p role="alert">{error}</p>}
      {draft !== null && (
        <label className="field">
          Editable draft
          <textarea
            dir="auto"
            rows={8}
            disabled={pending}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
        </label>
      )}
    </details>
  );
}
