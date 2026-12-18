"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, RefreshCw, Send } from "lucide-react";
import type { ClassroomDirectMessage } from "@/lib/domain/classroom-messages";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";
import { request } from "@/lib/client/api";

type Conversation = {
  studentId: string;
  studentName: string;
  lastMessage: ClassroomDirectMessage | null;
  unreadCount: number;
  updatedAt: string;
};

type Props = {
  accountId: string;
  active?: boolean;
  roomId: string;
  approvedStudents: { id: string; name: string }[];
  onToast: (message: string, error?: boolean) => void;
};

export function ClassroomMessagesPanel({ accountId, roomId, approvedStudents, onToast, active = true }: Props) {
  const { t: ui } = useInterfaceLanguage();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [thread, setThread] = useState<{ studentId: string; messages: ClassroomDirectMessage[] } | null>(null);
  const inboxRequest = useRef<AbortController | null>(null);
  const sendVersion = useRef(0);
  const messages = thread?.studentId === selectedStudentId ? thread.messages : null;
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draft = drafts[selectedStudentId] ?? "";
  function setDraft(text: string) {
    setDrafts(current => ({...current, [selectedStudentId]: text}));
  }
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [threadError, setThreadError] = useState<{ studentId: string; message: string } | null>(null);
  const threadErrorMessage = threadError?.studentId === selectedStudentId ? threadError.message : "";
  const messagesUrl = `/api/classrooms/${encodeURIComponent(roomId)}/messages`;

  const loadInbox = useCallback(async () => {
    inboxRequest.current?.abort();
    const controller = new AbortController();
    inboxRequest.current = controller;
    setLoading(true);
    setError("");
    try {
      const data = await dashboardJson<{ conversations: Conversation[] }>(
        messagesUrl, controller.signal, accountId,
      );
      if (controller.signal.aborted) return;
      const existing = data.conversations ?? [];
      // Include every approved student so an instructor can initiate a private
      // conversation before either participant has sent the first message.
      const existingByStudent = new Map(existing.map((item) => [item.studentId, item]));
      const items = approvedStudents.map((student) => existingByStudent.get(student.id) ?? ({
        studentId: student.id,
        studentName: student.name,
        lastMessage: null,
        unreadCount: 0,
        updatedAt: "",
      }));
      setConversations(items);
      setSelectedStudentId(current => items.some(item => item.studentId === current) ? current : items[0]?.studentId ?? "");
    } catch (cause) {
      if (controller.signal.aborted) return;
      setConversations([]);
      setSelectedStudentId("");
      setThread(null);
      setError(cause instanceof Error ? cause.message : "Could not load classroom messages.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [accountId, messagesUrl, approvedStudents]);

  useEffect(() => {
    if (active) void loadInbox();
    return () => inboxRequest.current?.abort();
  }, [active, loadInbox]);

  useEffect(() => {
    if (!active || !selectedStudentId) return;
    const controller = new AbortController();
    let pending = false;
    const refreshThread = async () => {
      if (pending || document.visibilityState === "hidden") return;
      pending = true;
      const version = sendVersion.current;
      try {
        const data = await request<{ thread: { messages: ClassroomDirectMessage[] } }>(
          `${messagesUrl}?studentId=${encodeURIComponent(selectedStudentId)}`, "GET", undefined,
          {
            accountId,
            fallbackError: "Could not open this conversation.",
            timeoutMs: 15000,
            fetcher: (url, init) => fetch(url, {
              ...init,
              signal: AbortSignal.any([controller.signal, init?.signal ?? controller.signal]),
            }),
          },
        );
        if (controller.signal.aborted || version !== sendVersion.current) return;
        setThread({ studentId: selectedStudentId, messages: data.thread.messages });
        setThreadError(null);
        setConversations((current) => current.map((item) => item.studentId === selectedStudentId ? { ...item, unreadCount: 0 } : item));
      } catch (cause) {
        if (!controller.signal.aborted && version === sendVersion.current) {
          setThread(null);
          setThreadError({ studentId: selectedStudentId, message: cause instanceof Error ? cause.message : "Could not open this conversation." });
        }
      } finally {
        pending = false;
      }
    };
    void refreshThread();
    const poll = window.setInterval(() => void refreshThread(), 15000);
    return () => { controller.abort(); window.clearInterval(poll); };
  }, [accountId, messagesUrl, selectedStudentId, active]);

  const sendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.trim() || !messages || !selectedStudentId || sending) return;
    setSending(true);
    try {
      const { message } = await request<{ message: ClassroomDirectMessage }>(
        messagesUrl, "POST", { studentId: selectedStudentId, body: draft },
        { accountId, fallbackError: "Message could not be sent." },
      );
      sendVersion.current += 1;
      setThread((current) => current?.studentId !== selectedStudentId || current.messages.some((item) => item.id === message.id)
        ? current
        : { ...current, messages: [...current.messages, message].slice(-200) });
      setDraft("");
      await loadInbox();
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : "Message could not be sent.", true);
    } finally {
      setSending(false);
    }
  };

  const selected = conversations.find((item) => item.studentId === selectedStudentId);

  return (
    <section className="card" style={{ marginTop: 22, padding: 20 }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
        <div>
          <h3 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}>
            <MessageCircle size={18} /> {ui("Private student messages")}
          </h3>
          <p style={{ color: "var(--v2-muted)", fontSize: ".88rem", margin: "5px 0 0" }}>
            {ui("One-to-one conversations with approved students in this classroom.")}
          </p>
        </div>
        <button type="button" className="btn secondary small" onClick={() => void loadInbox()} disabled={loading}>
          <RefreshCw size={14} /> {ui("Refresh inbox")}
        </button>
      </header>
      {error && <p className="dash-warning" role="alert">{error}</p>}
      {loading ? <p role="status">{ui("Loading conversations…")}</p> : error ? null : conversations.length === 0 ? (
        <p style={{ color: "var(--v2-muted)" }}>{ui("There are no approved students in this classroom yet.")}</p>
      ) : (
        <div className="classroom-messages-layout">
          <nav className="classroom-messages-list" aria-label={ui("Student conversations")}>
            {conversations.map((item) => (
              <button key={item.studentId} type="button" className={selectedStudentId === item.studentId ? "btn secondary" : "btn ghost"} disabled={sending} aria-pressed={selectedStudentId === item.studentId} onClick={() => {
                if (item.studentId !== selectedStudentId) setSelectedStudentId(item.studentId);
              }} style={{ textAlign: "left", justifyContent: "space-between", minWidth: 0 }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{item.studentName}</span>
                {item.unreadCount > 0 && <span className="tag">{item.unreadCount} {ui("new")}</span>}
              </button>
            ))}
          </nav>
          <div className="classroom-messages-thread">
            <h4 className="message-recipient">{selected?.studentName}</h4>
            <div style={{ minHeight: 220, maxHeight: 360, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10, padding: 12, border: "1px solid var(--v2-border)", borderRadius: 12, background: "var(--v2-subtle)" }} aria-live="polite">
              {threadErrorMessage ? <p role="alert">{threadErrorMessage}</p> : !messages ? (
                <p role="status">{ui("Loading conversation…")}</p>
              ) : messages.length === 0 ? <p style={{ color: "var(--v2-muted)", margin: "auto", textAlign: "center" }}>{ui("Start a private conversation with")} {selected?.studentName ?? "this student"}.</p> : messages.map((message) => (
                <article key={message.id} style={{ alignSelf: message.senderId === selectedStudentId ? "flex-start" : "flex-end", maxWidth: "88%", background: "var(--card)", border: "1px solid var(--v2-border)", borderRadius: 12, padding: "9px 12px" }}>
                  <strong style={{ display: "block", fontSize: ".78rem", marginBottom: 4 }}>{message.senderName}</strong>
                  <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: 0 }}>{message.body}</p>
                  <small style={{ color: "var(--v2-muted)" }}>{new Date(message.createdAt).toLocaleString()}</small>
                </article>
              ))}
            </div>
            <form onSubmit={sendMessage} style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <textarea aria-label={ui("Write a private message")} value={draft} disabled={sending} onChange={(event) => setDraft(event.target.value)} maxLength={2000} rows={2} placeholder={ui("Write a message…")} style={{ flex: 1, resize: "vertical" }} />
              <button className="btn primary" type="submit" disabled={sending || !messages || !draft.trim()}><Send size={15} /> {sending ? ui("Sending…") : ui("Send")}</button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
