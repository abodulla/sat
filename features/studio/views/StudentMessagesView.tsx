"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, RefreshCw, Send, User } from "lucide-react";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";
import type { RoomSummary } from "@/features/classrooms/types";
import type { ClassroomDirectMessage } from "@/lib/domain/classroom-messages";
import type { Page } from "@/features/studio/model";

type Props = {
  accountId: string;
  initialRoomId: string;
  openClassroom: (id: string, assignmentId?: string) => void;
  onNavigate: (page: Page) => void;
  onToast: (msg: string, error?: boolean) => void;
};
type ConversationPreview = {
  room: RoomSummary;
  lastMessage: ClassroomDirectMessage | null;
  unreadCount: number | null;
};
type ThreadView = {
  messages: ClassroomDirectMessage[];
  viewerId: string;
  loaded: boolean;
  loading: boolean;
  error: string;
};
const emptyThread = (): ThreadView => ({
  messages: [],
  viewerId: "",
  loaded: false,
  loading: false,
  error: "",
});

export function StudentMessagesView({
  accountId,
  initialRoomId,
  openClassroom,
  onNavigate,
  onToast,
}: Props) {
  const [conversations, setConversations] = useState<ConversationPreview[]>([]);
  const [requestedRoomId, setRequestedRoomId] = useState(initialRoomId);
  // Opening a thread marks it read. Wait for approved membership and never
  // substitute another conversation when a requested room disappears.
  const selected = conversations.find(
    ({ room }) => room.id === requestedRoomId,
  );
  const selectedRoomId = selected?.room.id ?? "";
  const activeConversation = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const button = activeConversation.current;
    const list = button?.parentElement;
    if (button && list && list.scrollWidth > list.clientWidth) {
      button.scrollIntoView({ inline: "nearest", block: "nearest" });
    }
  }, [selectedRoomId]);
  const [threads, setThreads] = useState<Record<string, ThreadView>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [sendingRooms, setSendingRooms] = useState<Set<string>>(new Set());
  const [threadRefresh, setThreadRefresh] = useState(0);
  const [error, setError] = useState("");
  const mounted = useRef(false);
  const listRequest = useRef<AbortController | null>(null);
  const sendRequests = useRef(new Map<string, AbortController>());
  const threadVersions = useRef<Record<string, number>>({});

  const loadConversations = useCallback(async () => {
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;
    setLoading(true);
    setError("");
    try {
      const result = await dashboardJson<{ classrooms: RoomSummary[] }>(
        "/api/classrooms",
        controller.signal,
        accountId,
      );
      const rooms = (result.classrooms ?? []).filter(
        (room) => room.role === "student" && room.status === "approved",
      );
      const previews = await Promise.all(
        rooms.map(async (room) => {
          try {
            const response = await fetch(
              `/api/classrooms/${encodeURIComponent(room.id)}/messages?preview=1`,
              { cache: "no-store", signal: controller.signal, headers: { "X-SAT-Account": accountId } },
            );
            const data = await response.json();
            if (!response.ok)
              throw new Error(data.error || "Could not load conversation.");
            if (!Array.isArray(data.thread?.messages))
              throw new Error("Could not load conversation.");
            return {
              room,
              lastMessage: data.thread.messages.at(-1) ?? null,
              unreadCount: data.unreadCount ?? 0,
            } satisfies ConversationPreview;
          } catch {
            return {
              room,
              lastMessage: null,
              unreadCount: null,
            } satisfies ConversationPreview;
          }
        }),
      );
      if (!mounted.current || controller.signal.aborted) return;
      setConversations(previews);
      const availableRooms = new Set(rooms.map((room) => room.id));
      setRequestedRoomId(current => current || previews[0]?.room.id || "");
      setThreads((current) =>
        Object.fromEntries(
          Object.entries(current).filter(([id]) => availableRooms.has(id)),
        ),
      );
      if (previews.some((preview) => preview.unreadCount === null))
        setError(
          "Some conversation previews could not be loaded. Open a conversation or refresh to try again.",
        );
    } catch (cause) {
      if (mounted.current && !controller.signal.aborted)
        setError(
          cause instanceof Error
            ? cause.message
            : "Could not load your conversations.",
        );
    } finally {
      if (mounted.current && !controller.signal.aborted) setLoading(false);
    }
  }, [accountId]);

  useEffect(() => {
    mounted.current = true;
    const requests=sendRequests.current;
    void loadConversations();
    return () => {
      mounted.current = false;
      listRequest.current?.abort();
      for (const request of requests.values()) request.abort();
    };
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedRoomId) return;
    const roomId = selectedRoomId;
    const controller = new AbortController();
    let pending = false;
    const refreshThread = async () => {
      // A hidden browser tab must not mark newly arriving messages as read.
      if (pending || document.visibilityState === "hidden") return;
      pending = true;
      const version = (threadVersions.current[roomId] ?? 0) + 1;
      threadVersions.current[roomId] = version;
      setThreads((current) => ({
        ...current,
        [roomId]: {
          ...(current[roomId] ?? emptyThread()),
          loading: true,
          error: "",
        },
      }));
      try {
        const response = await fetch(
          `/api/classrooms/${encodeURIComponent(roomId)}/messages`,
          { cache: "no-store", signal: controller.signal, headers: { "X-SAT-Request": "1", "X-SAT-Account": accountId } },
        );
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.error || "Could not open this conversation.");
        if (
          !Array.isArray(data.thread?.messages) ||
          typeof data.viewerId !== "string"
        )
          throw new Error("Could not open this conversation.");
        if (
          !controller.signal.aborted &&
          version === threadVersions.current[roomId]
        ) {
          setThreads((current) => ({
            ...current,
            [roomId]: {
              messages: data.thread.messages,
              viewerId: data.viewerId,
              loaded: true,
              loading: false,
              error: "",
            },
          }));
          setConversations((current) =>
            current.map((item) =>
              item.room.id === roomId
                ? {
                    ...item,
                    lastMessage: data.thread.messages.at(-1) ?? null,
                    unreadCount: 0,
                  }
                : item,
            ),
          );
        }
      } catch (cause) {
        if (
          !controller.signal.aborted &&
          version === threadVersions.current[roomId]
        )
          setThreads((current) => ({
            ...current,
            [roomId]: {
              ...(current[roomId] ?? emptyThread()),
              loading: false,
              error:
                cause instanceof Error
                  ? cause.message
                  : "Could not open this conversation.",
            },
          }));
      } finally {
        pending = false;
      }
    };
    void refreshThread();
    const poll = window.setInterval(() => void refreshThread(), 15000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refreshThread();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      controller.abort();
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [accountId, selectedRoomId, threadRefresh]);

  const thread = threads[selectedRoomId];
  const messages = thread?.messages ?? [];
  const viewerId = thread?.viewerId ?? "";
  const draft = drafts[selectedRoomId] ?? "";
  const sending = sendingRooms.has(selectedRoomId);
  const sendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    const roomId = selectedRoomId;
    const body = drafts[roomId] ?? "";
    if (
      !body.trim() ||
      !roomId ||
      !threads[roomId]?.loaded ||
      sendRequests.current.has(roomId)
    )
      return;
    const controller = new AbortController();
    sendRequests.current.set(roomId, controller);
    setSendingRooms((current) => new Set([...current, roomId]));
    try {
      const response = await fetch(
        `/api/classrooms/${encodeURIComponent(roomId)}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-SAT-Request": "1", "X-SAT-Account": accountId },
          body: JSON.stringify({ body }),
          signal: controller.signal,
        },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Message could not be sent.");
      if (!data.message || typeof data.message.id !== "string")
        throw new Error(
          "The message response could not be confirmed. Refresh the conversation before trying again.",
        );
      if (!mounted.current || controller.signal.aborted) return;
      // A GET started before this send must not overwrite the confirmed message.
      threadVersions.current[roomId] =
        (threadVersions.current[roomId] ?? 0) + 1;
      setThreads((current) => {
        const previous = current[roomId] ?? emptyThread();
        const updated = [
          ...previous.messages.filter(
            (message) => message.id !== data.message.id,
          ),
          data.message as ClassroomDirectMessage,
        ]
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          .slice(-200);
        return {
          ...current,
          [roomId]: {
            ...previous,
            messages: updated,
            loading: false,
            error: "",
          },
        };
      });
      setDrafts((current) =>
        current[roomId] === body ? { ...current, [roomId]: "" } : current,
      );
      await loadConversations();
    } catch (cause) {
      if (mounted.current && !controller.signal.aborted)
        onToast(
          cause instanceof Error ? cause.message : "Message could not be sent.",
          true,
        );
    } finally {
      sendRequests.current.delete(roomId);
      if (mounted.current)
        setSendingRooms((current) => {
          const next = new Set(current);
          next.delete(roomId);
          return next;
        });
    }
  };

  return (
    <div
      className="dash-page role-operation-page"
      style={{ maxWidth: 1000, margin: "0 auto" }}
    >
      <header className="role-operation-header">
        <div>
          <h2>Instructor messages</h2>
          <p>Message your instructor privately in each approved classroom.</p>
        </div>
        <button
          type="button"
          className="btn secondary"
          onClick={() => {
            void loadConversations();
            setThreadRefresh((value) => value + 1);
          }}
          disabled={loading}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </header>
      {error && (
        <p className="dash-warning" role="alert">
          {error}
        </p>
      )}
      {!loading && !error && requestedRoomId && !selected && (
        <p role="alert" className="dash-warning">
          This conversation is no longer available. Check your classroom enrollment.
        </p>
      )}
      {loading && conversations.length === 0 ? (
        <p className="card role-operation-status" role="status">
          Loading your conversations…
        </p>
      ) : error && conversations.length === 0 ? (
        <p className="card role-operation-status">
          Your conversations are unavailable. Refresh to try again.
        </p>
      ) : conversations.length === 0 ? (
        <div
          className="card role-operation-empty"
          style={{ textAlign: "center", padding: 44 }}
        >
          <MessageCircle
            size={34}
            style={{ color: "var(--muted)", margin: "0 auto 12px" }}
          />
          <h3>No instructor conversations yet</h3>
          <p>
            Request to join a classroom. Once your instructor approves, you can start a private conversation.
          </p>
          <button
            type="button"
            className="btn primary"
            onClick={() => onNavigate("classrooms")}
          >
            View classrooms
          </button>
        </div>
      ) : (
        <section className="card" style={{ padding: 18 }}>
          <div className="student-private-messages-layout">
            <nav
              className="student-private-messages-list"
              aria-label="Instructor conversations"
            >
              {conversations.map(({ room, lastMessage, unreadCount }) => (
                <button
                  key={room.id}
                  type="button"
                  ref={selectedRoomId === room.id ? activeConversation : undefined}
                  aria-pressed={selectedRoomId === room.id}
                  className={
                    selectedRoomId === room.id ? "btn secondary" : "btn ghost"
                  }
                  onClick={() => setRequestedRoomId(room.id)}
                  style={{ textAlign: "left", display: "grid", gap: 3 }}
                >
                  <strong>{room.teacherName}</strong>
                  <span style={{ fontSize: ".8rem", opacity: 0.8 }}>
                    {room.name}
                  </span>
                  {unreadCount !== null && unreadCount > 0 && (
                    <span className="tag">{unreadCount} unread</span>
                  )}
                  {unreadCount === null && <small>Preview unavailable</small>}
                  {lastMessage && (
                    <small
                      style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {lastMessage.body}
                    </small>
                  )}
                </button>
              ))}
            </nav>
            {!selected ? (
              <p role="status">Choose another classroom to open its conversation.</p>
            ) : <section
              className="student-private-messages-thread"
              aria-label={`Conversation with ${selected?.room.teacherName ?? "instructor"}`}
            >
              <header>
                <span className="tag">
                  <User size={13} />{" "}
                  {selected?.room.teacherName ?? "Instructor"}
                </span>
                <span style={{ color: "var(--v2-muted)", fontSize: ".82rem" }}>
                  {selected?.room.name}
                </span>
                <button
                  type="button"
                  className="btn ghost small"
                  onClick={() => selected && openClassroom(selected.room.id)}
                >
                  Open classroom
                </button>
              </header>
              {thread?.error && (
                <div className="dash-warning" role="alert">
                  <p>{thread.error}</p>
                  <button
                    type="button"
                    className="btn secondary small"
                    onClick={() => setThreadRefresh((value) => value + 1)}
                  >
                    Retry conversation
                  </button>
                </div>
              )}
              <div
                aria-live="polite"
                style={{
                  minHeight: 280,
                  maxHeight: 440,
                  overflowY: "auto",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  padding: 14,
                  border: "1px solid var(--v2-border)",
                  borderRadius: 12,
                  background: "var(--v2-subtle)",
                }}
              >
                {!thread?.loaded ? (
                  <p role="status">
                    {thread?.error
                      ? "Retry to load this conversation."
                      : "Loading conversation…"}
                  </p>
                ) : messages.length === 0 ? (
                  <p
                    style={{
                      color: "var(--v2-muted)",
                      margin: "auto",
                      textAlign: "center",
                    }}
                  >
                    Write a private message to start the conversation.
                  </p>
                ) : (
                  messages.map((message) => (
                    <article
                      key={message.id}
                      style={{
                        alignSelf:
                          message.senderId === viewerId
                            ? "flex-end"
                            : "flex-start",
                        maxWidth: "88%",
                        background: "var(--card)",
                        border: "1px solid var(--v2-border)",
                        borderRadius: 12,
                        padding: "9px 12px",
                      }}
                    >
                      <strong
                        style={{
                          display: "block",
                          fontSize: ".78rem",
                          marginBottom: 4,
                        }}
                      >
                        {message.senderName}
                      </strong>
                      <p
                        style={{
                          whiteSpace: "pre-wrap",
                          overflowWrap: "anywhere",
                          margin: 0,
                        }}
                      >
                        {message.body}
                      </p>
                      <small style={{ color: "var(--v2-muted)" }}>
                        {new Date(message.createdAt).toLocaleString("en-US")}
                      </small>
                    </article>
                  ))
                )}
              </div>
              <form
                onSubmit={sendMessage}
                style={{ display: "flex", gap: 8, marginTop: 10 }}
              >
                <textarea
                  aria-label="Write a private message"
                  value={draft}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    setDrafts((current) => ({
                      ...current,
                      [selectedRoomId]: value,
                    }));
                  }}
                  maxLength={2000}
                  rows={2}
                  placeholder="Write a message…"
                  style={{ flex: 1, minWidth: 0, resize: "vertical" }}
                />
                <button
                  className="btn primary"
                  type="submit"
                  disabled={sending || !draft.trim() || !thread?.loaded}
                >
                  <Send size={15} /> {sending ? "Sending…" : "Send"}
                </button>
              </form>
            </section>}
          </div>
        </section>
      )}
    </div>
  );
}
