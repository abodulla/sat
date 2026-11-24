"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  BookMarked,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileCheck2,
  HeartHandshake,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type { Data } from "@/lib/core";
import type { Page } from "@/features/studio/model";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";
import type { RoomSummary, RoomDetail } from "@/features/classrooms/types";

type Props = {
  data: Data;
  onNavigate: (page: Page) => void;
  openClassroom: (id: string, assignmentId?: string) => void;
};

type NotificationItem = {
  id: string;
  type: "exam" | "assignment" | "mistake" | "task" | "parent";
  title: string;
  description: string;
  date: string;
  actionLabel: string;
  onAction: () => void;
  read?: boolean;
};

export function StudentNotificationsView({
  data,
  onNavigate,
  openClassroom,
}: Props) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const list: NotificationItem[] = [];

    // 1. Active exam notification
    if (data.activeExam) {
      list.push({
        id: "active-exam-" + data.activeExam.id,
        type: "exam",
        title: "Active SAT Exam Attempt in Progress",
        description: `You have an unfinished attempt in Module ${(data.activeExam.moduleIndex ?? 0) + 1}. All answers are safely autosaved.`,
        date: "Current session",
        actionLabel: "Resume exam",
        onAction: () => onNavigate("exams"),
      });
    }

    // 2. Unresolved mistakes
    const missedCount = data.practices.reduce(
      (sum, p) => sum + (p.review?.filter((r) => !r.isCorrect).length ?? 0),
      0,
    );
    if (missedCount > 0) {
      list.push({
        id: "mistake-review",
        type: "mistake",
        title: `${missedCount} Missed Questions in Notebook`,
        description:
          "Revisit your incorrect answers to master the underlying concepts and improve readiness.",
        date: "Ongoing learning",
        actionLabel: "Open Mistake-to-Mastery",
        onAction: () => onNavigate("mistakes"),
      });
    }

    // 3. Open study planner tasks
    const openTasks = data.tasks.filter((t) => !t.done);
    if (openTasks.length > 0) {
      list.push({
        id: "open-tasks",
        type: "task",
        title: `${openTasks.length} Planned Study Tasks`,
        description: `Next task: "${openTasks[0].title}". Stay on track with your personalized daily goals.`,
        date: "Study planner",
        actionLabel: "View planner",
        onAction: () => onNavigate("plan"),
      });
    }

    // 4. Fetch classroom assignments
    dashboardJson<{ classrooms: RoomSummary[] }>(
      "/api/classrooms",
      new AbortController().signal,
    )
      .then(async (res) => {
        const studentRooms = (res.classrooms || []).filter(
          (c) => c.role === "student" && c.status !== "pending",
        );
        for (const room of studentRooms) {
          try {
            const detailRes = await dashboardJson<{ room: RoomDetail }>(
              `/api/classrooms/${encodeURIComponent(room.id)}`,
              new AbortController().signal,
            );
            if (detailRes.room?.assignments) {
              const submittedIds = new Set(
                detailRes.room.submissions.map((s) => s.assignmentId),
              );
              const pendingAssignments = detailRes.room.assignments.filter(
                (a) => !submittedIds.has(a.id),
              );
              for (const a of pendingAssignments) {
                list.push({
                  id: "assignment-" + a.id,
                  type: "assignment",
                  title: `Assignment: ${a.title}`,
                  description: `${room.name} · ${a.dueAt ? `Due ${new Date(a.dueAt).toLocaleDateString()}` : "No deadline set"}`,
                  date: a.dueAt || "Upcoming",
                  actionLabel: "Start assignment",
                  onAction: () => openClassroom(room.id, a.id),
                });
              }
            }
          } catch {
            // continue
          }
        }
        setItems([...list]);
      })
      .catch(() => {
        setItems([...list]);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [data]);

  const markAllRead = () => {
    setReadIds(new Set(items.map((i) => i.id)));
  };

  const visibleItems = items.filter((item) => {
    if (filter === "unread") return !readIds.has(item.id);
    return true;
  });

  const getIcon = (type: NotificationItem["type"]) => {
    switch (type) {
      case "exam":
        return <FileCheck2 size={18} style={{ color: "var(--v2-accent)" }} />;
      case "assignment":
        return <ClipboardCheck size={18} style={{ color: "#10b981" }} />;
      case "mistake":
        return <BookMarked size={18} style={{ color: "#ef4444" }} />;
      case "task":
        return <Calendar size={18} style={{ color: "#f59e0b" }} />;
      case "parent":
        return <HeartHandshake size={18} style={{ color: "#8b5cf6" }} />;
    }
  };

  return (
    <div
      className="dash-page role-operation-page"
      style={{ maxWidth: 960, margin: "0 auto" }}
    >
      <header className="role-operation-header">
        <div>
          <span className="role-operation-eyebrow">
            PERSONAL / ACTIVITY ALERTS
          </span>
          <h2>Notifications Center</h2>
          <p>
            Real updates on your assignments, active exams, homework feedback,
            and study milestones.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          {items.length > 0 && (
            <button
              type="button"
              className="btn secondary"
              onClick={markAllRead}
            >
              <CheckCircle2 size={15} /> Mark all read
            </button>
          )}
        </div>
      </header>

      {/* Filter tab bar */}
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <button
          type="button"
          className={`btn small ${filter === "all" ? "primary" : "secondary"}`}
          onClick={() => setFilter("all")}
        >
          All alerts ({items.length})
        </button>
        <button
          type="button"
          className={`btn small ${filter === "unread" ? "primary" : "secondary"}`}
          onClick={() => setFilter("unread")}
        >
          Unread ({items.filter((i) => !readIds.has(i.id)).length})
        </button>
      </div>

      {loading && (
        <p className="card role-operation-status" role="status">
          Checking your latest activity...
        </p>
      )}

      {!loading && visibleItems.length === 0 && (
        <div
          className="card role-operation-empty"
          style={{ textAlign: "center", padding: 44 }}
        >
          <Bell
            size={34}
            style={{ color: "var(--muted)", margin: "0 auto 12px" }}
          />
          <h3>All caught up!</h3>
          <p>
            You have no unread notifications or urgent study alerts at this
            time.
          </p>
        </div>
      )}

      {!loading && visibleItems.length > 0 && (
        <div style={{ display: "grid", gap: 12 }}>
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
                    minWidth: 260,
                    flex: 1,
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

                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span
                    style={{ fontSize: "0.8rem", color: "var(--v2-muted)" }}
                  >
                    {item.date}
                  </span>
                  <button
                    type="button"
                    className="btn primary small"
                    onClick={() => {
                      setReadIds((prev) => new Set(prev).add(item.id));
                      item.onAction();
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
