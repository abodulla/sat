"use client";
import { useContext } from "react";
import { OverviewAI } from "@/features/dashboard/components/Overview";
import { useScopedResource } from "@/features/connections/useScopedResource";
import type { CenterProposalView } from "@/lib/domain/center-management";
import { centerConflicts } from "@/lib/domain/center-conflicts";
import type { ConsentLink } from "@/features/connections/types";

export function CenterAlerts({
  accountId,
  links,
  overview,
  branch,
}: {
  accountId: string;
  links: ConsentLink[];
  overview: boolean;
  branch: string;
}) {
  const ai = useContext(OverviewAI);
  const { value, error, update } = useScopedResource<{
    proposals: CenterProposalView[];
  }>(accountId, "/api/center/classrooms");
  const visible = links.flatMap((link) =>
    (link.classrooms ?? [])
      .filter((room) => !branch || room.branch?.id === branch)
      .map((room) => ({ ...room, instructor: link.id })),
  );
  const alerts = centerConflicts(visible);
  const proposals = value?.proposals.filter(
    (p) =>
      (!branch || p.proposedBranch?.id === branch) &&
      p.connectionApproved &&
      links.some((link) => link.id === p.instructorId),
  );
  const pending = proposals?.filter((p) => p.status === "pending").length;
  return (
    <section
      className="card family-insight"
      style={{ overflowWrap: "anywhere" }}
    >
      <h3>Schedule and approvals</h3>
      {ai && !visible.length ? (
        <p>Schedule conflicts will appear once instructors share their classrooms.</p>
      ) : !alerts.length ? (
        <p>
          No overlapping lessons or exams with recorded end times in these
          shared classes.
        </p>
      ) : (
        alerts.map((message, i) => (
          <p key={i} role="alert">
            {message}
          </p>
        ))
      )}
      {!value && !error && <p role="status">Loading classroom approvals…</p>}
      {ai && error && <p role="alert">Classroom approvals unavailable. {error}</p>}
      {error && (
        <button
          type="button"
          className="btn secondary"
          onClick={() => void update()}
        >
          Retry approvals
        </button>
      )}
      {pending !== undefined && (
        <p role="status">
          {pending} {pending === 1 ? "classroom" : "classrooms"}{" "}
          awaiting instructor approval{branch ? " for this branch" : ""}
        </p>
      )}
      {!overview &&
        proposals?.map((p) => (
          <p key={p.id}>
            {p.name} · {p.instructorName} ·{" "}
            {p.management?.expired
              ? "Access expired"
              : (p.management?.status ?? p.status)}
          </p>
        ))}
    </section>
  );
}
