import { displayDate } from "../client/format.ts";
import { reject } from "../server/errors.ts";
import type { GuardianPermissions } from "./consent-links.ts";

export const prompts = [
  "What would make it easier to find quiet time this week?",
  "Can we talk through one tricky question together?",
  "Could we plan a short break after practice?",
];
export const celebrations = [
  "I kept going when a question felt difficult.",
  "I found a new way to check my work.",
  "I explained a solution in my own words.",
];
export const prepTasks = [
  "Check the admission ticket, test center and route.",
  "Check the ID requirements and pack an accepted ID.",
  "Charge the testing device and finish Bluebook exam setup.",
  "Pack a charger, pencils, water and a snack for the break.",
];
export const weekdays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export type Preferences = {
  weekly: boolean;
  day: number;
  hour: number;
  zone: string;
  quietFrom: number;
  quietTo: number;
  urgent: boolean;
  exam?: string;
};
export const defaults: Preferences = {
  weekly: false,
  day: 0,
  hour: 16,
  zone: "UTC",
  quietFrom: 21,
  quietTo: 8,
  urgent: false,
};
type Exam = { day: string; zone: string; id: string; review?: string };
type Notice = { kind: "weekly" | "exam"; key: string; at: number };
type Card = { week: string; index: number; consent: string };
export type FamilyBoardData = {
  revision: string;
  calendarEpoch?: string;
  prefs?: Preferences;
  tasks?: boolean[];
  exam?: Exam;
  prompt?: Card;
  achievement?: Card;
  outbox: Notice[];
};
export type BoardView = {
  revision: string;
  prefs?: Preferences;
  tasks?: boolean[];
  exam?: Exam;
  dates?: string[];
  reviews?: Record<string, string>;
  messages: string[];
  activity: boolean;
  promptChosen: boolean;
  celebrated: boolean;
};
function validZone(value: unknown): string {
  if (typeof value !== "string" || !value || value.length > 80 || /^[+-]/.test(value))
    reject("Choose a time zone.");
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: value,
    }).resolvedOptions().timeZone;
  } catch {
    reject("Choose a valid time zone.");
  }
}
export function clock(now: number, zone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const field = (key: string) => parts.find((part) => part.type === key)!.value;
  const day = field("year") + "-" + field("month") + "-" + field("day");
  const dow = new Date(day).getUTCDay();
  return {
    day,
    dow,
    hour: Number(field("hour")),
    week: new Date(Date.parse(day) - dow * 86400000).toISOString().slice(0, 10),
  };
}
export function quiet(prefs: Preferences, hour: number) {
  const { quietFrom: a, quietTo: b } = prefs;
  return a > b ? hour >= a || hour < b : hour >= a && hour < b;
}
function number(value: unknown, max = 23, min = 0) {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < min ||
    value > max
  )
    reject("Invalid selection.");
  return value;
}
function toggle(value: unknown) {
  if (typeof value !== "boolean") reject("Choose on or off.");
  return value;
}
export function editBoard(
  board: FamilyBoardData,
  input: Record<string, unknown>,
  student: boolean,
  allowed: GuardianPermissions,
  consent: string,
  dates: string[],
  now: number,
  revision: string,
  reviews?: ReadonlyMap<string, string>,
) {
  if (input.revision !== board.revision)
    reject("This family board changed. Reload before saving.", 409);
  const week = clock(now, "UTC").week;
  switch (input.action) {
    case "preferences": {
      if (student) reject("Guardian preferences only.", 403);
      const prefs: Preferences = {
        weekly: toggle(input.weekly),
        day: number(input.day, 6),
        hour: number(input.hour),
        zone: validZone(input.zone),
        quietFrom: number(input.quietFrom),
        quietTo: number(input.quietTo),
        urgent: toggle(input.urgent),
      };
      if (input.exam) {
        if (!allowed.calendar || !board.exam || board.exam.id !== input.exam ||
          !dates.includes(board.exam.day) || board.exam.day <= clock(now, board.exam.zone).day)
          reject("Check the new test date before opting in.", 409);
        prefs.exam = board.exam.id;
      }
      board.prefs = prefs;
      break;
    }
    case "task": {
      if (!allowed.calendar) reject("Calendar sharing required.", 403);
      (board.tasks ??= prepTasks.map(() => false))[
        number(input.index, prepTasks.length - 1)
      ] = toggle(input.done);
      break;
    }
    case "exam": {
      if (!student || !allowed.calendar)
        reject("Student calendar sharing required.", 403);
      if (input.day === null) delete board.exam;
      else {
        const zone = validZone(input.zone);
        if (
          typeof input.day !== "string" ||
          !dates.includes(input.day) ||
          input.day <= clock(now, zone).day ||
          input.confirm !== true
        )
          reject("Confirm a future published SAT date.");
        const review = reviews?.get(input.day);
        if (review && input.review !== review)
          reject("This date changed. Reload before confirming.", 409);
        board.exam = { day: input.day, zone, id: revision, ...(review ? { review } : {}) };
      }
      if (board.prefs) delete board.prefs.exam;
      board.outbox = board.outbox.filter((n) => n.kind !== "exam");
      delete board.tasks;
      break;
    }
    case "prompt":
    case "achievement": {
      const achievement = input.action === "achievement";
      if (!student || (achievement && !allowed.activity))
        reject("This message cannot be shared.", 403);
      const index = number(
        input.index,
        (achievement ? celebrations : prompts).length - 1,
        achievement ? 0 : -1,
      );
      if (index >= 0 && input.confirm !== true)
        reject("Approve this message before sending.");
      if (board[input.action]?.week === week)
        reject("Already decided for this week.", 409);
      board[input.action] = { index, week, consent };
      break;
    }
    default:
      reject("Choose a family action.");
  }
  board.revision = revision;
}

// Local in-app outbox. Reserve each delivery once, but never store learning
// data here. Project only currently shared fields on every authorized read.
export function dispatch(
  board: FamilyBoardData,
  allowed: GuardianPermissions,
  now: number,
  dates: string[],
) {
  const p = board.prefs;
  if (!p) return false;
  const local = clock(now, p.zone);
  const silent = quiet(p, local.hour);
  let changed = false;
  const enqueue = (kind: Notice["kind"], key: string) => {
    if (board.outbox.some((n) => n.kind === kind && n.key === key)) return;
    board.outbox = [...board.outbox.slice(-31), { kind, key, at: now }];
    changed = true;
  };
  if (
    !silent &&
    p.weekly &&
    Object.values(allowed).some(Boolean) &&
    (local.dow > p.day || (local.dow === p.day && local.hour >= p.hour))
  )
    enqueue("weekly", local.week);
  const exam = board.exam;
  if (
    allowed.calendar &&
    exam &&
    dates.includes(exam.day) &&
    p.exam === exam.id &&
    (!silent || p.urgent)
  ) {
    const there = clock(now, exam.zone);
    if (
      Date.parse(exam.day) - Date.parse(there.day) === 86400000 &&
      there.hour >= 9
    )
      enqueue("exam", exam.id);
  }
  return changed;
}
export function boardView(
  board: FamilyBoardData,
  student: boolean,
  allowed: GuardianPermissions,
  consent: string,
  dates: string[],
  now: number,
  digest: string,
  reviews?: ReadonlyMap<string, string>,
): BoardView {
  const p = board.prefs;
  const week = clock(now, "UTC").week;
  const messages: string[] = [];
  const exam =
    allowed.calendar &&
    board.exam &&
    dates.includes(board.exam.day) &&
    clock(now, board.exam.zone).day <= board.exam.day
      ? board.exam
      : undefined;
  const earliest = clock(now, "Etc/GMT+12").day;
  const upcoming = student && allowed.calendar
    ? dates.filter(day => day > earliest).sort()
    : undefined;
  const prompt = board.prompt?.week === week ? board.prompt : undefined;
  const achievement =
    allowed.activity &&
    board.achievement?.week === week &&
    board.achievement.consent === consent
      ? board.achievement
      : undefined;
  if (prompt && prompt.index >= 0) messages.push(prompts[prompt.index]);
  if (achievement) messages.push(celebrations[achievement.index]);
  if (!student && p) {
    const local = clock(now, p.zone);
    for (const n of board.outbox) {
      if (n.kind === "weekly" && n.key === local.week && p.weekly && digest)
        messages.push("Weekly update · " + digest);
      if (n.kind === "exam" && exam?.id === n.key && p.exam === n.key)
        messages.push(
          "SAT reminder · " +
            displayDate(exam.day) +
            " (" +
            exam.zone +
            "). Check your ticket and packing list.",
        );
    }
  }
  return {
    revision: board.revision,
    activity: allowed.activity,
    messages,
    promptChosen: !!prompt,
    celebrated: !!achievement,
    ...(student
      ? {}
      : {
          prefs: {
            ...(p ?? defaults),
            exam: exam && p?.exam === exam.id ? exam.id : undefined,
          },
        }),
    ...(allowed.calendar
      ? {
          tasks: board.tasks ?? prepTasks.map(() => false),
          exam,
          dates: upcoming,
          reviews: upcoming && reviews ? Object.fromEntries(upcoming.map(day => [day, reviews.get(day) ?? ""])) : undefined,
        }
      : {}),
  };
}

/** Calendar withdrawal is independent of changes to other sharing scopes.
 * Invalidate old forms and opt-ins even if the same date is approved again. */
export function reconcileBoard(
  board: FamilyBoardData,
  allowed: GuardianPermissions,
  calendarEpoch: string | undefined,
  dates: ReadonlyMap<string, string>,
  revision: string,
) {
  const changed = board.calendarEpoch !== calendarEpoch;
  const withdrawn = board.exam && (!allowed.calendar ||
    dates.get(board.exam.day) !== (board.exam.review ?? ""));
  if (!changed && !withdrawn && (allowed.calendar || !board.tasks)) return false;
  if (changed || !allowed.calendar) delete board.tasks;
  if (board.prefs) delete board.prefs.exam;
  delete board.exam;
  board.outbox = board.outbox.filter(n => n.kind !== "exam");
  if (calendarEpoch) board.calendarEpoch = calendarEpoch;
  else delete board.calendarEpoch;
  board.revision = revision;
  return true;
}
