"use client";
import { useState } from "react";
import { useScopedResource } from "@/features/connections/useScopedResource";
import { displayDateTime } from "@/lib/client/format";

type Draft = {
  sessionId?: string;
  audience: string;
  kind: string;
  body: string;
  revision: string;
};
type Board = {
  sessions?: { id: string; startsAt: string }[];
  counts?: { class: number; staff: number };
  revision?: string;
  branch?: string;
  notices: {
    id: string;
    kind: string;
    audience: string;
    body: string;
    at: number;
    startsAt?: string;
  }[];
};
export function CenterNotices({
  accountId,
  roomId,
}: {
  accountId: string;
  roomId: string;
}) {
  const { value, error, busy, update } = useScopedResource<Board>(
    accountId,
    "/api/center/updates?room=" + roomId,
  );
  const [kind, choose] = useState("notice");
  const [preview, show] = useState<Draft>();
  const [sent, setSent] = useState(false);
  if (error)
    return (
      <p role="alert">
        {error}{" "}
        <button
          type="button"
          onClick={() => {
            show(undefined);
            void update();
          }}
        >
          Reload notices
        </button>
      </p>
    );
  if (!value || (!value.counts && !value.notices.length)) return null;
  const counts = value.counts;
  const draft = preview?.revision === value.revision ? preview : undefined;
  return (
    <details style={{ overflowWrap: "anywhere" }}>
      <summary>Center notices · {value.notices.length}</summary>
      {counts && (
        <form
          onChange={() => {
            show(undefined);
            setSent(false);
          }}
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            setSent(false);
            show({
              body: String(data.get("body")).trim(),
              kind,
              ...(kind === "cancellation"
                ? { sessionId: String(data.get("session")) }
                : {}),
              audience: String(data.get("audience")),
              revision: value.revision!,
            });
          }}
        >
          <p>
            {value.branch ?? "Unassigned"} · {counts.class} enrolled learners ·{" "}
            {counts.staff} instructor and scheduling staff recipients
          </p>
          <label>
            Audience
            <select name="audience" disabled={busy}>
              <option value="class">Enrolled learners</option>
              <option value="staff">Instructor and scheduling staff</option>
            </select>
          </label>
          <label>
            Update
            <select
              name="kind"
              value={kind}
              onChange={(e) => choose(e.target.value)}
              disabled={busy}
            >
              <option value="notice">Class notice</option>
              <option value="cancellation">Cancellation notice</option>
              <option value="bulletin">Weekly bulletin</option>
            </select>
          </label>
          {kind === "cancellation" &&
            (value.sessions?.length ? (
              <label>
                Cancelled session
                <select name="session" required disabled={busy} defaultValue="">
                  <option value="">Choose a session</option>
                  {value.sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {displayDateTime(s.startsAt)} · {s.id.slice(0, 8)}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p>
                Cancel a lesson in the schedule first. Only cancellations from
                the last 30 days are available.
              </p>
            ))}
          <label>
            English update
            <textarea
              required
              minLength={5}
              maxLength={600}
              name="body"
              disabled={busy}
            />
          </label>
          <p>
            Share scheduling or enrollment information only. Leave out personal
            details. Weekly bulletins run Monday to Sunday in UTC.
          </p>
          <button
            type="submit"
            disabled={
              busy || (kind === "cancellation" && !value.sessions?.length)
            }
            className="btn secondary"
          >
            Preview update
          </button>
          {draft && (
            <section aria-label="Notice preview">
              <h4>
                {draft.kind} ·{" "}
                {draft.audience === "class"
                  ? counts.class + " learners"
                  : counts.staff + " staff"}
              </h4>
              {value.sessions
                ?.filter((s) => s.id === draft.sessionId)
                .map((s) => (
                  <p key={s.id}>
                    Cancelled lesson · {displayDateTime(s.startsAt)}
                  </p>
                ))}
              <p style={{ whiteSpace: "pre-wrap" }}>{draft.body}</p>
              <button
                type="button"
                className="btn primary"
                disabled={
                  busy ||
                  !(draft.audience === "class" ? counts.class : counts.staff)
                }
                onClick={async () => {
                  if (await update({ ...draft, approved: true })) {
                    show(undefined);
                    setSent(true);
                  }
                }}
              >
                Approve and publish
              </button>
            </section>
          )}
          {sent && <p role="status">Published in this classroom.</p>}
        </form>
      )}
      {value.notices.map((n) => (
        <article key={n.id}>
          <strong>
            {n.kind} · {n.audience === "class" ? "Learners" : "Staff"} ·{" "}
            {displayDateTime(n.at)}
          </strong>
          {n.startsAt && (
            <p>Cancelled lesson · {displayDateTime(n.startsAt)}</p>
          )}
          <p style={{ whiteSpace: "pre-wrap" }}>{n.body}</p>
        </article>
      ))}
    </details>
  );
}
