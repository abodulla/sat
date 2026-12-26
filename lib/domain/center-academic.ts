import type { Classroom } from "../academy.ts";
import {
  hasCenterEnrollmentConsent,
  managementScopes,
} from "./center-management.ts";
import { centerRoomSummary } from "./consent-summaries.ts";
import { buildGradebook, csvField } from "./gradebook.ts";
import { latestClassroomSubmissions } from "./classroom-submission-index.ts";
import {
  type AcademicRoom,
  releasedWork,
  outcome,
} from "./teaching-evidence.ts";
import { reviewSkill, skillLabel } from "./review-skill.ts";
import { originalVersion } from "../server/academic-version.ts";
import { reject } from "../server/errors.ts";

const day = 86400000;
export const dateOnly = (n: number) => new Date(n).toISOString().slice(0, 10);
export function period(from: unknown, to: unknown, now = Date.now()) {
  const end = to ?? dateOnly(now);
  const start = from ?? dateOnly(now - 29 * day);
  const valid = (v: unknown): v is string =>
    typeof v === "string" &&
    /^20\d\d-\d\d-\d\d$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    dateOnly(Date.parse(v)) === v;
  if (
    !valid(start) ||
    !valid(end) ||
    start > end ||
    end > dateOnly(now) ||
    Date.parse(end) - Date.parse(start) >= 366 * day
  )
    reject("Choose up to 366 days ending today or earlier (UTC).");
  const duration = Date.parse(end) - Date.parse(start) + day;
  return {
    current: { from: start, to: end },
    previous: {
      from: dateOnly(Date.parse(start) - duration),
      to: dateOnly(Date.parse(end) - duration),
    },
  };
}
type Range = ReturnType<typeof period>["current"];

export function demand(room: Classroom, range: Range) {
  if (!managementScopes(room).includes("enrollment")) return null;
  const members = new Set(room.members.map((m) => m.id));
  // A declined or cancelled request is removed from pendingMembers. Offers refer
  // to the same queue and must never add another seat to the forecast.
  const waiting = new Map<string, number>();
  for (const m of room.pendingMembers ?? []) {
    const at = Date.parse(m.joinedAt);
    if (
      !members.has(m.id) &&
      hasCenterEnrollmentConsent(room, m) &&
      Number.isFinite(at)
    )
      waiting.set(m.id, Math.max(waiting.get(m.id) ?? 0, at));
  }
  const confirmed = members.size,
    upper = confirmed + waiting.size;
  const capacity = room.capacity ?? null;
  return {
    confirmed,
    waiting: waiting.size,
    requestedInPeriod: [...waiting.values()].filter(
      (t) => dateOnly(t) >= range.from && dateOnly(t) <= range.to,
    ).length,
    lower: confirmed,
    upper,
    capacity,
    unmet: capacity === null ? null : Math.max(0, upper - capacity),
  };
}

/** Compare assignment cohorts by publication date, using their current status.
 * A retake or a correction updates the original cohort, never a second period. */
export function academicPeriod(
  source: AcademicRoom,
  range: Range,
  now = Date.now(),
) {
  const start = Date.parse(range.from),
    end = Math.min(now + 1, Date.parse(range.to) + day);
  const inRange = (s: string) => Date.parse(s) >= start && Date.parse(s) < end;
  const members = source.members.filter((m) =>
    hasCenterEnrollmentConsent(source, m),
  );
  const joined = new Map(members.map((m) => [m.id, Date.parse(m.joinedAt)]));
  const room = {
    ...source,
    members,
    assignments: source.assignments.filter(
      (a) =>
        inRange(a.createdAt) &&
        (!a.rules?.starts || Date.parse(a.rules.starts) <= now),
    ),
    submissions: source.submissions.filter(
      (s) =>
        Date.parse(s.submittedAt) >= (joined.get(s.studentId) ?? Infinity) &&
        Date.parse(s.submittedAt) <= now,
    ),
    attendance: source.attendance?.filter(
      (m) =>
        inRange(m.date) &&
        Date.parse(m.date) + day > (joined.get(m.studentId) ?? Infinity),
    ),
  };
  const { students, assignments, attendance, performance } = centerRoomSummary(
    room,
    source.teacherName,
  );
  const pairs = buildGradebook(room, {}, new Date(now)).filter(
    (p) => p.status !== "excused",
  );
  const assigned = new Set(pairs.map((p) => p.studentId));
  const current = latestClassroomSubmissions(room);
  const active = new Map(room.assignments.map((a) => [a.id, a.rules?.active]));
  const keys = new Set(
    pairs.map((p) => JSON.stringify([p.studentId, p.assignmentId])),
  );
  const submitted = [...current.values()].filter((s) =>
    keys.has(JSON.stringify([s.studentId, s.assignmentId])),
  );
  const participation = new Set(submitted.map((s) => s.studentId));
  for (const p of pairs)
    if (active.get(p.assignmentId)?.[p.studentId])
      participation.add(p.studentId);
  const work = releasedWork(room, now);
  const usable = new Map(work.map((s) => [s.id, s]));
  const groups = new Map<
    string,
    { people: Set<string>; correct: number; total: number }
  >();
  for (const s of work)
    for (const q of s.review) {
      for (const label of [
        q.section === "rw" ? "Reading and Writing" : "Math",
        skillLabel(reviewSkill(q)),
      ]) {
        if (!label) continue;
        const group = groups.get(label) ?? {
          people: new Set<string>(),
          correct: 0,
          total: 0,
        };
        group.people.add(s.studentId);
        group.total++;
        group.correct += Number(q.isCorrect);
        groups.set(label, group);
      }
    }
  const breakdown = [...groups].flatMap(([label, g]) =>
    g.people.size >= 3
      ? [{ label, learners: g.people.size, correct: g.correct, total: g.total }]
      : [],
  );
  const lessons = (source.teachingEvidence?.lessons ?? []).flatMap((l) => {
    const s = usable.get(l.submission);
    if (!s || s.studentId !== l.learner) return [];
    const item = s.review.find(
      (q) => originalVersion(source, s.id, q) === l.version,
    );
    if (!item || reviewSkill(item) !== l.skill) return [];
    return [
      {
        ...outcome(l, s),
        learner: l.learner,
        completed: !!l.completed,
        level: l.level,
        corrected: item.isCorrect,
      },
    ];
  });
  const enough = (rows: { learner: string }[]) =>
    new Set(rows.map((r) => r.learner)).size >= 3;
  const checks = lessons.filter((l) => l.eligible),
    delayed = lessons.filter((l) => l.followUp !== undefined);
  function mastery(level: string) {
    const rows = lessons.filter((l) => l.level === level);
    return enough(rows)
      ? { verified: rows.filter((l) => l.verified).length, total: rows.length }
      : null;
  }
  const followUp = enough(lessons)
    ? {
        assigned: lessons.length,
        completed: lessons.filter((l) => l.completed).length,
        corrected: lessons.filter((l) => l.corrected).length,
        checks: enough(checks)
          ? {
              correct: checks.reduce((n, l) => n + l.correct, 0),
              total: checks.reduce((n, l) => n + l.eligible, 0),
            }
          : null,
        delayed: enough(delayed)
          ? {
              correct: delayed.filter((l) => l.followUp).length,
              total: delayed.length,
            }
          : null,
        standard: mastery("standard"),
        advanced: mastery("advanced"),
      }
    : null;
  return {
    ...range,
    students,
    attendance,
    assignments,
    submissions: submitted.length,
    assigned: pairs.length,
    completed: pairs.filter(
      (p) =>
        p.submissionId !== null ||
        (p.status === "ungraded" &&
          submitted.some(
            (s) =>
              s.assignmentId === p.assignmentId && s.studentId === p.studentId,
          )),
    ).length,
    participants: participation.size,
    population: assigned.size,
    performance,
    breakdown,
    followUp,
    responses: performance
      ? work.filter((s) => s.teacherFeedback?.trim() || s.teacherRubric).length
      : null,
    released: performance ? work.length : null,
  };
}
export function academicReport(
  room: AcademicRoom,
  range: ReturnType<typeof period>,
  branch: string | null,
) {
  return {
    classroom: room.name,
    branch,
    current: academicPeriod(room, range.current),
    previous: academicPeriod(room, range.previous),
    forecast: demand(room, range.current),
  };
}
export type AcademicReport = ReturnType<typeof academicReport>;
export function academicCsv(report: AcademicReport) {
  const rows: (string | number | null)[][] = [
    [
      "Classroom",
      "Branch",
      "From UTC",
      "To UTC",
      "Measure",
      "Value",
      "Denominator",
    ],
  ];
  for (const r of [report.current, report.previous]) {
    function add(label: string, value?: number | null, total?: number | null) {
      rows.push([
        report.classroom,
        report.branch,
        r.from,
        r.to,
        label,
        value ?? null,
        total ?? null,
      ]);
    }
    add("Current enrollment", r.students);
    add("Assignments", r.assignments);
    add("Submission pairs", r.submissions, r.assigned);
    add("Participation", r.participants, r.population);
    add("Completion", r.completed, r.assigned);
    for (const [k, n] of Object.entries(r.attendance))
      add("Attendance " + k, n, r.attendance.recorded);
    add("Released points", r.performance?.earned, r.performance?.possible);
    add("Released accuracy (%)", r.performance?.accuracy);
    add("Instructor responses", r.responses, r.released);
    for (const g of r.breakdown) add(g.label, g.correct, g.total);
    const f = r.followUp;
    add("Corrective lessons completed", f?.completed, f?.assigned);
    add("Corrected sources", f?.corrected, f?.assigned);
    add("Fresh independent checks", f?.checks?.correct, f?.checks?.total);
    add("Delayed checks", f?.delayed?.correct, f?.delayed?.total);
    add("Standard mastery", f?.standard?.verified, f?.standard?.total);
    add("Advanced mastery", f?.advanced?.verified, f?.advanced?.total);
  }
  return rows.map((row) => row.map(csvField).join(",")).join("\r\n") + "\r\n";
}
