"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useEffect, useRef, useState } from "react";
import { request } from "@/lib/client/api";
import type { chatView } from "@/lib/domain/student-chat";

type View = ReturnType<typeof chatView> & {
  disabled?: boolean;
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
  const { t: ui } = useInterfaceLanguage();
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
        {admin ? ui("Student chat moderation") : ui("Student chat")} ·{" "}
        {view.paused ? ui("Paused") : ui("Open")}
        {view.activity?.notify&&<span role="status"> · {view.activity.unread} {ui("unread")}</span>}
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
              : ui("Take a one-hour shift only while actively reviewing the queue. Chat pauses when coverage expires.")}
          </p>
          {view.assigned && (
            <button
              className="btn secondary"
              disabled={busy}
              onClick={() => void act("resume")}
            >
              {ui("Renew one-hour shift")}
            </button>
          )}
          <button
            disabled={busy}
            className="btn secondary"
            onClick={() => void act(view.paused ? "resume" : "pause")}
          >
            {view.paused ? ui("Take shift and open chat") : ui("Emergency pause")}
          </button>
          <details>
            <summary>{ui("Moderation audit")}</summary>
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
          {ui("Only verified students participate. A moderator reviews each message before it appears. Keep contact details private.")}
        </p>
      )}
      <small>
        {ui("Messages are retained for")} {view.retentionDays} {ui("days. Reports, escalations and pending appeals may be held for up to 90 days. Active suspensions keep a decision record for appeals.")}
      </small>
      {view.suspended && (
        <p>{ui("Your chat access is suspended. You can still appeal a decision.")}</p>
      )}
      {view.cases.map((item) => (
        <article key={item.id}>
          <p>
            {item.sanction === "suspend"
              ? ui("Chat suspension")
              : ui("Message removed")}{" "}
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
                {item.text ? ui("Grant appeal and return to review") : ui("Lift suspension")}
              </button>
              <button
                className="btn secondary"
                disabled={busy || !view.assigned}
                onClick={() => void act("uphold", item.id)}
              >
                {ui("Uphold decision")}
              </button>
            </>
          ) : item.appeal ? (
            <p>{ui("Appeal ·")} {item.appeal}</p>
          ) : (
            item.sanction && (
              <button
                className="btn secondary"
                disabled={busy}
                onClick={() => void act("appeal", item.id)}
              >
                {ui("Appeal decision")}
              </button>
            )
          )}
        </article>
      ))}

      {!admin&&view.activity&&<>
        <p>{view.activity.unread} {ui("unread in the last 50 visible messages")}</p>
        <button type="button" className="btn secondary small" disabled={busy||!view.activity.unread} onClick={()=>void act("read",undefined,undefined,{ids:view.posts.map(p=>p.id)})}>{ui("Mark visible messages read")}</button>
        <details>
          <summary>{ui("Community notifications")}</summary>
          <form key={JSON.stringify([view.activity.muted,view.activity.quietStart,view.activity.quietEnd])} onSubmit={e=>{
            e.preventDefault();const data=new FormData(e.currentTarget);
            void act("preferences",undefined,undefined,{muted:data.has("mute"),quietStart:data.has("quiet")?Number(data.get("from")):null,quietEnd:data.has("quiet")?Number(data.get("until")):null});
          }}>
            <p>{ui("These settings silence the unread alert on the community panel. Times use UTC.")}</p>
            <label><input type="checkbox" name="mute" defaultChecked={view.activity.muted}/> {ui("Mute alerts")}</label>
            <label><input type="checkbox" name="quiet" defaultChecked={view.activity.quietStart!==null}/> {ui("Quiet hours")}</label>
            <div className="form-grid">
              <label className="field">{ui("Start hour (0–23)")}<input type="number" min={0} max={23} required name="from" defaultValue={view.activity.quietStart??22}/></label>
              <label className="field">{ui("End hour (0–23)")}<input type="number" min={0} max={23} required name="until" defaultValue={view.activity.quietEnd??7}/></label>
            </div>
            <button className="btn secondary small" disabled={busy}>{ui("Save alerts")}</button>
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
            {new Date(post.at).toLocaleString()}
          </small>
          {post.replyTo&&<blockquote dir="auto">{view.posts.find(p=>p.id===post.replyTo)?.text}</blockquote>}
          <p dir="auto">{post.text}</p>
          {!admin&&<button type="button" className="btn secondary small" disabled={busy} onClick={()=>{messageId.current="";setReply(post.id);}}>{ui("Reply in community")}</button>}
          {admin ? (
            <>
              {post.reasons?.length ? (
                <p>{ui("Reports ·")} {post.reasons.join(", ")}</p>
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
                  {ui("Block student")}
                </button>
                <details>
                  <summary>{ui("Report")}</summary>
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
          {reply&&<div>{ui("Public reply to")} {view.posts.find(p=>p.id===reply)?.alias??"unavailable message"} <button type="button" disabled={busy} onClick={()=>{messageId.current="";setReply(undefined);}}>{ui("Cancel reply")}</button></div>}
          <label>
            {ui("Message")}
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
            {ui("Submit for review")}
          </button>
        </form>
      )}
      <p role="status">{notice}</p>
    </details>
  );
}
