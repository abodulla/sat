import "server-only";
import type { Account } from "./auth/accounts";
import { workspaceRevision as hash } from "../domain/workspace-revisions";
import { suggestions, type AssistantView } from "../domain/center-planning";
import {
  getManagedClassroom,
  mutateManagedClassroom,
} from "./center-management";
import { notices } from "./center-updates";
import { centerAcademic } from "./center-academic";
import { reject } from "./errors";

export async function centerAssistant(
  actor: Account,
  input: Record<string, unknown>,
  write: boolean,
) {
  const { classroomId, branchId, from, to, action } = input;
  if (actor.role !== "center") reject("Learning center access required.", 403);
  if (
    write &&
    (input.confirm !== true ||
      (action !== "announcement" && action !== "timetable"))
  )
    reject("Confirm one suggestion first.");
  // Only pass the report selector. A request cannot proxy an academic mutation or supply evidence.
  const report = await centerAcademic(actor, {
    classroomId,
    branchId,
    from,
    to,
  });
  if (!("report" in report) || !report.report)
    reject("Classroom reporting is unavailable.", 403);
  const { classroom: room } = await getManagedClassroom(actor, classroomId);
  if (!room.scopes.includes("schedule") || !room.scopes.includes("reporting"))
    reject("Ask the instructor for schedule and reporting access.", 403);
  const audience = await notices(actor, room.id);
  const draft = suggestions(
    report.report,
    room.events,
    audience.counts?.class ?? 0,
    Date.now(),
  );
  const revision = hash([
    actor.id,
    room.id,
    report.revision,
    room.revision,
    audience.revision,
    draft,
  ]);
  if (!write) return { ...draft, revision } satisfies AssistantView;
  if (input.revision !== revision)
    reject(
      "Evidence, schedule or audience changed. Review the latest suggestions.",
      409,
    );
  if (action === "announcement") {
    if (!draft.announcement || !audience.revision)
      reject("No authorized class audience.", 403);
    await notices(actor, room.id, {
      audience: "class",
      kind: "notice",
      approved: true,
      revision: audience.revision,
      body: draft.announcement,
    });
  } else {
    if (!draft.timetable) reject("No classroom slot is available.", 409);
    await mutateManagedClassroom(actor, room.id, {
      ...draft.timetable,
      action: "event",
      eventAction: "create",
      kind: "lesson",
      expectedRevision: room.revision,
    });
  }
  return { saved: action };
}
