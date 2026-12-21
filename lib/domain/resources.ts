import { resourceMatches, comparisonKey } from "./resource-comparisons.ts";
import { reject } from "../server/errors.ts";
import type { CourseTemplate } from "./courses.ts";
import type { LibrarySnapshot } from "./personal-library.ts";
import type { TeacherQuestion } from "./teacher-bank.ts";

export type Material =
  | {
      kind: "lesson" | "worksheet" | "vocabulary";
      text: string;
      alternative: string;
    }
  | { kind: "course"; template: CourseTemplate }
  | {
      kind: "question";
      question:
        | TeacherQuestion
        | Pick<
            TeacherQuestion,
            | "prompt"
            | "passage"
            | "section"
            | "skill"
            | "difficulty"
            | "diagram"
            | "options"
            | "numericAnswer"
            | "correct"
            | "explanation"
            | "source"
            | "rights"
            | "answerType"
            | "category"
            | "version"
          >;
    }
  | { kind: "library"; snapshot: LibrarySnapshot };
export type License = { owner: string; terms: string; expires: string };
export type Status =
  | "submitted"
  | "returned"
  | "rejected"
  | "approved"
  | "scheduled"
  | "published"
  | "withdrawn"
  | "retired";
type Entry = {
  at: number;
  actor: string;
  action: string;
  note: string;
  compared?: string[];
};
export type Grant = {
  roomId: string;
  name: string;
  revision: string;
  at: number;
  ended?: number;
};
export type Resource = {
  id: string;
  series: string;
  version: number;
  revision: number;
  title: string;
  collection: string;
  author: string;
  by: string;
  institution?: string;
  license: License;
  source: string;
  material: Material;
  status: Status;
  reviewer?: string;
  schedule?: { release: number; exam: string; by: string; batch: string };
  grants: Grant[];
  history: Entry[];
};
export type Input = Record<string, unknown>;
export type ResourceActor = { id: string; role?: string };
export type Publication = Pick<
  Resource,
  "id" | "title" | "collection" | "by" | "version" | "material" | "source"
> & { location: string };
export type ReviewView = Omit<
  Resource,
  "author" | "reviewer" | "history" | "schedule"
> & {
  schedule?: { release: number; exam: string };
  mine: boolean;
  canReview: boolean;
  canManage: boolean;
  history: Omit<Entry, "actor">[];
};
export type SourceOption = {
  id: string;
  title: string;
  version: number;
  kind: string;
};
export type RoomOption = { id: string; name: string };
export type ResourceView = {
  records: ReviewView[];
  reading: Publication[];
  rooms: RoomOption[];
  centers: RoomOption[];
  library: SourceOption[];
  sources: SourceOption[];
  shares: {
    id: string;
    roomId: string;
    name: string;
    title: string;
    version: number;
    ended?: number;
  }[];
};
export function field(value: unknown, label: string, max = 120, min = 2) {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.trim().length > max
  )
    reject(label + " must have " + min + " to " + max + " characters.");
  return value.trim();
}
function dateEnd(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value))
    reject("Select a valid calendar date.");
  const end = Date.parse(value + "T23:59:59.999Z");
  if (
    !Number.isFinite(end) ||
    new Date(end).toISOString().slice(0, 10) !== value
  )
    reject("Select a valid calendar date.");
  return end;
}
export function licenseState(license: License, now: number) {
  const left = dateEnd(license.expires) - now;
  return left < 0
    ? "expired"
    : left <= 30 * 86400000
      ? "renew soon"
      : "current";
}
export function licenseFrom(input: Input, now: number): License {
  const owner = field(input.owner, "Rights holder"),
    terms = field(input.terms, "License and permitted use", 600, 5);
  if (dateEnd(input.expires) < now) reject("The license has expired.");
  return { owner, terms, expires: String(input.expires) };
}
export function reviewer(actor: ResourceActor, row: Resource) {
  // Institutional staff review instructor submissions. A center's own work
  // goes to an independent platform reviewer via the platform queue.
  return actor.role === "admin"
    ? !row.institution || row.author === row.institution
    : actor.role === "center" &&
        row.institution === actor.id &&
        row.author !== actor.id;
}
export function manager(actor: ResourceActor, row: Resource) {
  return row.institution
    ? actor.role === "center" && row.institution === actor.id
    : actor.role === "admin";
}
export function record(
  row: Resource,
  actor: string,
  action: string,
  note: string,
  at: number,
) {
  row.history.push({ actor, at, action, note });
  row.revision++;
}
export function distributable(row: Resource, now: number) {
  return (
    row.status === "published" &&
    !!row.reviewer &&
    row.author !== row.reviewer &&
    licenseState(row.license, now) !== "expired"
  );
}
export function changePublication(
  row: Resource,
  actor: ResourceActor,
  input: Input,
  now: number,
  rows?: Resource[],
) {
  if (input.revision !== row.revision)
    reject("This version changed. Refresh the library.", 409);
  const action = input.action;
  if (action === "approve" || action === "reject" || action === "return") {
    if (!reviewer(actor, row) || actor.id === row.author)
      reject("Independent review is required.", 403);
    if (row.status !== "submitted")
      reject("Only a submitted version can be reviewed.", 409);
    const note = field(input.note, "Reviewer comments", 800, 4);
    if (row.material.kind === "question" && !rows)
      reject("Comparison records are unavailable.", 409);
    const matches = resourceMatches(row, rows ?? []);
    if (
      action === "approve" &&
      matches.length &&
      input.comparison !== comparisonKey(matches)
    )
      reject(
        "Compare the flagged questions before approving this version.",
        409,
      );
    if (action === "approve") {
      if (
        licenseState(row.license, now) === "expired" ||
        input.confirmed !== true
      )
        reject(
          "Confirm accuracy, accessibility and current usage rights before approval.",
        );
      row.reviewer = actor.id;
    }
    row.status =
      action === "approve"
        ? "approved"
        : action === "return"
          ? "returned"
          : "rejected";
    record(row, actor.id, action, note, now);
    if (matches.length)
      row.history.at(-1)!.compared = matches.map((m) => m.row.id);
    return;
  }
  if (!manager(actor, row)) reject("Resource management access required.", 403);
  const conflict = () =>
    reject("This publication is unavailable for that operation.", 409);
  if (action === "withdraw" || action === "retire" || action === "cancel") {
    if (action === "cancel" && row.status !== "scheduled") conflict();
    if (
      action === "withdraw" &&
      !["scheduled", "published"].includes(row.status)
    )
      conflict();
    if (action === "retire" && row.status === "retired") conflict();
    const note = field(input.note, "Reason", 500, 4);
    row.status =
      action === "retire"
        ? "retired"
        : action === "withdraw"
          ? "withdrawn"
          : "approved";
    delete row.schedule;
    if (action !== "cancel")
      for (const grant of row.grants) grant.ended ??= now;
    record(row, actor.id, action, note, now);
    return;
  }
  if (action !== "publish" && action !== "schedule")
    reject("Unknown publication action.");
  if (
    !row.reviewer ||
    row.author === row.reviewer ||
    !["approved", "scheduled"].includes(row.status)
  )
    conflict();
  if (licenseState(row.license, now) === "expired")
    reject("Renew usage rights first.", 409);
  if (action === "schedule") {
    if (row.institution)
      reject("Only platform releases can be scheduled.", 403);
    const release = Number(input.release);
    if (
      !Number.isSafeInteger(release) ||
      release <= now ||
      release > dateEnd(input.exam) ||
      release > dateEnd(row.license.expires)
    )
      reject(
        "Choose a future release within the license and no later than the exam.",
      );
    const exam = String(input.exam);
    row.schedule = {
      release,
      exam,
      by: actor.id,
      batch: field(input.batch, "Batch ID"),
    };
    row.status = "scheduled";
    record(
      row,
      actor.id,
      action,
      new Date(release).toISOString() + " · exam " + exam,
      now,
    );
  } else {
    delete row.schedule;
    row.status = "published";
    record(row, actor.id, action, "Version " + row.version, now);
  }
}

/** Run after authorization has been rechecked. A scheduled batch is all-or-nothing. */
export function releaseDue(
  rows: Resource[],
  now: number,
  authorized: Set<string>,
) {
  const groups = new Map<string, Resource[]>();
  for (const r of rows)
    if (r.status === "scheduled" && r.schedule && r.schedule.release <= now) {
      const key = r.schedule.batch;
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
  for (const batch of groups.values()) {
    const ok = batch.every(
      (r) =>
        !r.institution &&
        r.reviewer &&
        r.reviewer !== r.author &&
        authorized.has(r.reviewer) &&
        authorized.has(r.schedule!.by) &&
        licenseState(r.license, now) !== "expired" &&
        dateEnd(r.schedule!.exam) >= now,
    );
    for (const r of batch) {
      r.status = ok ? "published" : "withdrawn";
      record(
        r,
        "scheduler",
        ok ? "published" : "withheld",
        ok
          ? "Scheduled release"
          : "Approval, permissions, exam date or rights changed.",
        now,
      );
      delete r.schedule;
    }
  }
  return groups.size;
}
