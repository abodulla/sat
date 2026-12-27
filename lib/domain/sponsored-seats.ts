import type { StudentEntitlements } from "./student-entitlements.ts";
import { parseStudentEntitlements } from "./student-entitlements.ts";
import { ApplicationError } from "../server/errors.ts";
export type SponsoredSeat = {
  id: string;
  learner: string;
  classroom: string;
  management: string;
  consent: string;
  joined: string;
  simulatedUntil?: number;
};
export type SeatBudget = {
  count: number;
  until: number;
  limits: StudentEntitlements;
};
export type SeatLedger = {
  revision: string;
  budget: SeatBudget;
  seats: SponsoredSeat[];
  history: { at: number; action: string; actor: string; ref: string; reason?: string }[];
};
export type SeatView = {
  revision: string;
  budget: SeatBudget;
  used: number;
  seats: { id: string; learner?: string; classroom?: string }[];
  history: {at:number;action:string;actor:string;reason?:string}[];
  primary: boolean;
};
export function initialSeats(): SeatLedger {
  return {
    revision: "initial",
    budget: { count: 0, until: 0, limits: { tutor: 0, agent: 0, coach: 0 } },
    seats: [],
    history: [],
  };
}
export function activeSeats(ledger: SeatLedger, now: number) {
  return ledger.budget.until > now
    ? ledger.seats.filter((s) => s.simulatedUntil === undefined || s.simulatedUntil > now)
    : [];
}

export function changeSeats(
  ledger: SeatLedger,
  actor: string,
  revision: string,
  now: number,
  input: Record<string, unknown>,
  seat?: SponsoredSeat,
): SeatLedger {
  if (input.expected !== ledger.revision)
    throw new ApplicationError("Seat assignments changed. Refresh first.", 409);
  const { action } = input;
  const reason=typeof input.reason==="string"?input.reason.trim():"";
  if(reason.length<4 || reason.length>250) throw new ApplicationError("Give a reason in 4–250 characters.");
  const active = activeSeats(ledger, now);
  let seats = active,
    budget = ledger.budget,
    ref = "";
  if (action === "provision") {
    const { count, days } = input;
    if (
      typeof count !== "number" ||
      !Number.isInteger(count) ||
      count < 0 ||
      count > 1000 ||
      typeof days !== "number" ||
      !Number.isInteger(days) ||
      days < 1 ||
      days > 366
    )
      throw new ApplicationError(
        "Choose 0–1000 seats and a duration of 1–366 days.",
      );
    if (count > 0 && count < active.length)
      throw new ApplicationError(
        "Release surplus seats before reducing the allocation.",
        409,
      );
    let limits: StudentEntitlements;
    try {
      limits = parseStudentEntitlements(input.limits);
    } catch {
      throw new ApplicationError(
        "Each hourly limit must be between 0 and 120.",
      );
    }
    if (count && !Object.values(limits).some(Boolean))
      throw new ApplicationError("Set at least one positive hourly limit.");
    if (!count) seats = [];
    budget = { count, until: count ? now + days * 86400000 : 0, limits };
    ref = JSON.stringify(budget);
  } else if (action === "grant" && seat) {
    if (
      budget.until <= now ||
      active.length >= budget.count ||
      active.some((s) => s.learner === seat.learner)
    )
      throw new ApplicationError(
        "No remaining seat or this learner already has a seat.",
        409,
      );
    seats = [...active, seat];
    ref = seat.id;
  } else if (action === "release") {
    const match = active.find((s) => s.id === input.seat);
    if (!match) throw new ApplicationError("Seat unavailable.", 409);
    seats = active.filter((s) => s !== match);
    ref = match.id;
  } else throw new ApplicationError("Unsupported seat change.");
  return {
    revision,
    budget,
    seats,
    history: [...ledger.history, { at: now, action, actor, ref, reason }].slice(-500),
  };
}
