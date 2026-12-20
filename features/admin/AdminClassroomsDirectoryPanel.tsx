"use client";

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
  const [page, setPage] = useState(0);
  const [data, setData] = useState<DirectoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setData(null);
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
    <section className="card" aria-label="Platform classroom directory">
      <div className="card-title">
        <div>
          <h3><BookOpen size={19} /> Platform classrooms</h3>
          <p className="muted">
            View classroom ownership and aggregate activity. Student identities,
            individual grades, answers, files, and private messages are not shown.
          </p>
        </div>
        <button
          className="btn secondary small"
          type="button"
          disabled={loading}
          onClick={() => setRevision((value) => value + 1)}
        >
          <RefreshCcw size={15} /> Refresh
        </button>
      </div>

      {error && <Alert>{error}</Alert>}
      {loading ? (
        <p className="muted" role="status">Loading classrooms…</p>
      ) : data?.classrooms.length ? (
        <div className="role-list">
          {data.classrooms.map((room) => (
            <article className="role-list-item" key={room.id}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <strong>{room.name}</strong>
                <p style={{ margin: "4px 0", overflowWrap: "anywhere" }}>
                  Instructor: {room.instructorName}
                  {room.instructorEmail ? " · " + room.instructorEmail : ""}
                </p>
                <small className="muted">
                  Created {new Date(room.createdAt).toLocaleDateString()}
                </small>
                <div className="role-operation-metrics" style={{ marginTop: 10 }}>
                  <div><span><Users size={13} /> Approved students</span><strong>{room.approvedStudents}</strong></div>
                  <div><span>Pending enrollments</span><strong>{room.pendingEnrollments}</strong></div>
                  <div><span>Assignments & quizzes</span><strong>{room.activities}</strong></div>
                  <div><span>Submissions</span><strong>{room.submissionCount}</strong></div>
                </div>
              </div>
              <span className="tag">Classroom</span>
            </article>
          ))}
        </div>
      ) : data && (
        <p className="muted">No classrooms on this page.</p>
      )}

      <div className="role-actions" style={{ alignItems: "center", justifyContent: "space-between" }}>
        <button
          type="button"
          className="btn secondary small"
          disabled={loading || page === 0}
          onClick={() => setPage((value) => Math.max(0, value - 1))}
        >
          <ChevronLeft size={16} /> Previous
        </button>
        <span className="muted" aria-live="polite">
          Page {page + 1}{data ? " · " + data.totalIndexed + " indexed" : ""}
        </span>
        <button
          type="button"
          className="btn secondary small"
          disabled={loading || !data?.hasMore}
          onClick={() => setPage((value) => value + 1)}
        >
          Next <ChevronRight size={16} />
        </button>
      </div>
      {data && <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>{data.note}</p>}
    </section>
  );
}
