"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useEffect, useState } from "react";
import { BookOpen, ChevronLeft, ChevronRight, RefreshCcw, Users } from "lucide-react";
import { Alert } from "@/components/atoms/Alert";
import { request } from "@/lib/client/api";

type ClassroomSummary = {
  id: string;
  name: string;
  instructorName: string;
  instructorEmail: string | null;
  createdAt: string;
  approvedStudents: number;
  pendingEnrollments: number;
  activities: number;
  submissionCount: number;
};

type DirectoryResponse = {
  classrooms: ClassroomSummary[];
  page: number;
  limit: number;
  hasMore: boolean;
  totalIndexed: number;
  note: string;
};

/** Admin-only directory with aggregate metrics; never renders learner-level records. */
export function AdminClassroomsDirectoryPanel() {
  const { t: ui } = useInterfaceLanguage();
  const [page, setPage] = useState(0);
  const [data, setData] = useState<DirectoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void request<DirectoryResponse>("/api/admin/classrooms?page=" + page)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active)
          setError(err instanceof Error ? err.message : "Could not load classrooms.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, revision]);

  return (
    <section className="card" aria-label={ui("Platform classroom directory")}>
      <div className="card-title">
        <div>
          <h3><BookOpen size={19} /> {ui("Platform classrooms")}</h3>
          <p className="muted">
            {ui("View classroom ownership and aggregate activity. Student identities, individual grades, answers, files, and private messages are not shown.")}
          </p>
        </div>
        <button
          className="btn secondary small"
          type="button"
          disabled={loading}
          onClick={() => setRevision((value) => value + 1)}
        >
          <RefreshCcw size={15} /> {ui("Refresh")}
        </button>
      </div>

      {error && <Alert>{error}</Alert>}
      {loading ? (
        <p className="muted" role="status">{ui("Loading classrooms…")}</p>
      ) : data?.classrooms.length ? (
        <div className="role-list">
          {data.classrooms.map((room) => (
            <article className="role-list-item" key={room.id}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <strong>{room.name}</strong>
                <p style={{ margin: "4px 0", overflowWrap: "anywhere" }}>
                  {ui("Instructor:")} {room.instructorName}
                  {room.instructorEmail ? " · " + room.instructorEmail : ""}
                </p>
                <small className="muted">
                  {ui("Created")} {new Date(room.createdAt).toLocaleDateString()}
                </small>
                <div className="role-operation-metrics" style={{ marginTop: 10 }}>
                  <div><span><Users size={13} /> {ui("Approved students")}</span><strong>{room.approvedStudents}</strong></div>
                  <div><span>{ui("Pending enrollments")}</span><strong>{room.pendingEnrollments}</strong></div>
                  <div><span>{ui("Assignments & quizzes")}</span><strong>{room.activities}</strong></div>
                  <div><span>{ui("Submissions")}</span><strong>{room.submissionCount}</strong></div>
                </div>
              </div>
              <span className="tag">{ui("Classroom")}</span>
            </article>
          ))}
        </div>
      ) : (
        <p className="muted">{ui("No indexed classrooms on this page.")}</p>
      )}

      <div className="role-actions" style={{ alignItems: "center", justifyContent: "space-between" }}>
        <button
          type="button"
          className="btn secondary small"
          disabled={loading || page === 0}
          onClick={() => setPage((value) => Math.max(0, value - 1))}
        >
          <ChevronLeft size={16} /> {ui("Previous")}
        </button>
        <span className="muted" aria-live="polite">
          {ui("Page")} {page + 1}{data ? " · " + data.totalIndexed + " indexed" : ""}
        </span>
        <button
          type="button"
          className="btn secondary small"
          disabled={loading || !data?.hasMore}
          onClick={() => setPage((value) => value + 1)}
        >
          {ui("Next")} <ChevronRight size={16} />
        </button>
      </div>
      {data && <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>{data.note}</p>}
    </section>
  );
}
