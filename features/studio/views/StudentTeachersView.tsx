"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Mail,
  RefreshCw,
  School,
  Search,
  UserCheck,
  Users,
} from "lucide-react";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";
import type { RoomSummary } from "@/features/classrooms/types";
import type { Page } from "@/features/studio/model";
import { requestClassroomEnrollment } from "@/lib/client/classroom-join";

type Props = {
  accountId: string;
  openClassroom: (id: string) => void;
  onNavigate: (page: Page) => void;
  onToast: (msg: string, error?: boolean) => void;
};

export function StudentTeachersView({
  accountId,
  openClassroom,
  onNavigate,
  onToast,
}: Props) {
  const [classrooms, setClassrooms] = useState<RoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [search, setSearch] = useState("");

  const loadData = () => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    dashboardJson<{ classrooms: RoomSummary[] }>(
      "/api/classrooms",
      controller.signal,
      accountId,
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setClassrooms(res.classrooms.filter((c) => c.role === "student"));
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error ? err.message : "Could not load teachers.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setJoining(true);
    try {
      const result = await requestClassroomEnrollment(
        joinCode.trim().replace(/[\s-]/g, "").toUpperCase(),
        (message) => window.confirm(message),
        accountId,
      );
      if (!result) return;
      onToast(
        result.status === "approved"
          ? "This classroom is already approved for your account."
          : "Enrollment requested. Awaiting classroom approval.",
      );
      setJoinCode("");
      loadData();
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : "Failed to join classroom",
        true,
      );
    } finally {
      setJoining(false);
    }
  };

  // Group classrooms by teacher
  const teachersMap = new Map<
    string,
    { key: string; teacherName: string; rooms: RoomSummary[] }
  >();
  for (const c of classrooms) {
    const key = c.instructorGroup ?? c.id;
    const teacher = teachersMap.get(key);
    if (teacher) teacher.rooms.push(c);
    else teachersMap.set(key, { key, teacherName: c.teacherName || "Instructor", rooms: [c] });
  }

  const teacherList = Array.from(teachersMap.values()).filter(
    (t) =>
      t.teacherName.toLowerCase().includes(search.toLowerCase()) ||
      t.rooms.some((r) => r.name.toLowerCase().includes(search.toLowerCase())),
  );

  return (
    <div
      className="dash-page role-operation-page"
      style={{ maxWidth: 1000, margin: "0 auto" }}
    >
      <header className="role-operation-header">
        <div>
          <span className="role-operation-eyebrow">
            MY CLASSROOM / INSTRUCTORS
          </span>
          <h2>My Teachers</h2>
          <p>
            Connect with your SAT teachers, review enrolled courses, and join
            new classrooms.
          </p>
        </div>
        <button
          type="button"
          className="btn secondary"
          onClick={loadData}
          disabled={loading}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </header>

      {/* Join code card */}
      <section className="card" style={{ marginBottom: 20, padding: 20 }}>
        <h3
          style={{
            fontSize: "1.05rem",
            marginBottom: 6,
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <School size={18} style={{ color: "var(--v2-accent)" }} />
          Join a new teacher's classroom
        </h3>
        <p
          style={{
            color: "var(--v2-muted)",
            fontSize: "0.88rem",
            marginBottom: 14,
          }}
        >
          Enter your instructor's 10-character classroom code to request enrollment.
        </p>
        <form
          onSubmit={handleJoin}
          style={{ display: "flex", gap: 10, maxWidth: 440 }}
        >
          <input
            type="text"
            placeholder="e.g. A1B2C3D4E5"
            aria-label="10-character classroom join code"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            maxLength={12}
            required
            style={{
              flex: 1,
              textTransform: "uppercase",
              letterSpacing: 1.5,
              fontWeight: 700,
            }}
          />
          <button type="submit" className="btn primary" disabled={joining}>
            {joining ? "Joining..." : "Join Class"} <ArrowRight size={15} />
          </button>
        </form>
      </section>

      {/* Search */}
      <div style={{ position: "relative", marginBottom: 16 }}>
        <Search
          size={16}
          style={{
            position: "absolute",
            left: 12,
            top: "50%",
            transform: "translateY(-50%)",
            color: "var(--muted)",
          }}
        />
        <input
          type="text"
          placeholder="Search teachers or classes..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ width: "100%", paddingLeft: 36 }}
        />
      </div>

      {loading && (
        <p className="card role-operation-status" role="status">
          Loading your instructors...
        </p>
      )}

      {error && (
        <p className="dash-warning" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && teacherList.length === 0 && (
        <div
          className="card role-operation-empty"
          style={{ textAlign: "center", padding: 40 }}
        >
          <Users
            size={32}
            style={{ color: "var(--muted)", margin: "0 auto 12px" }}
          />
          <h3>No classroom instructors yet</h3>
          <p>
            You haven't joined any classrooms. Use a class code from your
            teacher to enroll above.
          </p>
        </div>
      )}

      {!loading && !error && teacherList.length > 0 && (
        <div style={{ display: "grid", gap: 16 }}>
          {teacherList.map((t) => (
            <article
              key={t.key}
              className="card"
              style={{ padding: "18px 22px" }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  marginBottom: 14,
                }}
              >
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: "50%",
                    background: "var(--v2-navy)",
                    color: "#fff",
                    display: "grid",
                    placeItems: "center",
                    fontWeight: 800,
                    fontSize: "1.1rem",
                  }}
                >
                  {t.teacherName.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.1rem" }}>
                    {t.teacherName}
                  </h3>
                  <small style={{ color: "var(--v2-muted)" }}>
                    {t.rooms.length} active{" "}
                    {t.rooms.length === 1 ? "classroom" : "classrooms"}
                  </small>
                </div>
              </div>

              <div style={{ display: "grid", gap: 10 }}>
                {t.rooms.map((room) => (
                  <div
                    key={room.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      padding: "10px 14px",
                      borderRadius: 10,
                      background: "var(--v2-subtle)",
                      border: "1px solid var(--v2-border)",
                    }}
                  >
                    <div>
                      <strong style={{ display: "block", fontSize: "0.95rem" }}>
                        {room.name}
                      </strong>
                      <small style={{ color: "var(--v2-muted)" }}>
                        {room.status === "pending"
                          ? "Pending instructor approval"
                          : "Active enrollment"}
                      </small>
                    </div>

                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        type="button"
                        className="btn small secondary"
                        onClick={() => openClassroom(room.id)}
                      >
                        Enter classroom <ArrowRight size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
