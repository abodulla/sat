"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  ChevronRight,
  MessageSquare,
  RefreshCw,
  School,
  Sparkles,
  User,
} from "lucide-react";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";
import type { RoomSummary, RoomDetail } from "@/features/classrooms/types";
import type { Page } from "@/features/studio/model";

type Props = {
  openClassroom: (id: string, assignmentId?: string) => void;
  onNavigate: (page: Page) => void;
  onToast: (msg: string, error?: boolean) => void;
};

type AnnouncementItem = {
  id: string;
  roomId: string;
  roomName: string;
  teacherName: string;
  title: string;
  body: string;
  createdAt: string;
};

export function StudentMessagesView({
  openClassroom,
  onNavigate,
  onToast,
}: Props) {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadMessages = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await dashboardJson<{ classrooms: RoomSummary[] }>(
        "/api/classrooms",
        new AbortController().signal,
      );
      const studentRooms = (res.classrooms || []).filter(
        (c) => c.role === "student" && c.status !== "pending",
      );

      // Fetch room details for each to get announcements
      const items: AnnouncementItem[] = [];
      for (const room of studentRooms) {
        try {
          const detailRes = await dashboardJson<{ room: RoomDetail }>(
            `/api/classrooms/${encodeURIComponent(room.id)}`,
            new AbortController().signal,
          );
          if (detailRes.room?.announcements) {
            for (const a of detailRes.room.announcements) {
              items.push({
                id: a.id,
                roomId: room.id,
                roomName: room.name,
                teacherName: room.teacherName || "Instructor",
                title: a.title,
                body: a.body,
                createdAt: a.createdAt,
              });
            }
          }
        } catch {
          // continue
        }
      }

      // Sort newest first
      items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      setAnnouncements(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load messages.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMessages();
  }, []);

  return (
    <div
      className="dash-page role-operation-page"
      style={{ maxWidth: 960, margin: "0 auto" }}
    >
      <header className="role-operation-header">
        <div>
          <span className="role-operation-eyebrow">
            MY CLASSROOM / COMMUNICATIONS
          </span>
          <h2>Classroom Messages & Updates</h2>
          <p>
            Stay up to date with announcements and direct updates from your SAT
            instructors.
          </p>
        </div>
        <button
          type="button"
          className="btn secondary"
          onClick={loadMessages}
          disabled={loading}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </header>

      {loading && (
        <p className="card role-operation-status" role="status">
          Loading announcements and teacher updates...
        </p>
      )}

      {error && (
        <p className="dash-warning" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && announcements.length === 0 && (
        <div
          className="card role-operation-empty"
          style={{ textAlign: "center", padding: 44 }}
        >
          <MessageSquare
            size={34}
            style={{ color: "var(--muted)", margin: "0 auto 12px" }}
          />
          <h3>No announcements yet</h3>
          <p>
            When your teachers publish announcements in your enrolled
            classrooms, they will appear here.
          </p>
          <button
            type="button"
            className="btn primary"
            onClick={() => onNavigate("classrooms")}
          >
            View classrooms
          </button>
        </div>
      )}

      {!loading && !error && announcements.length > 0 && (
        <div style={{ display: "grid", gap: 14 }}>
          {announcements.map((msg) => (
            <article
              key={msg.id}
              className="card"
              style={{ padding: "18px 22px" }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 12,
                  marginBottom: 10,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: "50%",
                      background: "rgba(38, 59, 101, 0.12)",
                      color: "var(--v2-navy)",
                      display: "grid",
                      placeItems: "center",
                      fontWeight: 750,
                    }}
                  >
                    <User size={16} />
                  </div>
                  <div>
                    <strong style={{ fontSize: "0.95rem" }}>
                      {msg.teacherName}
                    </strong>
                    <span style={{ margin: "0 6px", color: "var(--v2-muted)" }}>
                      ·
                    </span>
                    <span className="tag" style={{ fontSize: "0.78rem" }}>
                      {msg.roomName}
                    </span>
                  </div>
                </div>

                <span style={{ fontSize: "0.82rem", color: "var(--v2-muted)" }}>
                  {new Date(msg.createdAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              </div>

              <h3
                style={{
                  fontSize: "1.1rem",
                  marginBottom: 8,
                  color: "var(--v2-foreground)",
                }}
              >
                {msg.title}
              </h3>

              <p
                style={{
                  fontSize: "0.94rem",
                  lineHeight: 1.6,
                  color: "var(--v2-foreground)",
                  whiteSpace: "pre-wrap",
                  margin: "0 0 14px",
                }}
              >
                {msg.body}
              </p>

              <div
                style={{
                  borderTop: "1px solid var(--v2-border)",
                  paddingTop: 10,
                  display: "flex",
                  justifyContent: "flex-end",
                }}
              >
                <button
                  type="button"
                  className="btn ghost small"
                  onClick={() => openClassroom(msg.roomId)}
                >
                  Open classroom <ChevronRight size={14} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
