"use client";
import { useEffect, useRef, useState } from "react";
import { displayDateTime } from "@/lib/client/format";
import { request } from "@/lib/client/api";
import type { chatView } from "@/lib/domain/student-chat";

const quietHours = Array.from({ length: 24 }, (_, hour) =>
  displayDateTime(hour * 3_600_000, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }),
);

type View = ReturnType<typeof chatView> & {
  disabled?: boolean;
  closed?:boolean;
  activity?: ReturnType<typeof import("@/lib/domain/chat-preferences").chatActivity>;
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
  const [reply,setReply]=useState<string>();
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
  async function act(action: string, postId?: string, reason?: string, extra:Record<string,unknown>={}) {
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
            action,...extra,
            replyTo:action==="send"?reply:undefined,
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
        setText("");setReply(undefined);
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
        {view.activity?.notify&&<span role="status"> · {view.activity.unread} unread</span>}
      </summary>
      {admin ? (
        <>
          {view.closed&&<p>Community access is closed. Private moderation only. A suspension restricts chat and leaves exams and coursework untouched.</p>}
          <p>
            {view.coverage
              ? (view.assigned
                  ? "You are on duty"
                  : "Another moderator is on duty") +
                " until " +
                new Date(view.coverage.until).toLocaleTimeString("en-US")
              : "Take a one-hour shift only while actively reviewing the queue. Chat pauses when coverage expires."}
          </p>
          {view.assigned && !view.closed && (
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
            onClick={() => void act(view.closed ? (view.assigned?"pause":"review") : view.paused ? "resume" : "pause")}
          >
            {view.closed ? (view.assigned?"End private shift":"Take private shift") : view.paused ? "Take shift and open chat" : "Emergency pause"}
          </button>
          {!view.cases.length&&!view.posts.length&&<p>No messages or appeals to review.</p>}
          <details>
            <summary>Moderation audit</summary>
            {view.audit?.map((entry, i) => (
              <p key={i} style={{ overflowWrap: "anywhere" }}>
                {new Date(entry.at).toLocaleString("en-US")} · {entry.action} ·{" "}
                {entry.actor} · {entry.postId}
              </p>
            ))}
          </details>
        </>
      ) : (
        <p>
          Only verified students participate. A moderator reviews each message before it appears. Keep contact details private.
        </p>
      )}
      <small>
        Messages are retained for {view.retentionDays} days. Reports, escalations and pending appeals may be held for up to 90 days. Active suspensions keep a decision record for appeals.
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
            · {new Date(item.at).toLocaleString("en-US")}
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
                {item.privateReport ? "Grant private appeal" : item.text ? "Grant appeal and return to review" : "Lift suspension"}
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

      {!admin&&view.activity&&<>
        <p>{view.activity.unread} unread in the last 50 visible messages</p>
        <button type="button" className="btn secondary small" disabled={busy||!view.activity.unread} onClick={()=>void act("read",undefined,undefined,{ids:view.posts.map(p=>p.id)})}>Mark visible messages read</button>
        <details>
          <summary>Community notifications</summary>
          <form key={JSON.stringify([view.activity.muted,view.activity.quietStart,view.activity.quietEnd])} onSubmit={e=>{
            e.preventDefault();const data=new FormData(e.currentTarget);
            void act("preferences",undefined,undefined,{muted:data.has("mute"),quietStart:data.has("quiet")?Number(data.get("from")):null,quietEnd:data.has("quiet")?Number(data.get("until")):null});
          }}>
            <p>These settings silence the unread alert on the community panel. Times use UTC.</p>
            <label><input type="checkbox" name="mute" defaultChecked={view.activity.muted}/> Mute alerts</label>
            <label><input type="checkbox" name="quiet" defaultChecked={view.activity.quietStart!==null}/> Quiet hours</label>
            <div className="form-grid">
              <label className="field">Start hour
                <select name="from" defaultValue={view.activity.quietStart??22}>
                  {quietHours.map((text, hour) => <option key={hour} value={hour}>{text}</option>)}
                </select>
              </label>
              <label className="field">End hour
                <select name="until" defaultValue={view.activity.quietEnd??7}>
                  {quietHours.map((text, hour) => <option key={hour} value={hour}>{text}</option>)}
                </select>
              </label>
            </div>
            <button className="btn secondary small" disabled={busy}>Save alerts</button>
          </form>
        </details>
      </>}
      {view.posts.map((post) => (
        <article
          className="card"
          key={post.id}
          style={{ overflowWrap: "anywhere" }}
        >
          <small>
            {admin ? post.status : post.mine ? "You · "+post.alias : post.alias} ·{" "}
            {new Date(post.at).toLocaleString("en-US")}
          </small>
          {post.replyTo&&<blockquote dir="auto">{view.posts.find(p=>p.id===post.replyTo)?.text}</blockquote>}
          <p dir="auto">{post.text}</p>
          {!admin&&<button type="button" className="btn secondary small" disabled={busy} onClick={()=>{messageId.current="";setReply(post.id);}}>Reply in community</button>}
          {admin ? (
            <>
              {post.reasons?.length ? (
                <p>Reports · {post.reasons.join(", ")}</p>
              ) : null}
              {(post.privateReport ? ["dismiss","suspend"] : view.closed ? ["remove","suspend"] : post.status === "approved"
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
                  {action==="dismiss" ? "Dismiss private report" : action}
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
          {reply&&<div>Public reply to {view.posts.find(p=>p.id===reply)?.alias??"unavailable message"} <button type="button" disabled={busy} onClick={()=>{messageId.current="";setReply(undefined);}}>Cancel reply</button></div>}
          <label>
            Message
            <textarea
              required
              maxLength={500}
              value={text} disabled={busy}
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
