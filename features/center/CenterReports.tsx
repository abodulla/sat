"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { request } from "@/lib/client/api";
import { fileDownload } from "@/lib/client/download";
import { centerReportCsv } from "@/lib/domain/consent-summaries";
import type {
  ConsentLink,
  ConsentResponse,
} from "@/features/connections/types";

export function CenterReports({
  accountId,
  links,
  onToast,
}: {
  accountId: string | null;
  links: ConsentLink[];
  onToast: (message: string, error?: boolean) => void;
}) {
  const [exporting, setExporting] = useState(false);
  const approved = links.filter(
    (link) => link.status === "approved" && link.classrooms,
  );
  async function exportReport() {
    if (exporting) return;
    setExporting(true);
    try {
      // Revalidate permission immediately before exporting, not from a stale UI snapshot.
      const current = await request<ConsentResponse>(
        "/api/consent-links?kind=center",
        "GET",
        undefined,
        { accountId: accountId ?? undefined },
      );
      const rooms = current.links
        .filter((link) => link.status === "approved")
        .flatMap((link) => link.classrooms ?? []);
      if (!rooms.length) {
        onToast(
          "No currently shared classrooms are available to export.",
          true,
        );
        return;
      }
      fileDownload(
        "sat-studio-center-report.csv",
        centerReportCsv(rooms),
        "text/csv;charset=utf-8",
      );
      onToast("Center report downloaded from the current shared records.");
    } catch (error) {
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
            Download current classroom counts, attendance totals and session
            counts. Enrollment seats may include the same learner in several
            classes.
          </p>
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={
            exporting || !approved.some((link) => link.classrooms?.length)
          }
          onClick={() => void exportReport()}
        >
          <Download size={16} />{" "}
          {exporting ? "Preparing report…" : "Export CSV"}
        </button>
      </div>
      <section className="card family-insight" style={{ overflowX: "auto" }}>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            textAlign: "left",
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
            {approved.map((link) => {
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
        {!approved.length && (
          <p className="role-operation-status">
            An instructor must approve sharing before their activity appears
            here.
          </p>
        )}
        <p className="muted">
          Attendance counts include recorded marks only. Missing marks are not
          treated as absences. Individual students, answers and grades are
          excluded.
        </p>
      </section>
    </>
  );
}
