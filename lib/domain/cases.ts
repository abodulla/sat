import { ApplicationError } from "../server/errors.ts";
type Actor = { id: string; role?: string };
export type CaseKind = "support" | "correction" | "incident" | "relationship";
type Audit = { action: string; by: string; at: string; reason?: string };
type Ticket = {
  id: string;
  kind: CaseKind;
  summary: string;
  createdAt: string;
  owner: string;
  priority?:"Normal"|"High";
  assigned?: string;
  response?: string;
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
            ...(c.priority?{priority:c.priority}:{}),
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
      (kind !== "support" && kind !== "incident" && kind !== "correction" && kind !== "relationship") ||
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
    next.status = prior.kind === "support" ? "closed" : "review";
  } else if (
    (action === "approve" || action === "return") &&
    prior.status === "review" &&
    prior.assigned !== user.id
  ) {
    next.status = action === "approve" ? "closed" : "assigned";
  } else throw deny();
  const reason = action==="respond" ? next.response :
    typeof input.reason==="string" && input.reason.trim() ? input.reason.trim().slice(0,400) : undefined;
  if(!reason || reason.length<4) throw new ApplicationError("Give a reason for this decision.");
  next.history = [...prior.history, { action, at, by: user.id, reason }];
  return cases.map((c) => (c.id === id ? next : c));
}
