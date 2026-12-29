"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bell,
  BookMarked,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  HeartHandshake,
  MessageCircle,
  Trophy,
} from "lucide-react";
import { determineBadges } from "@/lib/academy";
import type { ConsentResponse } from "@/features/connections/types";
import { reminderEnabled, reminderLabels, type Reminder } from "@/lib/domain/study-options";
import type { Data } from "@/lib/core";
import { ApiError } from "@/lib/client/api";
import type { Page } from "@/features/studio/model";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";
import type { RoomSummary, RoomDetail } from "@/features/classrooms/types";
import { completedMistakes } from "@/lib/domain/completed-mistakes";

type Props = {
  accountId: string;
  data: Data;
  changeData: (update:(previous:Data)=>Data)=>void;
  onNavigate: (page: Page) => void;
  openStudyTask: (id: string) => void;
  openClassroom: (id: string, assignmentId?: string) => void;
  openMessages: (id: string) => void;
};

type NotificationItem = {
  id: string;
  type: Reminder | "exam" | "assignment";
  title: string;
  description: string;
  date: string;
  actionLabel: string;
  onAction: () => void;
};

type NotificationStateResponse = {
  readIds: string[];
};

export function StudentNotificationsView({
  accountId,
  data,
  changeData,
  onNavigate,
  openStudyTask,
  openClassroom,
  openMessages,
}: Props) {
  const [allItems, setItems] = useState<NotificationItem[]>([]);
  const [retry, setRetry] = useState(0);
  const items = allItems.filter(item => reminderEnabled(data.studyOptions, item.type))
    .sort((a, b) => {
      const priority = (type: NotificationItem["type"]) => type === "exam" ? 0 : type === "assignment" ? 1 : 2;
      return priority(a.type) - priority(b.type) || (a.type === "assignment" && b.type === "assignment"
        ? a.date.localeCompare(b.date) : 0);
    });
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [savingReadState, setSavingReadState] = useState(false);
  const [stateError, setStateError] = useState("");
  const [loadError, setLoadError] = useState("");
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    const abort = new AbortController();
    let live = true;

    async function load() {
      setLoading(true);
      setItems([]);
      setLoadError("");
      setStateError("");
      const list: NotificationItem[] = [];
      const unavailable = new Set<string>();
      // A temporary outage in one feed should not hide updates from the others.
      // Keep authorization and account errors on the existing failure path.
      function failedFeed(name: string, error: unknown) {
        if (error instanceof ApiError && error.status < 500) throw error;
        unavailable.add(name);
        return null;
      }

      if (data.activeExam) {
        list.push({
          id: "active-exam-" + data.activeExam.id,
          type: "exam",
          title: "SAT exam in progress",
          description: "Resume this attempt to check its current timer and saved-answer status.",
          date: "Current session",
          actionLabel: "Resume exam",
          onAction: () => onNavigate("exams"),
        });
      }

      for (const badge of determineBadges(data).filter(badge => badge.earned)) {
        list.push({
          id: "milestone-" + badge.label.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          type: "milestone",
          title: "Milestone reached · " + badge.label,
          description: badge.detail,
          date: "Study progress",
          actionLabel: "View achievements",
          onAction: () => onNavigate("insights"),
        });
      }

      const missedQuestions = completedMistakes(data);
      const missedCount = missedQuestions.length;
      if (missedCount > 0) {
        const latest = missedQuestions[0];
        list.push({
          id: `mistake-review-${missedCount}-${latest.session.source}-${Date.parse(latest.session.date)}`,
          type: "mistake",
          title: `${missedCount} question${missedCount === 1 ? "" : "s"} to review`,
          description:
            "Check mistakes, guesses and flagged questions from completed sessions.",
          date: latest.session.date,
          actionLabel: "Open Mistake-to-Mastery",
          onAction: () => onNavigate("mistakes"),
        });
      }

      const openTasks = data.tasks.filter(task => !task.done && task.generatedPlan?.kind !== "assignment")
        .sort((a, b) => (a.scheduledFor ?? "9999").localeCompare(b.scheduledFor ?? "9999"));
      if (openTasks.length > 0) {
        list.push({
          id: `open-tasks-${openTasks.length}-${openTasks[0].id}`,
          type: "task",
          title: `${openTasks.length} open study task${openTasks.length === 1 ? "" : "s"}`,
          description: `Next task: "${openTasks[0].title}"`,
          date: "Study planner",
          actionLabel: "View planner",
          onAction: () => openStudyTask(openTasks[0].id),
        });
      }

      try {
        const [classroomResponse, notificationState, family] = await Promise.all([
          dashboardJson<{ classrooms: RoomSummary[] }>("/api/classrooms", abort.signal, accountId)
            .catch(error => failedFeed("classroom updates", error)),
          dashboardJson<NotificationStateResponse>("/api/student/notifications", abort.signal, accountId)
            .catch(error => failedFeed("read status", error)),
          dashboardJson<ConsentResponse>("/api/consent-links?kind=parent", abort.signal, accountId)
            .catch(error => failedFeed("parent requests", error)),
        ]);
        if (!live) return;
        if (notificationState) setReadIds(new Set(notificationState.readIds ?? []));
        for (const link of family?.links ?? []) {
          if (link.status !== "pending") continue;
          list.push({
            id: "family-" + link.id,
            type: "parent",
            title: "Parent connection request",
            description: "Review the request and decide what to share.",
            date: link.requestedAt,
            actionLabel: "Review request",
            onAction: () => onNavigate("student-parent-access"),
          });
        }

        // Only preview approved classrooms. The endpoints recheck current access.
        const studentRooms = (classroomResponse?.classrooms ?? []).filter(
          (room) => room.role === "student" && room.status === "approved",
        );
        const messagePreviews = await Promise.all(
          studentRooms.map(async (room) => {
            try {
              const result = await dashboardJson<{
                unreadCount: number;
                thread: { messages: { id: string; createdAt: string }[] };
              }>(
                `/api/classrooms/${encodeURIComponent(room.id)}/messages?preview=1`,
                abort.signal, accountId,
              );
              return { room, unreadCount: Number(result.unreadCount ?? 0), lastMessage: result.thread.messages.at(-1) ?? null };
            } catch {
              unavailable.add("message previews");
              return null;
            }
          }),
        );
        for (const preview of messagePreviews) {
          if (!preview || preview.unreadCount < 1) continue;
          list.push({
            id: `private-message-${preview.room.id}-${preview.unreadCount}-${preview.lastMessage?.id ?? "new"}`,
            type: "message",
            title: `${preview.unreadCount} unread private message${preview.unreadCount === 1 ? "" : "s"}`,
            description: `${preview.room.teacherName} · ${preview.room.name}`,
            date: preview.lastMessage?.createdAt ?? "New message",
            actionLabel: "Open messages",
            onAction: () => openMessages(preview.room.id),
          });
        }

        // Message alerts are actionable on their own. Render them as soon as
        // their lightweight previews arrive instead of waiting for every
        // classroom detail request (announcements and assignment summaries).
        if (!live) return;
        setItems([...list]);

        const roomDetails = await Promise.all(
          studentRooms.map(async (room) => {
            try {
              const response = await dashboardJson<{ room: RoomDetail }>(
                `/api/classrooms/${encodeURIComponent(room.id)}`,
                abort.signal,
                accountId,
              );
              return { room, detail: response.room };
            } catch {
              unavailable.add("classroom updates");
              return null;
            }
          }),
        );

        if (!live) return;
        if (unavailable.size) {
          const missing = new Intl.ListFormat("en-US").format([...unavailable]);
          setLoadError(`Could not load ${missing}.`);
        }
        for (const result of roomDetails) {
          if (!result?.detail) continue;
          const { room, detail } = result;
          for (const announcement of detail.announcements ?? []) {
            list.push({
              id: `announcement-${room.id}-${announcement.id}`,
              type: "announcement",
              title: announcement.title,
              description: `${room.name} · ${announcement.body}`,
              date: announcement.createdAt,
              actionLabel: "Open classroom",
              onAction: () => openClassroom(room.id),
            });
          }

          const submittedIds = new Set(
            detail.submissions.map((submission) => submission.assignmentId),
          );
          for (const assignment of detail.assignments ?? []) {
            if (submittedIds.has(assignment.id)) continue;
            list.push({
              id: "assignment-" + assignment.id,
              type: "assignment",
              title: `Assignment: ${assignment.title}`,
              description: `${room.name} · ${assignment.dueAt ? `Due ${new Date(assignment.dueAt).toLocaleDateString("en-US")}` : "No deadline set"}`,
              date: assignment.dueAt || assignment.createdAt,
              actionLabel: "Start assignment",
              onAction: () => openClassroom(room.id, assignment.id),
            });
          }
        }
      } catch (error) {
        if (!live || abort.signal.aborted) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Some classroom or notification updates could not be loaded.",
        );
      } finally {
        if (live) {
          setItems(list);
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      mounted.current = false;
      live = false;
      abort.abort();
    };
  // The controller supplies navigation callbacks as fresh functions on each
  // render. Reload only when the underlying workspace snapshot changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, data.practices, data.mockExams, data.tasks, data.tests, data.activeExam, retry]);

  const persistRead = async (ids: string[], action: "mark-read" | "mark-all-read") => {
    setSavingReadState(true);
    setStateError("");
    try {
      const response = await fetch("/api/student/notifications", {
        method: "PUT",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "X-SAT-Request": "1",
          "X-SAT-Account": accountId,
        },
        body: JSON.stringify(
          action === "mark-read"
            ? { action, id: ids[0] }
            : { action, ids },
        ),
      });
      const result = (await response.json()) as {
        readIds?: string[];
        error?: string;
      };
      if (!response.ok) throw new Error(result.error ?? "Could not save notification status.");
      setReadIds((previous) =>
        new Set([...previous, ...(result.readIds ?? [])]),
      );
    } catch (error) {
      setStateError(
        error instanceof Error ? error.message : "Could not save notification status.",
      );
    } finally {
      setSavingReadState(false);
    }
  };

  const markAllRead = () => {
    void persistRead(items.map((item) => item.id), "mark-all-read");
  };

  const visibleItems = items.filter(
    (item) => filter !== "unread" || !readIds.has(item.id),
  );

  const getIcon = (type: NotificationItem["type"]) => {
    switch (type) {
      case "milestone":
        return <Trophy size={18} />;
      case "exam":
        return <FileCheck2 size={18} style={{ color: "var(--v2-accent)" }} />;
      case "assignment":
        return <ClipboardCheck size={18} style={{ color: "#10b981" }} />;
      case "announcement":
        return <Bell size={18} style={{ color: "#6366f1" }} />;
      case "mistake":
        return <BookMarked size={18} style={{ color: "#ef4444" }} />;
      case "task":
        return <Calendar size={18} style={{ color: "#f59e0b" }} />;
      case "parent":
        return <HeartHandshake size={18} style={{ color: "#8b5cf6" }} />;
      case "message":
        return <MessageCircle size={18} style={{ color: "var(--v2-accent)" }} />;
    }
  };

  return (
    <div
      className="dash-page role-operation-page"
      style={{ maxWidth: 960, margin: "0 auto" }}
    >
      <header className="role-operation-header">
        <div>
          <h2>Notifications</h2>
          <p>Check your study tasks, assignments and instructor messages.</p>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          {!loading && !loadError && items.some((item) => !readIds.has(item.id)) && (
            <button
              type="button"
              className="btn secondary"
              onClick={markAllRead}
              disabled={savingReadState}
            >
              <CheckCircle2 size={15} />
              {savingReadState ? "Saving..." : "Mark all read"}
            </button>
          )}
        </div>
      </header>
      <details className="card" style={{marginBottom:16}}>
        <summary style={{cursor:"pointer"}}>Reminder preferences</summary>
        <p>Choose your in-app alerts. Class deadlines and unfinished exam reminders stay visible.</p>
        {(Object.keys(reminderLabels) as Reminder[]).map(id=><label className="checkline" key={id}>
          <input type="checkbox" checked={!data.studyOptions?.hidden?.includes(id)} onChange={e=>{
            const enabled=e.target.checked;
            changeData(d=>{
              const hidden=(d.studyOptions?.hidden??[]).filter(x=>x!==id);
              return {...d,studyOptions:{...d.studyOptions,hidden:enabled?hidden:[...hidden,id]}};
            });
          }}/> {reminderLabels[id]}
        </label>)}
        <label className="checkline"><input type="checkbox" checked={data.studyOptions?.streaks !== false} onChange={e=>{
          const streaks=e.target.checked;
          changeData(d=>({...d,studyOptions:{...d.studyOptions,streaks}}));
        }}/> Show study and answer streaks</label>
        <label className="checkline"><input type="checkbox" checked={data.studyOptions?.quiet??false} onChange={e=>{
          const quiet=e.target.checked;
          changeData(d=>({...d,studyOptions:{...d.studyOptions,quiet}}));
        }}/> Quiet study · pause optional alerts and streaks</label>
      </details>

      {data.studyOptions?.quiet && <p role="status">Quiet study is on. Classroom assignments and unfinished exams still appear here.</p>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        <button
          type="button"
          className={`btn small ${filter === "all" ? "primary" : "secondary"}`}
          aria-pressed={filter === "all"}
          onClick={() => setFilter("all")}
        >
          All alerts ({items.length})
        </button>
        <button
          type="button"
          className={`btn small ${filter === "unread" ? "primary" : "secondary"}`}
          aria-pressed={filter === "unread"}
          onClick={() => setFilter("unread")}
        >
          Unread ({items.filter((item) => !readIds.has(item.id)).length})
        </button>
      </div>

      {loadError && (
        <div className="card role-operation-status" role="alert">
          <p>{loadError}</p>
          <button type="button" className="btn secondary small" disabled={savingReadState}
            onClick={() => setRetry(value => value + 1)}>
            Retry updates
          </button>
        </div>
      )}

      {stateError && (
        <p className="card role-operation-status" role="alert">
          {stateError} <button type="button" className="btn secondary small" onClick={() => setRetry(n => n + 1)}>Refresh alerts</button>
        </p>
      )}

      {loading && (
        <p className="card role-operation-status" role="status">
          Checking your latest activity...
        </p>
      )}

      {!loading && !loadError && !stateError && visibleItems.length === 0 && (
        <div
          className="card role-operation-empty"
          style={{ textAlign: "center", padding: 44 }}
        >
          <Bell
            size={34}
            style={{ color: "var(--muted)", margin: "0 auto 12px" }}
          />
          <h3>{filter === "unread" ? "You're all caught up!" : "All caught up!"}</h3>
          <p>
            {filter === "unread"
              ? "You have no unread notifications."
              : "There are no current study or classroom alerts."}
          </p>
        </div>
      )}

      {visibleItems.length > 0 && (
        <div className="student-alerts">
          {visibleItems.map((item) => {
            const isRead = readIds.has(item.id);
            return (
              <article
                key={item.id}
                className="card"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 16,
                  padding: "16px 20px",
                  background: isRead ? "var(--v2-surface)" : "var(--v2-subtle)",
                  opacity: isRead ? 0.75 : 1,
                  borderLeft: `4px solid ${isRead ? "var(--v2-border)" : "var(--v2-accent)"}`,
                  flexWrap: "wrap",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    minWidth: 0,
                    flex: "1 1 260px",
                  }}
                >
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 10,
                      background: "rgba(38, 59, 101, 0.08)",
                      display: "grid",
                      placeItems: "center",
                      flexShrink: 0,
                    }}
                  >
                    {getIcon(item.type)}
                  </div>
                  <div>
                    <strong style={{ display: "block", fontSize: "0.96rem" }}>
                      {item.title}
                    </strong>
                    <p
                      style={{
                        margin: "2px 0 0",
                        color: "var(--v2-muted)",
                        fontSize: "0.88rem",
                      }}
                    >
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="student-alert-actions">
                  <span style={{ fontSize: "0.8rem", color: "var(--v2-muted)" }}>
                    {Number.isFinite(Date.parse(item.date))
                      ? new Date(item.date).toLocaleDateString("en-US")
                      : item.date}
                  </span>
                  <button
                    type="button"
                    className="btn primary small"
                    disabled={savingReadState}
                    onClick={() => {
                      void persistRead([item.id], "mark-read").finally(() => {
                        if (mounted.current) item.onAction();
                      });
                    }}
                  >
                    {item.actionLabel} <ChevronRight size={14} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
