"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageCircle, RefreshCw, Send, User } from "lucide-react";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";
import type { RoomSummary } from "@/features/classrooms/types";
import type { ClassroomDirectMessage } from "@/lib/domain/classroom-messages";
import type { Page } from "@/features/studio/model";

type Props = {
  openClassroom: (id: string, assignmentId?: string) => void;
  onNavigate: (page: Page) => void;
  onToast: (msg: string, error?: boolean) => void;
};
type ConversationPreview = {
  room: RoomSummary;
  lastMessage: ClassroomDirectMessage | null;
  unreadCount: number;
};

export function StudentMessagesView({ openClassroom, onNavigate, onToast }: Props) {
  const [conversations, setConversations] = useState<ConversationPreview[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [messages, setMessages] = useState<ClassroomDirectMessage[]>([]);
  const [viewerId, setViewerId] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const loadConversations = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await dashboardJson<{ classrooms: RoomSummary[] }>("/api/classrooms", new AbortController().signal);
      const rooms = (result.classrooms ?? []).filter((room) => room.role === "student" && room.status === "approved");
      const previews = await Promise.all(rooms.map(async (room) => {
        try {
          const response = await fetch(`/api/classrooms/${encodeURIComponent(room.id)}/messages?preview=1`, { cache: "no-store" });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "Could not load conversation.");
          return { room, lastMessage: data.thread.messages.at(-1) ?? null, unreadCount: data.unreadCount ?? 0 } satisfies ConversationPreview;
        } catch {
          return { room, lastMessage: null, unreadCount: 0 } satisfies ConversationPreview;
        }
      }));
      setConversations(previews);
      setSelectedRoomId((current) => previews.some((item) => item.room.id === current) ? current : previews[0]?.room.id || "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your conversations.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadConversations(); }, [loadConversations]);

  useEffect(() => {
    if (!selectedRoomId) { setMessages([]); return; }
    const controller = new AbortController();
    const refreshThread = () => fetch(`/api/classrooms/${encodeURIComponent(selectedRoomId)}/messages`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not open this conversation.");
        if (!controller.signal.aborted) {
          setMessages(data.thread.messages ?? []);
          setViewerId(data.viewerId ?? "");
          setConversations((current) => current.map((item) => item.room.id === selectedRoomId ? { ...item, unreadCount: 0 } : item));
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not open this conversation.");
      });
    void refreshThread();
    const poll = window.setInterval(() => void refreshThread(), 15000);
    return () => { controller.abort(); window.clearInterval(poll); };
  }, [selectedRoomId]);

  const sendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.trim() || !selectedRoomId || sending) return;
    setSending(true);
    try {
      const response = await fetch(`/api/classrooms/${encodeURIComponent(selectedRoomId)}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-SAT-Request": "1" },
        body: JSON.stringify({ body: draft }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Message could not be sent.");
      setMessages((current) => [...current, data.message].slice(-200));
      setDraft("");
      await loadConversations();
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : "Message could not be sent.", true);
    } finally {
      setSending(false);
    }
  };

  const selected = conversations.find((item) => item.room.id === selectedRoomId);
  return (
    <div className="dash-page role-operation-page" style={{ maxWidth: 1000, margin: "0 auto" }}>
      <header className="role-operation-header">
        <div>
          <span className="role-operation-eyebrow">MY CLASSROOM / COMMUNICATIONS</span>
          <h2>Private Messages</h2>
          <p>Message your instructors privately inside classrooms where your enrollment is approved.</p>
        </div>
        <button type="button" className="btn secondary" onClick={() => void loadConversations()} disabled={loading}><RefreshCw size={15} /> Refresh</button>
      </header>
      {error && <p className="dash-warning" role="alert">{error}</p>}
      {loading ? <p className="card role-operation-status" role="status">Loading your conversations…</p> : conversations.length === 0 ? (
        <div className="card role-operation-empty" style={{ textAlign: "center", padding: 44 }}>
          <MessageCircle size={34} style={{ color: "var(--muted)", margin: "0 auto 12px" }} />
          <h3>No active classroom conversations</h3>
          <p>Join a classroom and wait for instructor approval to start a private conversation.</p>
          <button type="button" className="btn primary" onClick={() => onNavigate("classrooms")}>View classrooms</button>
        </div>
      ) : (
        <section className="card" style={{ padding: 18 }}>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, .72fr) minmax(0, 1.5fr)", gap: 16 }}>
            <nav aria-label="Instructor conversations" style={{ display: "grid", alignContent: "start", gap: 8 }}>
              {conversations.map(({ room, lastMessage, unreadCount }) => (
                <button key={room.id} type="button" className={selectedRoomId === room.id ? "btn secondary" : "btn ghost"} onClick={() => setSelectedRoomId(room.id)} style={{ textAlign: "left", display: "grid", gap: 3 }}>
                  <strong>{room.teacherName}</strong>
                  <span style={{ fontSize: ".8rem", opacity: .8 }}>{room.name}</span>
                  {unreadCount > 0 && <span className="tag">{unreadCount} unread</span>}
                  {lastMessage && <small style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{lastMessage.body}</small>}
                </button>
              ))}
            </nav>
            <div style={{ minWidth: 0 }}>
              <header style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 10 }}>
                <span className="tag"><User size={13} /> {selected?.room.teacherName ?? "Instructor"}</span>
                <span style={{ color: "var(--v2-muted)", fontSize: ".82rem" }}>{selected?.room.name}</span>
                <button type="button" className="btn ghost small" style={{ marginLeft: "auto" }} onClick={() => selected && openClassroom(selected.room.id)}>Open classroom</button>
              </header>
              <div aria-live="polite" style={{ minHeight: 280, maxHeight: 440, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10, padding: 14, border: "1px solid var(--v2-border)", borderRadius: 12, background: "var(--v2-subtle)" }}>
                {messages.length === 0 ? <p style={{ color: "var(--v2-muted)", margin: "auto", textAlign: "center" }}>Send your instructor a private message to start this conversation.</p> : messages.map((message) => (
                  <article key={message.id} style={{ alignSelf: message.senderId === viewerId ? "flex-end" : "flex-start", maxWidth: "88%", background: "var(--card)", border: "1px solid var(--v2-border)", borderRadius: 12, padding: "9px 12px" }}>
                    <strong style={{ display: "block", fontSize: ".78rem", marginBottom: 4 }}>{message.senderName}</strong>
                    <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: 0 }}>{message.body}</p>
                    <small style={{ color: "var(--v2-muted)" }}>{new Date(message.createdAt).toLocaleString()}</small>
                  </article>
                ))}
              </div>
              <form onSubmit={sendMessage} style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <textarea aria-label="Write a private message" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={2000} rows={2} placeholder="Write a message…" style={{ flex: 1, resize: "vertical" }} />
                <button className="btn primary" type="submit" disabled={sending || !draft.trim()}><Send size={15} /> {sending ? "Sending…" : "Send"}</button>
              </form>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
