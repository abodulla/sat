import { reject } from "../server/errors.ts";
import type { AcademicReport } from "./center-academic.ts";
import { MAX_CLASSROOM_EVENTS } from "./classroom-events.ts";
import type { ManagedClassroomView } from "./center-management.ts";
import {
  activeSeats,
  changeSeats,
  type SeatLedger,
  type SponsoredSeat,
} from "./sponsored-seats.ts";

export type Candidate = {
  learner: string;
  name: string;
  classroom: string;
  roomName: string;
};
export function seatForecast(
  classes: number,
  enrollments: Candidate[],
  covered: Set<string>,
  ledger: SeatLedger,
  now: number,
) {
  // Choose one stable enrollment as the authority for each new seat.
  const unique = new Map<string, Candidate>();
  for (const row of enrollments) {
    const old = unique.get(row.learner);
    if (!old || row.classroom < old.classroom) unique.set(row.learner, row);
  }
  const seats = activeSeats(ledger, now);
  const available =
    ledger.budget.until > now
      ? Math.max(0, ledger.budget.count - seats.length)
      : 0;
  const held = new Set(seats.map((s) => s.learner));
  const uncovered = [...unique.values()].filter(
    (row) => !covered.has(row.learner),
  );
  const candidates = uncovered.filter((row) => !held.has(row.learner));
  return {
    forecast: {
      classes,
      enrollments: enrollments.length,
      learners: unique.size,
      covered: unique.size - uncovered.length,
      demand: uncovered.length,
      blocked: uncovered.length - candidates.length,
      available,
      shortfall: Math.max(0, uncovered.length - available),
    },
    candidates,
  };
}

export function selectBatch(
  learners: unknown,
  candidates: Candidate[],
  available: number,
) {
  if (
    !Array.isArray(learners) ||
    !learners.length ||
    learners.length > 200 ||
    !learners.every((id) => typeof id === "string") ||
    new Set(learners).size !== learners.length
  )
    reject("Choose 1–200 distinct learners.");
  if (learners.some((id) => !candidates.some((c) => c.learner === id)))
    reject("A learner is no longer eligible. Refresh the forecast.", 409);
  if (learners.length > available)
    reject("This batch exceeds the available seats.", 409);
  return [...learners].sort() as string[];
}

export function allocateBatch(
  ledger: SeatLedger,
  actor: string,
  reason: unknown,
  now: number,
  seats: SponsoredSeat[],
) {
  if (!seats.length) reject("Choose learners first.");
  // Build the entire change in memory before a single conditional write.
  return seats.reduce(
    (next, seat) =>
      changeSeats(
        next,
        actor,
        seat.id,
        now,
        {
          action: "grant",
          expected: next.revision,
          reason,
        },
        { ...seat, simulatedUntil: ledger.budget.until },
      ),
    ledger,
  );
}

export type PlanningView = ReturnType<typeof seatForecast> & {
  enabled: boolean;
  until: number;
  revision: string;
  preview?: { learners: string[]; token: string };
};

export function suggestions(
  report: AcademicReport,
  events: ManagedClassroomView["events"],
  recipients: number,
  now: number,
) {
  const { current: r } = report;
  const source = [
    `Academic follow-up · ${report.classroom} · ${r.from} to ${r.to} UTC`,
    `${r.students} enrolled · ${r.assignments} assignments · ${r.completed} of ${r.assigned} completed`,
  ];
  if (!r.students)
    return { source, announcement: null, timetable: null, recipients };
  const incomplete = r.completed < r.assigned;
  const topic = incomplete
    ? "Assignment workshop"
    : r.assignments
      ? "SAT review"
      : "SAT study orientation";
  const description = incomplete
    ? "Bring your assignment questions and review unfinished work with the class."
    : r.assignments
      ? "Bring a question from your latest SAT work to discuss with the class."
      : "Bring your SAT study goals and prepare a question about getting started.";
  const announcement = recipients ? description : null;
  // Offer a daylight UTC slot in the next week, respecting existing class events.
  const day = 86400000,
    first = Math.floor(now / day) * day + day + 14 * 3600000;
  if (events.length < MAX_CLASSROOM_EVENTS)
    for (let i = 0; i < 7; i++) {
      const start = first + i * day,
        end = start + 45 * 60000;
      if (
        events.some(
          (e) =>
            Date.parse(e.startsAt) < end &&
            (e.endsAt ? Date.parse(e.endsAt) : Date.parse(e.startsAt) + 1) >
              start,
        )
      )
        continue;
      return {
        source,
        announcement,
        recipients,
        timetable: {
          title: topic,
          description,
          startsAt: new Date(start).toISOString(),
          endsAt: new Date(end).toISOString(),
        },
      };
    }
  return { source, announcement, recipients, timetable: null };
}
export type AssistantView = ReturnType<typeof suggestions> & {
  revision: string;
};
