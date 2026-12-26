"use client";

import { useEffect, useState } from "react";
import { displayDateTime } from "@/lib/client/format";
import { useScopedResource } from "@/features/connections/useScopedResource";

type Props = { accountId: string; learner?: string; roomId: string };
type Thread = {
  ref: string;
  learner: string;
  guardian: string;
  classroom: string;
  teacher: string;
  messages: {
    id: string;
    text: string;
    from: "guardian" | "instructor";
    at: string;
  }[];
};

export function FamilyContact(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        {props.learner ? "Contact instructor" : "Guardian messages"}
      </summary>
      {open && (
        <Inbox
          key={[props.accountId, props.roomId, props.learner].join(":")}
          {...props}
        />
      )}
    </details>
  );
}

function Inbox({ accountId, learner, roomId }: Props) {
  const query = new URLSearchParams({ room: roomId });
  if (learner) query.set("learner", learner);
  const { value, error, update, busy } = useScopedResource<{
    conversations: Thread[];
  }>(accountId, "/api/family-contact?" + query.toString());
  // Guardians have an account-bound live consent stream. On the instructor
  // side, only an open inbox with active threads needs a faster access check.
  useEffect(() => {
    if (learner || busy || !value?.conversations.length) return;
    const timer = window.setTimeout(() => void update(), 4000);
    return () => window.clearTimeout(timer);
  }, [learner, busy, value, update]);
  return (
    <div style={{ overflowWrap: "anywhere" }}>
      <p>
        Only this guardian and the instructor can read this conversation while
        enrollment, calendar and assignment sharing remain active. Keep scores,
        personal details and private feedback out of messages.
      </p>
      <button
        type="button"
        className="btn secondary small"
        onClick={() => void update()}
        disabled={busy}
      >
        Refresh messages
      </button>
      {error ? (
        <p role="alert">{error}</p>
      ) : !value ? (
        <p role="status">Checking access…</p>
      ) : !value.conversations.length ? (
        <p>No active conversations.</p>
      ) : null}
      {value?.conversations.map((thread) => (
        <Conversation
          key={thread.ref}
          thread={thread}
          busy={busy}
          send={update}
        />
      ))}
    </div>
  );
}

function Conversation({
  thread,
  busy,
  send,
}: {
  thread: Thread;
  busy: boolean;
  send: (input: object) => Promise<boolean>;
}) {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState("");
  const label = thread.learner + " · " + thread.classroom;
  return (
    <section className="card family-insight" aria-label={label}>
      <h4>{label}</h4>
      <p>
        Guardian · {thread.guardian}
        <br />
        Instructor · {thread.teacher}
      </p>
      {thread.messages.map((message) => (
        <p key={message.id}>
          <strong>
            {message.from === "guardian" ? thread.guardian : thread.teacher}
          </strong>{" "}
          · {displayDateTime(message.at)}
          <br />
          <span style={{ whiteSpace: "pre-wrap" }} dir="auto">
            {message.text}
          </span>
        </p>
      ))}
      <form
        className="field"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim() || busy) return;
          if (!preview) {
            setPreview(crypto.randomUUID());
            return;
          }
          if (
            await send({ id: preview, ref: thread.ref, text, confirmed: true })
          ) {
            setText("");
            setPreview("");
          }
        }}
      >
        {preview ? (
          <div role="status">
            <strong>Review message for {label}</strong>
            <p style={{ whiteSpace: "pre-wrap" }} dir="auto">
              {text.trim()}
            </p>
            <button
              type="button"
              className="btn secondary small"
              disabled={busy}
              onClick={() => setPreview("")}
            >
              Edit message
            </button>
          </div>
        ) : (
          <label>
            Message about {label}
            <textarea
              rows={3}
              style={{ width: "100%", minWidth: 0 }}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={2000}
              required
            />
          </label>
        )}
        <button
          className="btn primary small"
          disabled={busy || !text.trim()}
          type="submit"
        >
          {preview ? "Confirm and send" : "Preview message"}
        </button>
      </form>
    </section>
  );
}
