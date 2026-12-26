"use client";
import { useEffect, useState, useRef } from "react";
import { Download } from "lucide-react";
import { request } from "@/lib/client/api";
import { fileDownload } from "@/lib/client/download";
import { ReleasedPerformance } from "./ReleasedPerformance";
import {centerReportCsv} from "@/lib/domain/consent-summaries";
import type { ConsentLink, ConsentResponse } from "@/features/connections/types";

export function CenterReports({
  accountId,
  branchId,
  links,
  onToast,
}: {
  accountId: string | null;
  branchId: string;
  links: ConsentLink[];
  onToast: (message: string, error?: boolean) => void;
}) {
  const [exporting, setExporting] = useState(false);
  const approved = links.filter(
    (link) => link.status === "approved" && link.classrooms,
  );
  const [classroomId, setClassroomId] = useState("");
  const classrooms = approved.flatMap(link => link.classrooms ?? []);
  const rows = classroomId
    ? approved.map(link => ({
        ...link,
        classrooms: link.classrooms?.filter(room => room.id === classroomId),
      })).filter(link => link.classrooms?.length)
    : approved;
  const visible = rows.flatMap(link=>link.classrooms ?? []);
  const active = useRef(true);
  useEffect(()=>{
    active.current = true;
    return ()=>{active.current=false;};
  },[]);
  async function exportReport() {
    if (exporting) return;
    setExporting(true);
    try {
      const report = await request<{ csv: string }>(
        "/api/account/report",
        "POST",
        {classroomId: classroomId || undefined, branchId: branchId || undefined},
        {
          accountId: accountId ?? undefined,
        },
      );
      // A grant may have changed while the original response was in transit.
      if (!active.current) return;
      const fresh = await request<ConsentResponse>("/api/consent-links?kind=center", "GET", undefined,
        {accountId: accountId ?? undefined, timeoutMs: 10000});
      const authorized = fresh.links.filter(link=>link.status==="approved")
        .flatMap(link=>link.classrooms ?? [])
        .filter(room=>(!branchId || room.branch?.id === branchId) && (!classroomId || room.id===classroomId));
      if (!active.current) return;
      if (!authorized.length || centerReportCsv(authorized)!==report.csv ||
        centerReportCsv(visible)!==report.csv || authorized.some(room=>!visible.some(item=>item.id===room.id)))
        throw new Error("Classroom access or results changed. Refresh before downloading.");
      fileDownload(
        "sat-studio-center-report.csv",
        report.csv,
        "text/csv;charset=utf-8",
      );
      onToast("Center report downloaded from the current shared records.");
    } catch (error) {
      if (!active.current) return;
      onToast(
        error instanceof Error
          ? error.message
          : "Could not export the center report.",
        true,
      );
    } finally {
      setExporting(false);
    }
  }
  return (
    <>
      <div className="role-operation-section-head">
        <div>
          <h3>Classroom activity report</h3>
          <p>
            Export one row per class, including attendance and scheduled events.
            Each learner counts once in each class they join.
          </p>
        </div>
        <label className="field" style={{ minWidth: 0 }}>
          Filter by classroom
          <select value={classroomId} disabled={exporting}
            onChange={event => setClassroomId(event.target.value)}>
            <option value="">All shared classrooms</option>
            {classrooms.map(room => <option key={room.id} value={room.id}>{room.name}</option>)}
            {classroomId && !rows.length && <option value={classroomId}>No longer shared</option>}
          </select>
        </label>
        <button
          type="button"
          className="btn secondary"
          disabled={
            exporting || !rows.some((link) => link.classrooms?.length)
          }
          onClick={() => void exportReport()}
        >
          <Download size={16} />{" "}
          {exporting ? "Preparing report…" : "Export CSV"}
        </button>
      </div>
      <ReleasedPerformance rooms={visible} />
      <div className="card family-insight">
        <section className="center-report-table" tabIndex={0} aria-label="Classroom activity table"
          style={{ minWidth: 0, width: "100%", overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              minWidth: "42rem",
              borderCollapse: "collapse",
              textAlign: "start",
            }}
          >
            <caption className="muted">
              Shared teaching activity by instructor
            </caption>
            <thead>
              <tr>
                {[
                  "Instructor",
                  "Classrooms",
                  "Seats",
                  "Assignments",
                  "Submissions",
                  "Attendance marks",
                ].map((label) => (
                  <th key={label} scope="col" style={{ padding: "10px 8px" }}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((link) => {
                const rooms = link.classrooms ?? [];
                return (
                  <tr
                    key={link.id}
                    style={{ borderTop: "1px solid var(--v2-border)" }}
                  >
                    <th scope="row" style={{ padding: "10px 8px" }}>
                      {link.name ?? link.email}
                    </th>
                    {[
                      rooms.length,
                      rooms.reduce((n, room) => n + room.students, 0),
                      rooms.reduce((n, room) => n + room.assignments, 0),
                      rooms.reduce((n, room) => n + room.submissions, 0),
                      rooms.reduce((n, room) => n + room.attendance.recorded, 0),
                    ].map((value, index) => (
                      <td key={index} style={{ padding: "10px 8px" }}>
                        {value}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        {classroomId && !rows.length && <p role="status">This classroom is no longer shared. Choose another classroom.</p>}
        {!approved.length && (
          <p className="role-operation-status">
            An instructor must approve sharing before their activity appears here.
          </p>
        )}
        <p className="muted">
          Attendance counts include recorded marks only. Missing marks are not treated as absences. Individual students, answers and grades are excluded.
        </p>
      </div>
    </>
  );
}
