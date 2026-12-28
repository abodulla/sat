/** All text crossing the audience boundary comes from this English catalog.
 * Never spread private reports (especially test evidence) into a status feed. */
export const monitoring = {
  storage: {
    label: "Storage",
    tasks: "Saving progress, signing in and restoring backups",
    fallback:
      "Keep the current tab open. Export pending work and retry sync when available.",
    test: "Read back an isolated save and verify that stale writes are rejected.",
  },
  email: {
    label: "Email",
    tasks: "Verification, password reset and invitations",
    fallback: "Use Help for support. Wait before requesting another link.",
    test: "Verify receipt and link handling in an isolated mailbox.",
  },
  ai: {
    label: "AI",
    tasks: "Study Agent, tutoring and lesson generation",
    fallback:
      "Use saved lessons and independent practice. Retry assistance later.",
    test: "Verify a permitted test prompt returns a usable English explanation.",
  },
} as const;
export type Service = keyof typeof monitoring;
export const services = Object.keys(monitoring) as Service[];
export const audiences = {
  student: "Students",
  instructor: "Instructors",
  parent: "Parents",
  center: "Learning centers",
  admin: "Administrators",
};
type Audience = keyof typeof audiences;
export const guidance = {
  safety:
    "Keep sign-in links private. If you suspect an account change, open Help to contact support.",
  access:
    "Check your account and sharing permissions before requesting access. Open Help for instructions.",
  recovery:
    "Save pending changes before switching devices. If a save fails, keep the current tab open and retry.",
};
type Topic = keyof typeof guidance;
export type Observation = { at: string; passed: boolean; lastSuccess?: string };
type Check = Observation & { evidence: string };
export type Report = Operations & {
  observed: Record<Service, Observation | null>;
};
type Approval = { by: string; at: string };
export type Incident = {
  id: string;
  service: Service;
  owner: string;
  opened: string;
  author: string;
  cause: string;
  due: string;
  correction: string;
  recovery?: Check;
  resolution?: { at: string; evidence: string; by: string };
  outageApproval?: Approval;
  recoveryApproval?: Approval;
};
type Notice = {
  id: string;
  audience: Audience;
  topic: Topic;
  by: string;
  at: string;
  approval?: Approval;
  withdrawn?: string;
};
export type Rehearsal = {
  at: string;
  restored: number;
  retained: number;
  denied: number;
  elapsedMs?: number;
  rollbackVerified: boolean;
  staleRejected: boolean;
};
export type Operations = {
  revision: number;
  checks: Partial<Record<Service, Check>>;
  incidents: Incident[];
  notices: Notice[];
  rehearsals: Rehearsal[];
  audit: {
    id: string;
    digest: string;
    action: string;
    by: string;
    at: string;
    target: string;
    reason: string;
  }[];
};
export type ServiceStatus = {
  updates: { service: string; message: string; at: string }[];
  notices: { message: string; at: string }[];
};
export function emptyOperations(): Operations {
  return {
    revision: 0,
    checks: {},
    incidents: [],
    notices: [],
    rehearsals: [],
    audit: [],
  };
}
export function updateText(service: Service, resolved: boolean) {
  const { tasks, fallback } = monitoring[service];
  return resolved
    ? "Recovery checks passed. You can retry affected tasks."
    : tasks + " may be interrupted. " + fallback;
}
export function noticeText({
  topic,
  audience,
}: Pick<Notice, "topic" | "audience">) {
  return audiences[audience] + " — " + guidance[topic];
}
export function serviceStatus(state: Operations, role: string): ServiceStatus {
  const updates = services.flatMap((service) => {
    const incident = state.incidents.find(
      (i) => i.service === service && (i.outageApproval || i.recoveryApproval),
    );
    const approval = incident?.recoveryApproval ?? incident?.outageApproval;
    return approval
      ? [
          {
            service: monitoring[service].label,
            message: updateText(service, !!incident?.recoveryApproval),
            at: approval.at,
          },
        ]
      : [];
  });
  const notices = state.notices.flatMap((n) =>
    n.approval && !n.withdrawn && n.audience === role
      ? [{ message: noticeText(n), at: n.approval.at }]
      : [],
  );
  return { updates, notices };
}
export class OperationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
function note(value: unknown, label: string) {
  if (
    typeof value !== "string" ||
    value.trim().length < 12 ||
    value.length > 300 ||
    !/[a-z]{3}/i.test(value) ||
    /[^\x20-\x7E]|@|https?:|\d{8}/i.test(value)
  )
    throw new OperationError(
      "Enter " +
        label +
        " in English (12–300 characters). Omit links, credentials and personal details.",
    );
  return value.trim();
}
function choice<T extends object>(
  options: T,
  value: unknown,
): Extract<keyof T, string> {
  if (typeof value !== "string" || !Object.hasOwn(options, value))
    throw new OperationError("Choose a valid option.");
  return value as Extract<keyof T, string>;
}
function deadline(value: unknown, at: string) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\d$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value ||
    value < at.slice(0, 10)
  )
    throw new OperationError("Choose today or a future deadline in UTC.");
  return value;
}
export type Command = Record<string, unknown>;
/** Pure transition with compare-and-set revision and actor-bound replay protection.
 * Only the server can supply the result of an isolated restore. */
export function applyOperation(
  current: Operations,
  input: Command,
  by: string,
  at: string,
  digest: string,
  result?: Rehearsal,
): Operations {
  const { id, action } = input;
  if (
    typeof id !== "string" ||
    !/^[a-z0-9-]{16,64}$/i.test(id) ||
    typeof action !== "string"
  )
    throw new OperationError("Invalid request.");
  const previous = current.audit.find((a) => a.id === id);
  if (previous) {
    if (previous.by !== by || previous.digest !== digest)
      throw new OperationError(
        "This request identifier is already in use.",
        409,
      );
    return current;
  }
  if (input.revision !== current.revision)
    throw new OperationError(
      "This record changed. Reload and review it before continuing.",
      409,
    );
  const state = structuredClone(current);
  let target = id;
  let reason = "";
  const approval = { by, at };
  const independent = (author: string) => {
    if (author === by)
      throw new OperationError(
        "A different administrator must approve this update.",
        403,
      );
  };
  if (action === "rehearse") {
    if (
      input.isolated !== true ||
      !result ||
      !result.rollbackVerified ||
      !result.staleRejected ||
      !result.denied ||
      !result.retained
    )
      throw new OperationError(
        "An isolated recovery with verified rollback is required.",
      );
    state.rehearsals = [result, ...state.rehearsals].slice(0, 20);
    reason = "Verified isolated recovery and rollback";
  } else if (action === "draft") {
    if (input.channel !== "help")
      throw new OperationError(
        "External delivery is disabled. Use manual Help access only.",
        403,
      );
    const audience = choice(audiences, input.audience),
      topic = choice(guidance, input.topic);
    if (
      state.notices.some(
        (n) => !n.withdrawn && n.audience === audience && n.topic === topic,
      )
    )
      throw new OperationError(
        "This notice is already in review or available in Help.",
        409,
      );
    state.notices.unshift({ id, by, at, audience, topic });
    reason = noticeText({ topic, audience });
  } else if (action === "approveNotice" || action === "withdraw") {
    const n = state.notices.find((n) => n.id === input.target);
    if (!n || n.withdrawn)
      throw new OperationError("This notice is no longer available.", 409);
    target = n.id;
    if (action === "approveNotice") {
      if (n.approval) throw new OperationError("Already approved.", 409);
      independent(n.by);
      n.approval = approval;
      reason = "Reviewed for " + audiences[n.audience] + " in Help";
    } else {
      n.withdrawn = at;
      reason = note(input.reason, "the withdrawal reason");
    }
  } else if (action === "check") {
    const service = choice(monitoring, input.service);
    const last = state.checks[service];
    const active = state.incidents.find(
      (i) => i.service === service && !i.resolution,
    );
    const passed = input.passed;
    if (typeof passed !== "boolean")
      throw new OperationError("Record a test result.");
    reason = note(input.evidence, "test evidence");
    const check = {
      at,
      passed,
      evidence: reason,
      lastSuccess: passed ? at : last?.lastSuccess,
    };
    state.checks[service] = check;
    if (active) {
      target = active.id;
      active.recovery = check;
    } else if (!passed) {
      state.incidents.unshift({
        id,
        service,
        owner: by,
        author: by,
        opened: at,
        cause: reason,
        due: deadline(input.due, at),
        correction: note(input.correction, "a corrective action"),
      });
    } else target = service;
  } else {
    const incident = state.incidents.find((i) => i.id === input.target);
    if (
      !incident ||
      state.incidents.find((i) => i.service === incident.service) !== incident
    )
      throw new OperationError("Review the latest incident first.", 409);
    target = incident.id;
    if (action === "approveStatus") {
      if (incident.resolution) {
        if (incident.recoveryApproval)
          throw new OperationError("Recovery already approved.", 409);
        independent(incident.resolution.by);
        incident.recoveryApproval = approval;
      } else {
        if (incident.outageApproval)
          throw new OperationError("Outage already approved.", 409);
        independent(incident.author);
        incident.outageApproval = approval;
      }
      reason = updateText(incident.service, !!incident.resolution);
    } else {
      if (incident.resolution)
        throw new OperationError("The incident has closed.", 409);
      if (action === "claim") {
        reason = note(input.reason, "a handover reason");
        incident.owner = by;
      } else {
        if (incident.owner !== by)
          throw new OperationError(
            "Only the assigned owner can change this report.",
            403,
          );
        if (action === "plan") {
          incident.due = deadline(input.due, at);
          incident.correction = reason = note(
            input.correction,
            "a corrective action",
          );
          delete incident.recovery;
        } else if (action === "resolve") {
          if (!incident.recovery?.passed)
            throw new OperationError(
              "Record a successful recovery test after the last change.",
            );
          reason = note(input.evidence, "resolution evidence");
          incident.resolution = { by, at, evidence: reason };
        } else throw new OperationError("Unknown operation.");
      }
    }
  }
  state.audit.unshift({ id, digest, action, at, by, target, reason });
  state.audit = state.audit.slice(0, 1000);
  state.revision++;
  return state;
}
