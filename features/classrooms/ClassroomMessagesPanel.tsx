"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageCircle, RefreshCw, Send } from "lucide-react";
import type { ClassroomDirectMessage } from "@/lib/domain/classroom-messages";

type Conversation = {
  studentId: string;
  studentName: string;
  lastMessage: ClassroomDirectMessage | null;
  unreadCount: number;
  updatedAt: string;
};

type Props = {
  active?: boolean;
  roomId: string;
  approvedStudents: { id: string; name: string }[];
  onToast: (message: string, error?: boolean) => void;
};

export function ClassroomMessagesPanel({ roomId, approvedStudents, onToast, active = true }: Props) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [messages, setMessages] = useState<ClassroomDirectMessage[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draft = drafts[selectedStudentId] ?? "";
  function setDraft(text: string) {
    setDrafts(current => ({...current, [selectedStudentId]: text}));
  }
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const loadInbox = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/classrooms/${encodeURIComponent(roomId)}/messages`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load classroom messages.");
      const existing = (data.conversations ?? []) as Conversation[];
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
      setError(cause instanceof Error ? cause.message : "Could not load classroom messages.");
    } finally {
      setLoading(false);
    }
  }, [roomId, approvedStudents]);

  useEffect(() => { if (active) void loadInbox(); }, [active, loadInbox]);

  useEffect(() => {
    if (!active) return;
    if (!selectedStudentId) { setMessages([]); return; }
    const controller = new AbortController();
    const refreshThread = () => fetch(`/api/classrooms/${encodeURIComponent(roomId)}/messages?studentId=${encodeURIComponent(selectedStudentId)}`, {
      cache: "no-store", signal: controller.signal,
    }).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not open this conversation.");
      if (!controller.signal.aborted) {
        setMessages(data.thread.messages ?? []);
        setConversations((current) => current.map((item) => item.studentId === selectedStudentId ? { ...item, unreadCount: 0 } : item));
      }
    }).catch((cause) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not open this conversation.");
    });
    void refreshThread();
    const poll = window.setInterval(() => void refreshThread(), 15000);
    return () => { controller.abort(); window.clearInterval(poll); };
  }, [roomId, selectedStudentId, active]);

  const sendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.trim() || !selectedStudentId || sending) return;
    setSending(true);
    try {
      const response = await fetch(`/api/classrooms/${encodeURIComponent(roomId)}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-SAT-Request": "1" },
        body: JSON.stringify({ studentId: selectedStudentId, body: draft }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Message could not be sent.");
      setMessages((current) => [...current, data.message].slice(-200));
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
            <MessageCircle size={18} /> Private student messages
          </h3>
          <p style={{ color: "var(--v2-muted)", fontSize: ".88rem", margin: "5px 0 0" }}>
            One-to-one conversations with approved students in this classroom.
          </p>
        </div>
        <button type="button" className="btn secondary small" onClick={() => void loadInbox()} disabled={loading}>
          <RefreshCw size={14} /> Refresh inbox
        </button>
      </header>
      {error && <p className="dash-warning" role="alert">{error}</p>}
      {loading ? <p role="status">Loading conversations…</p> : conversations.length === 0 ? (
        <p style={{ color: "var(--v2-muted)" }}>There are no approved students in this classroom yet.</p>
      ) : (
        <div className="classroom-messages-layout">
          <nav className="classroom-messages-list" aria-label="Student conversations">
            {conversations.map((item) => (
              <button key={item.studentId} type="button" className={selectedStudentId === item.studentId ? "btn secondary" : "btn ghost"} disabled={sending} aria-pressed={selectedStudentId === item.studentId} onClick={() => {
                if (item.studentId !== selectedStudentId) { setMessages([]); setSelectedStudentId(item.studentId); }
              }} style={{ textAlign: "left", justifyContent: "space-between", minWidth: 0 }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{item.studentName}</span>
                {item.unreadCount > 0 && <span className="tag">{item.unreadCount} new</span>}
              </button>
            ))}
          </nav>
          <div className="classroom-messages-thread">
            <h4 className="message-recipient">{selected?.studentName}</h4>
            <div style={{ minHeight: 220, maxHeight: 360, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10, padding: 12, border: "1px solid var(--v2-border)", borderRadius: 12, background: "var(--v2-subtle)" }} aria-live="polite">
              {messages.length === 0 ? <p style={{ color: "var(--v2-muted)", margin: "auto", textAlign: "center" }}>Start a private conversation with {selected?.studentName ?? "this student"}.</p> : messages.map((message) => (
                <article key={message.id} style={{ alignSelf: message.senderId === selectedStudentId ? "flex-start" : "flex-end", maxWidth: "88%", background: "var(--card)", border: "1px solid var(--v2-border)", borderRadius: 12, padding: "9px 12px" }}>
                  <strong style={{ display: "block", fontSize: ".78rem", marginBottom: 4 }}>{message.senderName}</strong>
                  <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: 0 }}>{message.body}</p>
                  <small style={{ color: "var(--v2-muted)" }}>{new Date(message.createdAt).toLocaleString()}</small>
                </article>
              ))}
            </div>
            <form onSubmit={sendMessage} style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <textarea aria-label="Write a private message" value={draft} disabled={sending} onChange={(event) => setDraft(event.target.value)} maxLength={2000} rows={2} placeholder="Write a message…" style={{ flex: 1, resize: "vertical" }} />
              <button className="btn primary" type="submit" disabled={sending || !draft.trim()}><Send size={15} /> {sending ? "Sending…" : "Send"}</button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
