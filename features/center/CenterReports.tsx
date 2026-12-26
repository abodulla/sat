"use client";
import {AcademicReportPanel} from "./AcademicReport";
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
    if (exporting || !visible.length) return;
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
            Review totals by instructor or export one row per classroom.
            Each learner counts once in each class they join.
          </p>
        </div>
        <label className="field" style={{ minWidth: 0 }}>
          Filter by classroom
          <select value={classroomId} disabled={exporting || (!classrooms.length && !classroomId)}
            onChange={event => setClassroomId(event.target.value)}>
            <option value="">All shared classrooms</option>
            {classrooms.map(room => (
              <option key={room.id} value={room.id}>
                {room.name} · {room.instructorName}{room.branch && !branchId ? " · " + room.branch.name : ""}
              </option>
            ))}
            {classroomId && !visible.length && <option value={classroomId} disabled>No longer shared</option>}
          </select>
        </label>
        <button
          type="button"
          className="btn secondary"
          disabled={exporting || !visible.length}
          onClick={() => void exportReport()}
        >
          <Download size={16} />{" "}
          {exporting ? "Preparing report…" : "Export CSV"}
        </button>
      </div>
      {!visible.length ? (
        <p className="card role-operation-status" role="status">
          {classroomId
            ? "This classroom is no longer shared. Choose All shared classrooms to reset the filter."
            : branchId
              ? "No classrooms are shared for this branch. Choose All shared branches to check other classrooms."
              : "No classroom reports are shared yet. Instructors must approve reporting for each classroom after connecting."}
        </p>
      ) : (
        <>
          {classroomId&&accountId ? <>
            <p role="status" style={{overflowWrap:"anywhere"}}>Selected classroom · {visible[0].name} · {visible[0].instructorName}</p>
            <AcademicReportPanel key={classroomId} account={accountId} branchId={branchId} classroomId={classroomId}/>
          </> : <p>Select a classroom to compare academic periods, estimate demand, collect anonymous feedback and schedule a review.</p>}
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
            <p className="muted">
              Attendance totals count recorded marks only. Missing marks do not count as absences.
              The CSV includes scheduled event counts and eligible grade totals. Student names, answers and individual grades stay private.
            </p>
          </div>
        </>
      )}
    </>
  );
}
