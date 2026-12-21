import { reject } from "../server/errors.ts";
import { SAT_SKILLS } from "./sat-skills.ts";
import { summarizeContentGovernance } from "./content-governance.ts";
import type { Question } from "./types.ts";
import type { MathInputQuestion } from "./math-response.ts";

export const concerns = [
  "Incorrect key",
  "Ambiguous wording",
  "Diagram",
] as const;
export type Concern = (typeof concerns)[number];
type Stage = "submitted" | "investigating" | "upheld" | "dismissed";
type Outcome = "endorsed" | "approved" | "returned" | "rejected";
type Comparison = "distinct" | "duplicate";
export type CatalogEntry = {
  id: string;
  version: string;
  installed?: boolean;
  title: string;
  kind: "Question" | "Lesson" | "Video" | "Vocabulary" | "Exam" | "Comparison";
  channel:
    | "Practice"
    | "Diagnostic"
    | "Mastery"
    | "Protected"
    | "Archived"
    | "Library"
    | "Comparison";
  section?: string;
  skill?: string;
  difficulty?: string;
  source: string;
  rights: string;
  issues: string[];
  // Redacted at construction for the protected bank. No unrestricted raw objects.
  preview?: string[];
  video?: string;
  pair?: [string, string];
  members?: string[];
};
type Decision = {
  id: string;
  version: string;
  actor: string;
  note: string;
  action: Outcome | Comparison;
  at: string;
};
type AlertStep = { stage: Stage; actor: string; note: string; at: string };
export type QualityAlert = {
  ref: string;
  id: string;
  version: string;
  concern: Concern;
  steps: AlertStep[];
};
export type ReviewLog = {
  revision: number;
  decisions: Decision[];
  alerts: QualityAlert[];
};
export const emptyReviews = (): ReviewLog => ({
  revision: 0,
  decisions: [],
  alerts: [],
});
type Status = Decision["action"] | "pending" | "changed";
export type CatalogRow = Pick<
  CatalogEntry,
  | "id"
  | "title"
  | "kind"
  | "channel"
  | "section"
  | "skill"
  | "difficulty"
  | "version"
> & { status: Status; blocked: boolean };
export type CatalogOverview = {
  revision: number;
  rows: CatalogRow[];
  alerts: QualityAlert[];
};
export type CatalogDetail = {
  entry: CatalogEntry;
  pair?: CatalogEntry[];
  history: Decision[];
};
// Instructors can see their own initial observations and subsequent stages.
// Reviewer deliberations, other reporters and internal account IDs never leave this boundary.
export function instructorReports(alerts: QualityAlert[], actor: string) {
  return alerts
    .filter((a) => a.steps[0].actor === actor)
    .map((a) => ({
      id: a.id,
      concern: a.concern,
      note: a.steps[0].note,
      timeline: a.steps.map(({ stage, at }) => ({ stage, at })),
    }));
}
export type InstructorReports = {
  revision: number;
  items: Pick<CatalogEntry, "id" | "title" | "version">[];
  alerts: ReturnType<typeof instructorReports>;
};
export function questionIssues(q: Question | MathInputQuestion) {
  const issues = Object.entries(summarizeContentGovernance([q]).integrity)
    .filter(([, n]) => n > 0)
    .map(([name]) => name.replace(/([A-Z])/g, " $1").toLowerCase());
  if (
    !SAT_SKILLS.some(
      (s) =>
        s.id === q.skill &&
        s.section === ("section" in q ? q.section : "math") &&
        s.domain === q.category,
    )
  )
    issues.push("skill, domain or subject mismatch");
  if (!["easy", "medium", "hard"].includes(q.difficulty?.toLowerCase() ?? ""))
    issues.push("invalid difficulty");
  if (!q.source?.trim()) issues.push("missing source");
  if (q.rights !== "authorized" && q.rights !== "original")
    issues.push("missing rights declaration");
  return issues;
}
export function currentStatus(entry: CatalogEntry, last?: Decision): Status {
  return !last
    ? "pending"
    : entry.version === last.version
      ? last.action
      : "changed";
}
/** The installed, previously available edition may continue unchanged. New
 * versions do not inherit approval. Returned items stay withheld through re-review. */
export function deliveryHolds(
  entries: ReadonlyMap<string, CatalogEntry>,
  log: ReviewLog,
) {
  const blocked = new Set<string>();
  for (const entry of entries.values()) {
    if (entry.channel === "Library" && !entry.installed) blocked.add(entry.id);
  }
  for (const d of log.decisions) {
    const item = entries.get(d.id);
    if (!item || item.pair) continue;
    if (
      item.version !== d.version ||
      d.action === "returned" ||
      d.action === "rejected"
    )
      blocked.add(d.id);
    else if (d.action === "approved") blocked.delete(d.id);
  }
  for (const entry of entries.values()) {
    if (entry.members?.some((id) => blocked.has(id))) blocked.add(entry.id);
  }
  return blocked;
}
export function catalogRows(
  entries: ReadonlyMap<string, CatalogEntry>,
  log: ReviewLog,
): CatalogRow[] {
  const last = new Map(log.decisions.map((d) => [d.id, d]));
  const holds = deliveryHolds(entries, log);
  return Array.from(entries.values(), (entry) => {
    const { id, title, kind, version, channel, section, skill, difficulty } =
      entry;
    return {
      id,
      title,
      kind,
      version,
      channel,
      section,
      skill,
      difficulty,
      status: currentStatus(entry, last.get(id)),
      blocked: holds.has(id),
    };
  });
}
export function coverageRows(rows: CatalogRow[]) {
  const cells = SAT_SKILLS.flatMap((s) =>
    ["easy", "medium", "hard"].map((difficulty) => ({
      section: s.section,
      skill: s.id,
      label: s.label,
      difficulty,
      available: 0,
      approved: 0,
      restricted: 0,
      total: 0,
    })),
  );
  const index = new Map(cells.map((c) => [c.skill + ":" + c.difficulty, c]));
  for (const q of rows) {
    if (q.kind !== "Question" || q.channel === "Archived") continue;
    const cell = index.get(q.skill + ":" + q.difficulty);
    if (!cell || q.section !== cell.section) continue;
    cell.total++;
    if (q.blocked || q.channel !== "Practice") cell.restricted++;
    else if (q.status === "approved") cell.approved++;
    else cell.available++;
  }
  return cells;
}

export function reviewChange(
  log: ReviewLog,
  entries: ReadonlyMap<string, CatalogEntry>,
  actor: { id: string; role?: string },
  input: Record<string, unknown>,
  at: string,
  ref: string,
) {
  const { id, version, action, revision, concern } = input;
  const item = typeof id === "string" ? entries.get(id) : undefined;
  const reporter = actor.role === "instructor" && action === "report";
  if (
    !item ||
    (reporter ? item.channel !== "Practice" : actor.role !== "admin")
  )
    reject("This review item is unavailable.", 403);
  if (revision !== log.revision || version !== item.version)
    reject(
      "This edition or its review changed. Refresh before continuing.",
      409,
    );
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length < 8 || note.length > 800)
    reject("Write 8–800 characters of feedback.");
  const decision = (subject: CatalogEntry, outcome: Decision["action"]) => {
    log.decisions.push({
      id: subject.id,
      version: subject.version,
      actor: actor.id,
      note,
      action: outcome,
      at,
    });
  };
  const last = log.decisions.findLast((d) => d.id === item.id);
  if (reporter) {
    if (!concerns.some((c) => c === concern))
      reject("Choose the kind of issue.");
    if (
      log.alerts.some(
        (a) =>
          a.id === item.id && a.version === version && a.concern === concern,
      )
    )
      reject("This issue is already on file for this edition.", 409);
    log.alerts.push({
      ref,
      id: item.id,
      version: item.version,
      concern: concern as Concern,
      steps: [{ stage: "submitted", at, actor: actor.id, note }],
    });
  } else if (
    action === "investigating" ||
    action === "upheld" ||
    action === "dismissed"
  ) {
    const alert = log.alerts.find(
      (a) => a.ref === input.ref && a.id === item.id && a.version === version,
    );
    if (!alert || alert.steps[0].actor === actor.id)
      reject("An independent reviewer is required.", 403);
    if (
      alert.steps.at(-1)?.stage !==
      (action === "investigating" ? "submitted" : "investigating")
    )
      reject("Review the current investigation stage.", 409);
    alert.steps.push({ stage: action, at, actor: actor.id, note });
    if (action === "upheld") decision(item, "returned");
  } else if (item.pair) {
    if (action !== "distinct" && action !== "duplicate")
      reject("Choose a comparison decision.");
    if (currentStatus(item, last) === action)
      reject("This decision is already recorded.", 409);
    decision(item, action);
    if (action === "duplicate") {
      const duplicate = entries.get(item.pair[1]);
      if (!duplicate) reject("This comparison has changed.", 409);
      if (duplicate.channel !== "Archived") decision(duplicate, "returned");
    }
  } else {
    if (
      action !== "endorsed" &&
      action !== "approved" &&
      action !== "returned" &&
      action !== "rejected"
    )
      reject("Select a valid decision.");
    const stage = currentStatus(item, last);
    if (action === stage) reject("This decision is already recorded.", 409);
    if (action === "endorsed" || action === "approved") {
      if (item.channel === "Archived" || item.issues.length)
        reject("Resolve the structural and rights issues first.");
      if (input.independent !== true)
        reject("Confirm independent review and cite the evidence.");
      if (
        log.alerts.some(
          (a) =>
            a.id === item.id &&
            a.version === version &&
            (a.steps[0].actor === actor.id || a.steps.length < 3),
        )
      )
        reject(
          "Resolve open alerts and use a reviewer independent of the reporter.",
          403,
        );
      if (action === "endorsed" && stage === "approved")
        reject("Return the item before changing an approval.", 409);
      if (
        action === "approved" &&
        (stage !== "endorsed" || last?.actor === actor.id)
      )
        reject(
          "Approval requires academic review by another administrator.",
          403,
        );
      if (
        item.members?.some(
          (key) =>
            log.decisions.findLast(
              (d) => d.id === key && d.version === entries.get(key)?.version,
            )?.action !== "approved",
        )
      )
        reject("Approve the individual questions in this form first.");
    }
    decision(item, action);
  }
  log.revision++;
  return log;
}
