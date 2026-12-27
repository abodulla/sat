import {
  planningView,
  type FamilyScenario,
  type PlanningRecord,
} from "../../domain/license-planning.ts";
import type { KeyValueStore } from "../storage/types.ts";
import {
  invalid,
  count,
  text,
  object,
  conflict,
  EntitlementFailure,
} from "./policy.ts";

const key = "commercial:v1:planning";
function date(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^20\d\d-\d\d-\d\d$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    return invalid("Choose a valid calendar date between 2000 and 2099.");
  return value;
}
function scenario(raw: unknown): FamilyScenario {
  const { start, members, offers } = object(raw);
  if (
    !Array.isArray(members) ||
    members.length < 1 ||
    members.length > 12 ||
    !Array.isArray(offers) ||
    offers.length !== 2
  )
    return invalid("Choose 1–12 learners and two draft offers.");
  return {
    start: date(start),
    members: members.map((entry) => {
      const { personalUntil, sponsoredUntil } = object(entry);
      return {
        ...(personalUntil !== undefined && {
          personalUntil: date(personalUntil),
        }),
        ...(sponsoredUntil !== undefined && {
          sponsoredUntil: date(sponsoredUntil),
        }),
      };
    }),
    offers: offers.map((entry) => {
      const { tier, days, firstCents, additionalCents } = object(entry);
      if (tier !== "Plus" && tier !== "Pro")
        return invalid("Choose Plus or Pro for the draft.");
      return {
        tier,
        days: count(days, "the term in days", 1, 365),
        firstCents: count(
          firstCents,
          "the first price in piastres",
          1,
          100000000,
        ),
        additionalCents: count(
          additionalCents,
          "the additional price in piastres",
          0,
          100000000,
        ),
      };
    }),
  };
}

export async function licensePlanning(
  store: KeyValueStore,
  actor: { id: string; role: string },
  validCenter: (id: string) => Promise<boolean>,
  currentAdmin: (id: string) => Promise<boolean>,
  body?: Record<string, unknown>,
) {
  if (actor.role !== "admin")
    throw new EntitlementFailure(
      "role_forbidden",
      "Administrator access required.",
      403,
    );
  const saved = await store.get<PlanningRecord>(key);
  const current = saved ?? { revision: 0, estimates: [], audit: [] };
  if (!body) return planningView(current);
  const reason = text(body.reason, "a reason", 240);
  const next: PlanningRecord = { ...current, revision: current.revision + 1 };
  let change: string;
  if (body.action === "compare") {
    next.scenario = scenario(body.scenario);
    change = "Compared family offers";
  } else if (body.action === "estimate") {
    const centerId = text(body.centerId, "a center ID", 36);
    if (!/^[a-f0-9-]{36}$/.test(centerId) || !(await validCenter(centerId)))
      return invalid("Choose a current approved center ID.");
    const period = text(body.period, "a month", 7);
    date(period + "-01");
    const seats = count(body.seats, "the estimated seat count", 0, 100000);
    // Each submission is a full replacement for this center and period.
    const rest = current.estimates.filter(
      (row) => row.period !== period || row.centerId !== centerId,
    );
    if (rest.length >= 2000)
      return invalid("The forecast is full. Contact the platform owner.");
    next.estimates = [...rest, { centerId, period, seats }];
    change = `${period} · ${centerId} · ${seats} seats`;
  } else return invalid("Choose a comparison or estimate.");
  if (body.expectedRevision !== current.revision)
    return conflict("Forecasts changed. Refresh before saving.");
  next.audit = [
    { at: new Date().toISOString(), actor: actor.id, change, reason },
    ...current.audit,
  ].slice(0, 250);
  if (!(await currentAdmin(actor.id)))
    throw new EntitlementFailure(
      "role_forbidden",
      "Administrator access changed.",
      403,
    );
  const written = saved
    ? await store.compareAndSet(key, saved, next)
    : await store.setIfAbsent(key, next);
  if (!written) return conflict("Forecasts changed. Refresh before saving.");
  return planningView(next);
}
