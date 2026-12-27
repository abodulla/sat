"use client";

import { useState } from "react";
import { useScopedResource } from "@/features/connections/useScopedResource";
import { request } from "@/lib/client/api";
import type { workshop } from "@/lib/server/class-workshop";
import styles from "./TeachingEvidence.module.css";

type Props = {
  accountId: string;
  roomId: string;
  teacher?: boolean;
  questions?: boolean;
};
type Data = Awaited<ReturnType<typeof workshop>>;
type Action = (data: object, message: string) => Promise<boolean>;
const button = "btn secondary small";
export function ClassWorkshop(props: Props) {
  const [open, toggle] = useState(false);
  return (
    <details
      className={styles.panel}
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary>
        {props.questions
          ? "Anonymous class questions"
          : "Teaching assistant · lessons and quizzes"}
      </summary>
      {open && <WorkshopBody key={props.accountId + props.roomId} {...props} />}
    </details>
  );
}
function WorkshopBody(props: Props) {
  const { accountId, roomId, questions } = props;
  const { value, busy, error, update } = useScopedResource<Data>(
    accountId,
    "/api/classrooms/" +
      roomId +
      "/workshop" +
      (questions ? "?view=questions" : ""),
  );
  const [notice, tell] = useState("");
  const act: Action = async (input, message) => {
    tell("");
    const ok = await update(input);
    if (ok) tell(message);
    return ok;
  };
  return (
    <div className={styles.body} aria-busy={busy}>
      <div role="status">{busy ? "Saving…" : notice}</div>
      {error && <div role="alert">{error}</div>}
      <button
        className={button}
        type="button"
        disabled={busy}
        onClick={() => {
          tell("");
          void update();
        }}
      >
        {error ? "Retry" : "Refresh panel"}
      </button>
      {!value && !error && <p role="status">Checking classroom access…</p>}
      {value &&
        ("posts" in value ? (
          <Questions {...props} data={value} act={act} busy={busy} />
        ) : (
          <DraftEditor
            {...props}
            key={value.draft?.id ?? "new"}
            data={value}
            act={act}
            busy={busy}
          />
        ))}
    </div>
  );
}

type Controls = Props & { act: Action; busy: boolean };
function Questions({
  teacher,
  data,
  act,
  busy,
}: Controls & { data: Extract<Data, { posts: unknown }> }) {
  const [text, set] = useState("");
  const [reason, choose] = useState("spam");
  return (
    <>
      <p className={styles.explain}>
        Only approved members can read reviewed questions. Your classmates
        cannot see your name. Avoid identifying details, links and exam
        material. Questions are held for instructor review.
      </p>
      {teacher ? (
        <button
          type="button"
          disabled={busy}
          className={button}
          onClick={() =>
            void act(
              { action: data.paused ? "resume" : "pause" },
              data.paused ? "Review open for one hour." : "Questions paused.",
            )
          }
        >
          {data.paused ? "Open questions for one hour" : "Pause questions"}
        </button>
      ) : data.suspended ? (
        <p>Posting is suspended. You can appeal below.</p>
      ) : data.paused ? (
        <p>Questions are closed until the instructor opens review.</p>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await act(
                { action: "send", text, clientId: crypto.randomUUID() },
                "Sent for review.",
              )
            )
              set("");
          }}
        >
          <label>
            Your anonymous question
            <textarea
              required
              disabled={busy}
              maxLength={500}
              value={text}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <button className={button} disabled={busy || !text.trim()}>
            Submit question
          </button>
        </form>
      )}
      {!data.posts.length && <p>No questions to show.</p>}
      {!teacher && data.posts.some((p) => !p.mine) && (
        <label>
          Reason for reporting a question
          <select value={reason} onChange={(e) => choose(e.target.value)}>
            {[
              "spam",
              "harassment",
              "personal information",
              "unsafe content",
            ].map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
      )}
      {data.posts.map((p) => (
        <article key={p.id}>
          <strong>
            {teacher
              ? p.status
              : p.mine
                ? "Your question"
                : "Anonymous question"}
          </strong>
          <p>{p.text}</p>
          {p.reasons?.length ? <p>Reports · {p.reasons.join(", ")}</p> : null}
          {(teacher
            ? p.status === "approved"
              ? ["remove", "suspend"]
              : ["approve", "remove", "suspend"]
            : p.mine
              ? []
              : ["report", "block"]
          ).map((action) => (
            <button
              type="button"
              key={action}
              className={button}
              disabled={busy || data.paused}
              onClick={() =>
                void act(
                  { action, postId: p.id, reason },
                  action === "report"
                    ? "Reported for review."
                    : action === "block"
                      ? "Author blocked in this room."
                      : "Review saved.",
                )
              }
            >
              {
                (
                  {
                    approve: "Approve question",
                    remove: "Remove question",
                    suspend: "Suspend author",
                    report: "Report question",
                    block: "Block author",
                  } as Record<string, string>
                )[action]
              }
            </button>
          ))}
        </article>
      ))}
      {data.cases.map((c) => (
        <article key={c.id}>
          <p>
            {c.sanction === "suspend" ? "Suspension" : "Question removed"} ·{" "}
            {c.appeal ?? "No appeal"} · {c.at}
          </p>
          {"text" in c && <p>{String(c.text)}</p>}
          {(teacher ? ["grant", "uphold"] : c.appeal ? [] : ["appeal"]).map(
            (action) => (
              <button
                className={button}
                disabled={busy || (teacher && data.paused)}
                key={action}
                type="button"
                onClick={() =>
                  void act({ action, postId: c.id }, "Appeal updated.")
                }
              >
                {action === "grant"
                  ? "Grant appeal"
                  : action === "uphold"
                    ? "Uphold decision"
                    : "Appeal decision"}
              </button>
            ),
          )}
        </article>
      ))}
    </>
  );
}

function DraftEditor({
  accountId,
  roomId,
  data,
  act,
  busy,
}: Controls & { data: Extract<Data, { sources: unknown }> }) {
  const { sources, draft } = data;
  const [kind, select] = useState(draft?.kind ?? "lesson");
  const [source, choose] = useState(draft?.source ?? sources[0]?.source ?? "");
  const [text, set] = useState(draft?.text ?? "");
  const [pending, wait] = useState(false);
  const [failure, fail] = useState("");
  const row = sources.find((s) => s.source === source);
  const expected = draft?.id ?? null;
  const saved =
    draft &&
    draft.text === text &&
    draft.kind === kind &&
    draft.source === source;
  const locked = busy || pending;
  async function generate() {
    wait(true);
    fail("");
    try {
      const result = await request<{ draft: string }>(
        "/api/assistant",
        "POST",
        {
          kind,
          classroom: roomId,
          source,
          confirmed: true,
          requestId: crypto.randomUUID(),
        },
        { accountId, timeoutMs: 24000 },
      );
      set(result.draft);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <p className={styles.explain}>
        Only the selected skill and aggregate counts go to the AI provider. One
        generation uses tutor allowance. Review accuracy, privacy and rights
        before publishing. Sources stay private.
      </p>
      {!sources.length ? (
        <p>No released, independent responses with a recognized skill yet.</p>
      ) : (
        <>
          <label>
            Class evidence
            <select
              disabled={locked}
              value={source}
              onChange={(e) => choose(e.target.value)}
            >
              {!row && <option value={source}>Select current evidence</option>}
              {sources.map((s) => (
                <option key={s.source} value={s.source}>
                  {s.topic}
                </option>
              ))}
            </select>
          </label>
          {row && (
            <p>
              Source · {row.titles.join(", ")} · {row.correct} of{" "}
              {row.responses} independent responses correct on {row.topic}.
            </p>
          )}
        </>
      )}
      {(sources.length > 0 || draft) && (
        <>
          <label>
            Draft format
            <select
              disabled={locked}
              value={kind}
              onChange={(e) =>
                select(e.target.value === "quiz" ? "quiz" : "lesson")
              }
            >
              <option value="lesson">Lesson</option>
              <option value="quiz">Practice quiz</option>
            </select>
          </label>
          <button
            className={button}
            type="button"
            disabled={locked || !row || !!text}
            onClick={() => void generate()}
          >
            Generate AI draft
          </button>
          {pending && <p role="status">Drafting for review…</p>}
          {failure && (
            <p role="alert">{failure} Retry generation or write manually.</p>
          )}
          <label>
            Private draft · {text.length} / 1500 characters
            <textarea
              rows={7}
              disabled={locked}
              value={text}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <button
            className={button}
            type="button"
            disabled={
              locked ||
              !row ||
              !!saved ||
              text.trim().length < 4 ||
              text.length > 1500
            }
            onClick={() =>
              void act(
                { action: "save", kind, source, text, expected },
                "Private draft saved.",
              )
            }
          >
            Save private draft
          </button>
          <button
            className={button}
            type="button"
            disabled={locked || (!draft && !text)}
            onClick={() => {
              if (draft)
                void act({ action: "discard", expected }, "Draft discarded.");
              else set("");
            }}
          >
            Discard draft
          </button>
          <p>
            Save your edits first. Publishing shares only the text as an
            ungraded class announcement.
          </p>
          <button
            className={button}
            type="button"
            disabled={locked || !row || !saved}
            onClick={() =>
              void act(
                { action: "publish", expected, confirmed: true },
                "Published to class announcements.",
              )
            }
          >
            Publish reviewed draft to class
          </button>
        </>
      )}
    </>
  );
}
