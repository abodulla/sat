import { ApplicationError } from "../server/errors.ts";
import { flags, choice, phrases, type Quality } from "./admin-quality.ts";
type Actor = { id: string; role?: string };
export type CaseKind = "support" | "correction" | "incident" | "relationship";
type Audit = { action: string; by: string; at: string; reason?: string };
type Ticket = {
  id: string;
  kind: CaseKind;
  summary: string;
  createdAt: string;
  owner: string;
  priority?: "Normal" | "High";
  assigned?: string;
  response?: string;
  aiFlag?: (typeof flags)[number];
  templateId?: string;
  status: "open" | "assigned" | "review" | "closed";
  revision: number;
  history: Audit[];
};
export type Cases = Ticket[];
export function visibleCases(all: Cases, user: Actor) {
  const admin = user.role === "admin";
  return all
    .filter((c) => admin || c.owner === user.id)
    .map((c) => ({
      id: c.id,
      kind: c.kind,
      createdAt: c.createdAt,
      summary: c.summary,
      status: c.status,
      revision: c.revision,
      ...(c.status === "closed" || admin ? { response: c.response } : {}),
      ...(admin
        ? {
            ...(c.priority ? { priority: c.priority } : {}),
            aiFlag: c.aiFlag,
            history: c.history,
            assignedToMe: c.assigned === user.id,
            own: c.owner === user.id,
          }
        : {}),
    }));
}
export function updateCases(
  cases: Cases,
  user: Actor,
  input: Record<string, unknown>,
  at: string,
  library?: Quality,
): Cases {
  const { id, action } = input;
  if (typeof id !== "string" || !/^[a-f0-9]{8}-[a-f0-9-]{27}$/i.test(id))
    throw new ApplicationError("Invalid case reference.");
  const prior = cases.find((c) => c.id === id);
  const deny = () =>
    new ApplicationError("This case action is unavailable.", 403);
  if (action === "open") {
    const { kind, summary } = input;
    if (
      Object.keys(input).some(
        (k) => !["id", "kind", "summary", "action"].includes(k),
      ) ||
      (typeof summary === "string" &&
        /data:[^,]{0,100};base64,|[\x00-\x08\x0b\x0c\x0e-\x1f]/i.test(summary))
    )
      throw new ApplicationError(
        "Submit a text-only report without attachments.",
      );
    if (
      (kind !== "support" &&
        kind !== "incident" &&
        kind !== "correction" &&
        kind !== "relationship") ||
      typeof summary !== "string" ||
      summary.trim().length < 8 ||
      summary.length > 800
    )
      throw new ApplicationError(
        "Choose a category and describe the issue in 8–800 characters.",
      );
    if (prior) {
      if (
        prior.owner === user.id &&
        prior.kind === kind &&
        prior.summary === summary.trim()
      )
        return cases;
      throw deny();
    }
    if (
      cases.length >= 500 ||
      cases.filter((c) => c.owner === user.id && c.status !== "closed")
        .length >= 10
    )
      throw new ApplicationError(
        "The case limit has been reached. Contact your operator.",
        409,
      );
    return [
      {
        id,
        kind,
        createdAt: at,
        summary: summary.trim(),
        owner: user.id,
        status: "open",
        revision: 1,
        history: [{ action, at, by: user.id, reason: summary.trim() }],
      },
      ...cases,
    ];
  }
  if (!prior || user.role !== "admin" || prior.owner === user.id) throw deny();
  if (prior.revision !== input.revision)
    throw new ApplicationError("Case changed. Refresh before continuing.", 409);
  const next = { ...prior, revision: prior.revision + 1 };
  if (action === "claim" && prior.status === "open") {
    next.assigned = user.id;
    next.status = "assigned";
  } else if (action === "release" && prior.status === "assigned") {
    delete next.assigned;
    delete next.response;
    delete next.templateId;
    next.status = "open";
  } else if (
    action === "flag" &&
    prior.status === "assigned" &&
    prior.assigned === user.id &&
    !prior.aiFlag
  ) {
    next.aiFlag = choice(flags, input.reason);
  } else if (
    action === "respond" &&
    prior.status === "assigned" &&
    prior.assigned === user.id
  ) {
    if (
      typeof input.response !== "string" ||
      input.response.trim().length < 8 ||
      input.response.length > 800
    )
      throw new ApplicationError("Write a response of 8–800 characters.");
    next.response = input.response.trim();
    if (
      input.templateId !== undefined ||
      phrases.some((sentence) => next.response?.includes(sentence))
    ) {
      const entry = library?.templates.find((t) => t.id === input.templateId);
      if (
        !entry ||
        entry.decision !== "approved" ||
        input.reviewed !== true ||
        !next.response.includes(entry.text)
      )
        throw new ApplicationError(
          "Select an approved response and confirm your review for this case.",
          403,
        );
      next.templateId = entry.id;
    } else delete next.templateId;
    next.status =
      prior.kind === "support" && !prior.aiFlag ? "closed" : "review";
  } else if (
    (action === "approve" || action === "return") &&
    prior.status === "review" &&
    prior.assigned !== user.id
  ) {
    next.status = action === "approve" ? "closed" : "assigned";
  } else throw deny();
  const reason =
    action === "respond"
      ? next.response
      : typeof input.reason === "string" && input.reason.trim()
        ? input.reason.trim().slice(0, 400)
        : undefined;
  if (!reason || reason.length < 4)
    throw new ApplicationError("Give a reason for this decision.");
  next.history = [...prior.history, { action, at, by: user.id, reason }];
  return cases.map((c) => (c.id === id ? next : c));
}

// Export controlled metadata only. Keep identifiers, staff names, case notes,
// messages, attachments and timestamps out of shareable reports.
export function caseReport(cases: Cases) {
  const counts = new Map<string, number>();
  for (const c of cases) {
    const label = [c.kind, c.status, c.aiFlag ?? "No AI flag"].join(" · ");
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts]
    .map(([label, count]) => label + " · " + count)
    .sort()
    .join("\n");
}
