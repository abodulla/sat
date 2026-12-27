import type {
  Classroom,
  ClassAssignment,
  ClassroomSubmission,
} from "../academy.ts";
import { reject } from "../server/errors.ts";
import { learnerDeadline } from "./classroom-attempt-timing.ts";

export type Decision = "excused" | "incomplete" | "ungraded" | "missing";
export type WorkRules = {
  recipients?: string[];
  extra?: Record<string, number>;
  attempts?: number;
  starts?: string;
  alternate?: string[];
  forms?: Record<string, "A" | "B">;
  ticket?: boolean;
  decisions?: Record<string, Decision>;
  active?: Record<string, boolean>;
  retry?: Record<string, number>;
  examId?: string;
  revisedKeys?: Record<string, number>;
};
export type Group = {
  id: string;
  name: string;
  members: string[];
  capacity: number;
  slot: string;
};
export type Change = {
  actor: string;
  at: string;
  action: string;
  record: string;
  reason: string;
  before: string;
  after: string;
};
export type RegisterUpdate = {
  id: string;
  studentId: string;
  date: string;
  status: string;
  at: string;
};
export type Move = {
  id: string;
  student: string;
  group: string;
  time: string;
  status: "pending" | "accepted" | "denied";
};
export type Session = {
  id: string;
  series: string;
  link: string;
  file: string;
  question: string;
  votes: Record<string, string>;
  office: boolean;
};
export type LessonBook = {
  groups: Group[];
  moves: Move[];
  changes: Change[];
  updates: RegisterUpdate[];
  drafts: Record<string, string>;
  summaries: Record<string, string>;
  templates: { id: string; language: string; body: string }[];
  pins: string[];
  posts: {
    id: string;
    title: string;
    body: string;
    when: string;
    student?: string;
    sessionUpdate?: boolean;
  }[];
  sessions: Session[];
  priority?: string;
  offers: { student: string; expires: number }[];
  recommendations: {
    student: string;
    group: string;
    evidence: string;
    missing: string;
    author: string;
    reviewed?: string;
  }[];
  makeups: {
    student: string;
    date: string;
    event: string;
    accepted: boolean;
    capacity: number;
  }[];
  oldAttempts: ClassroomSubmission[];
};
export function book(room: Classroom): LessonBook {
  return (room.book ??= {
    groups: [],
    moves: [],
    changes: [],
    updates: [],
    drafts: {},
    summaries: {},
    templates: [],
    pins: [],
    posts: [],
    sessions: [],
    offers: [],
    recommendations: [],
    makeups: [],
    oldAttempts: [],
  });
}
export function noteChange(
  room: Classroom,
  actor: string,
  action: string,
  record: string,
  reason: unknown,
  before: string,
  after: string,
) {
  if (
    typeof reason !== "string" ||
    reason.trim().length < 4 ||
    reason.length > 300
  )
    reject("Give a reason (4–300 characters).");
  book(room).changes.push({
    actor,
    action,
    record,
    reason: reason.trim(),
    before,
    after,
    at: new Date().toISOString(),
  });
}
export function logMark(
  room: Classroom,
  actor: string,
  student: string,
  date: string,
  status: string,
  reason: unknown,
  expected?: unknown,
) {
  const previous =
    room.attendance?.find((m) => m.studentId === student && m.date === date)
      ?.status ?? "clear";
  if (previous === status) return;
  if (expected !== undefined && expected !== previous)
    reject("Attendance changed. Refresh before marking.", 409);
  if (previous !== "clear")
    noteChange(
      room,
      actor,
      "Attendance",
      student + "/" + date,
      reason,
      previous,
      status,
    );
  const b = book(room);
  b.updates.push({
    id: crypto.randomUUID(),
    studentId: student,
    date,
    status: status === "clear" ? "unmarked" : status,
    at: new Date().toISOString(),
  });
}
export function eligible(a: { rules?: WorkRules }, student: string) {
  return !a.rules?.recipients || a.rules.recipients.includes(student);
}
/** Follow-up work keeps the original audience and time accommodations.
 * Never carry forward previous attempts, grades, forms or release state. */
export function followUpRules(
  room: Pick<Classroom, "members">,
  source: Pick<ClassAssignment, "rules">,
) {
  const recipients = room.members
    .map(({ id }) => id)
    .filter((id) => eligible(source, id) && source.rules?.decisions?.[id] !== "excused")
    .sort();
  const extra = Object.fromEntries(
    Object.entries(source.rules?.extra ?? {}).filter(([id]) => recipients.includes(id)),
  );
  return { recipients, extra };
}

export function assignedQuestionIds(a: ClassAssignment) {
  return [...a.questionIds, ...(a.rules?.alternate ?? [])];
}

export function audience(
  room: Classroom,
  groups: string[],
  individuals: string[],
  whole: boolean,
) {
  const ids = new Set(room.members.map((m) => m.id));
  const selected = new Set(whole ? ids : individuals);
  for (const id of groups) {
    const g = room.book?.groups.find((item) => item.id === id);
    if (!g) reject("A selected group changed.", 409);
    for (const member of g.members) if (ids.has(member)) selected.add(member);
  }
  if (
    !selected.size ||
    [...selected, ...individuals].some((id) => !ids.has(id))
  )
    reject("Select currently enrolled learners.");
  return [...selected].sort();
}
export function held(
  a: Pick<ClassAssignment, "withholdSolutions" | "releaseAt"> | undefined,
  now = Date.now(),
) {
  return (
    !a ||
    Boolean(
      a.withholdSolutions && !(a.releaseAt && Date.parse(a.releaseAt) <= now),
    )
  );
}
export function forLearner(a: ClassAssignment, id: string) {
  if (!eligible(a, id)) reject("This activity is unavailable.", 403);
  return {
    ...a,
    questionIds:
      a.rules?.alternate && a.rules.forms?.[id] === "B"
        ? a.rules.alternate
        : a.questionIds,
    dueAt: learnerDeadline(a, id),
    durationMinutes: a.durationMinutes + (a.rules?.extra?.[id] ?? 0),
  };
}
export function checkOpen(a: ClassAssignment, id: string) {
  if (
    !eligible(a, id) ||
    a.rules?.decisions?.[id] === "excused" ||
    (a.rules?.starts && Date.parse(a.rules.starts) > Date.now())
  )
    reject("Activity is unavailable for this learner.", 403);
}
export function workState(
  a: {
    rules?: WorkRules;
    dueAt: string | null;
    extensions?: Record<string, string>;
  },
  id: string,
  submission?: { submittedAt: string },
  now = Date.now(),
) {
  const deadline = learnerDeadline(a, id),
    due = deadline ? Date.parse(deadline) : Infinity;
  return (
    a.rules?.decisions?.[id] ??
    (submission
      ? Date.parse(submission.submittedAt) > due
        ? "late"
        : "submitted"
      : a.rules?.active?.[id]
        ? "saved"
        : due < now
          ? "overdue"
          : "pending")
  );
}
export function sanitizedFeedback(text: string, names: string[]) {
  let clean = text
    .replace(/\S+@\S+\.\S+/g, "[email]")
    .replace(/\+?\d[\d ()-]{7,}\d/g, "[number]");
  for (const name of names
    .flatMap((n) => [n, ...n.split(/\s+/)])
    .filter((n) => n.length >= 2)
    .sort((a, b) => b.length - a.length))
    clean = clean.replaceAll(
      new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu"),
      "[learner]",
    );
  return clean;
}
export function importPreview(
  text: string,
  members: { id: string; name: string }[],
  pending: { id: string; name: string }[],
) {
  const seen = new Set<string>();
  return text
    .trim()
    .split(/\r?\n/)
    .map((row) => {
      const [id, name, ...extra] = row
        .trim()
        .split(",")
        .map((v) => v.trim());
      const person = [...members, ...pending].find((m) => m.id === id);
      const status =
        !person || extra.length || !name || person.name !== name
          ? "Invalid or unconfirmed"
          : seen.has(id)
            ? "Duplicate"
            : members.includes(person)
              ? "Already enrolled"
              : "Ready";
      if (status !== "Invalid or unconfirmed") seen.add(id);
      return { id, name, status };
    });
}
export function moveGroup(room: Classroom, student: string, groupId: string) {
  const b = book(room),
    target = b.groups.find((g) => g.id === groupId);
  if (!target || !room.members.some((m) => m.id === student))
    reject("Roster changed.", 409);
  if (target.members.includes(student)) reject("Already in this group.");
  if (target.members.length >= target.capacity) reject("No seats left.", 409);
  const start = Date.parse(target.slot);
  if (
    room.events?.some(
      (e) =>
        Date.parse(e.startsAt) < start + 3600000 &&
        Date.parse(e.endsAt ?? e.startsAt) > start,
    )
  )
    reject("Class session overlaps the proposed time.", 409);
  for (const g of b.groups)
    g.members = g.members.filter((id) => id !== student);
  target.members.push(student);
}
export function offerCount(room: Classroom, except?: string) {
  return (
    room.book?.offers.filter(
      (o) =>
        o.expires > Date.now() &&
        o.student !== except &&
        room.pendingMembers?.some((m) => m.id === o.student),
    ).length ?? 0
  );
}
