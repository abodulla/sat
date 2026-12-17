"use client";
import { useEffect, useRef, useState } from "react";
import { request } from "@/lib/client/api";
import type { chatView } from "@/lib/domain/student-chat";

type View = ReturnType<typeof chatView> & {
  disabled?: boolean;
  retentionDays?: number;
};
export function StudentChat({
  accountId,
  admin = false,
}: {
  accountId: string;
  admin?: boolean;
}) {
  const [view, setView] = useState<View>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [text, setText] = useState("");
  const seq = useRef(0);
  const writing = useRef(false);
  const messageId = useRef("");
  useEffect(() => {
    let live = true;
    const load = async () => {
      if (writing.current) return;
      const version = ++seq.current;
      try {
        const latest = await request<View>(
          "/api/student-chat",
          "GET",
          undefined,
          { accountId, timeoutMs: 10000 },
        );
        if (live && version === seq.current) setView(latest);
      } catch {
        if (live && version === seq.current) setView(undefined);
      }
    };
    void load();
    const timer = setInterval(load, 15000);
    window.addEventListener("focus", load);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [accountId]);
  async function act(action: string, postId?: string, reason?: string) {
    if (writing.current) return;
    writing.current = true;
    if (action === "send" && !messageId.current)
      messageId.current = crypto.randomUUID();
    seq.current++;
    setBusy(true);
    setNotice("");
    try {
      setView(
        await request<View>(
          "/api/student-chat",
          "POST",
          {
            action,
            postId,
            reason,
            clientId: action === "send" ? messageId.current : undefined,
            text: action === "send" ? text : undefined,
          },
          { accountId, timeoutMs: 15000 },
        ),
      );
      if (action === "send") {
        messageId.current = "";
        setText("");
        setNotice("Submitted for moderator approval.");
      }
      if (action === "report") setNotice("Reported for review.");
      if (action === "block") setNotice("Student blocked.");
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  if (!view || view.disabled) return null;
  return (
    <details className="card">
      <summary>
        {admin ? "Student chat moderation" : "Student chat"} ·{" "}
        {view.paused ? "Paused" : "Open"}
      </summary>
      {admin ? (
        <>
          <p>
            {view.coverage
              ? (view.assigned
                  ? "You are on duty"
                  : "Another moderator is on duty") +
                " until " +
                new Date(view.coverage.until).toLocaleTimeString()
              : "Take a one-hour shift only while actively reviewing the queue. Chat pauses when coverage expires."}
          </p>
          {view.assigned && (
            <button
              className="btn secondary"
              disabled={busy}
              onClick={() => void act("resume")}
            >
              Renew one-hour shift
            </button>
          )}
          <button
            disabled={busy}
            className="btn secondary"
            onClick={() => void act(view.paused ? "resume" : "pause")}
          >
            {view.paused ? "Take shift and open chat" : "Emergency pause"}
          </button>
          <details>
            <summary>Moderation audit</summary>
            {view.audit?.map((entry, i) => (
              <p key={i} style={{ overflowWrap: "anywhere" }}>
                {new Date(entry.at).toLocaleString()} · {entry.action} ·{" "}
                {entry.actor} · {entry.postId}
              </p>
            ))}
          </details>
        </>
      ) : (
        <p>
          Only verified students participate. A moderator reviews each message
          before it appears. Keep contact details private.
        </p>
      )}
      <small>
        Messages are retained for {view.retentionDays} days. Reports,
        escalations and pending appeals may be held for up to 90 days. Active suspensions keep a decision record for appeals.
      </small>
      {view.suspended && (
        <p>Your chat access is suspended. You can still appeal a decision.</p>
      )}
      {view.cases.map((item) => (
        <article key={item.id}>
          <p>
            {item.sanction === "suspend"
              ? "Chat suspension"
              : "Message removed"}{" "}
            · {new Date(item.at).toLocaleString()}
          </p>
          {admin ? (
            <>
              <p dir="auto" style={{ overflowWrap: "anywhere" }}>
                {item.text || "The message has expired. Review the suspension separately."}
              </p>
              <p>{item.reasons?.join(", ")}</p>
              <button
                className="btn secondary"
                disabled={busy || !view.assigned}
                onClick={() => void act("grant", item.id)}
              >
                {item.text ? "Grant appeal and return to review" : "Lift suspension"}
              </button>
              <button
                className="btn secondary"
                disabled={busy || !view.assigned}
                onClick={() => void act("uphold", item.id)}
              >
                Uphold decision
              </button>
            </>
          ) : item.appeal ? (
            <p>Appeal · {item.appeal}</p>
          ) : (
            item.sanction && (
              <button
                className="btn secondary"
                disabled={busy}
                onClick={() => void act("appeal", item.id)}
              >
                Appeal decision
              </button>
            )
          )}
        </article>
      ))}

      {view.posts.map((post) => (
        <article
          className="card"
          key={post.id}
          style={{ overflowWrap: "anywhere" }}
        >
          <small>
            {admin ? post.status : post.mine ? "You" : "Student"} ·{" "}
            {new Date(post.at).toLocaleString()}
          </small>
          <p dir="auto">{post.text}</p>
          {admin ? (
            <>
              {post.reasons?.length ? (
                <p>Reports · {post.reasons.join(", ")}</p>
              ) : null}
              {(post.status === "approved"
                ? ["escalate", "remove", "suspend"]
                : post.status === "escalated"
                  ? ["approve", "remove", "suspend"]
                  : ["approve", "escalate", "remove", "suspend"]
              ).map((action) => (
                <button
                  className="btn secondary"
                  disabled={busy || !view.assigned}
                  key={action}
                  onClick={() => void act(action, post.id)}
                >
                  {action}
                </button>
              ))}
            </>
          ) : (
            !post.mine && (
              <>
                <button
                  className="btn secondary"
                  disabled={busy}
                  onClick={() => void act("block", post.id)}
                >
                  Block student
                </button>
                <details>
                  <summary>Report</summary>
                  {[
                    "harassment",
                    "personal information",
                    "unsafe content",
                    "spam",
                  ].map((reason) => (
                    <button
                      key={reason}
                      className="btn secondary"
                      disabled={busy}
                      onClick={() => void act("report", post.id, reason)}
                    >
                      {reason}
                    </button>
                  ))}
                </details>
              </>
            )
          )}
        </article>
      ))}
      {!admin && !view.paused && !view.suspended && (
        <form
          className="field"
          onSubmit={(e) => {
            e.preventDefault();
            void act("send");
          }}
        >
          <label>
            Message
            <textarea
              required
              maxLength={500}
              value={text}
              dir="auto"
              onChange={(e) => {
                messageId.current = "";
                setText(e.target.value);
              }}
            />
          </label>
          <button className="btn primary" disabled={busy}>
            Submit for review
          </button>
        </form>
      )}
      <p role="status">{notice}</p>
    </details>
  );
}
