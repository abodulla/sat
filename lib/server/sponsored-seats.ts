import "server-only";
import { giftSimulationEnabled } from "./family-gifts";
import { randomUUID } from "node:crypto";
import { kvGet, kvCompareAndSet, kvSetNX } from "./storage";
import { resolvedAccountRole, type Account } from "./auth/accounts";
import { delegationConsent } from "./consent-links";
import { managementScopes, hasCenterEnrollmentConsent } from "../domain/center-management";
import { retryAtomicUpdate } from "../domain/atomic-update";
import { ApplicationError } from "./errors";
import {
  changeSeats,
  activeSeats,
  initialSeats,
  type SeatLedger,
  type SponsoredSeat,
  type SeatView,
} from "../domain/sponsored-seats";
import type { Classroom } from "../academy";
import { isPrimaryAdminId } from "../domain/admin-access";

export const ledgerKey = (center: string) => "center-seats:v1:" + center;
const hintKey = (id: string) => "sponsor-centers:v1:" + id;
const valid = (id: unknown): id is string =>
  typeof id === "string" && /^[a-f0-9-]{36}$/i.test(id);
const denied = () =>
  new ApplicationError("Seat management is unavailable for this account.", 403);

export async function enrollment(center: string, roomId: string, learner: string) {
  const room = await kvGet<Classroom>("academy-room:" + roomId);
  const member = room?.members.find((m) => m.id === learner);
  const manager = room?.centerManagement;
  if (
    !room ||
    !member ||
    !manager ||
    manager.centerId !== center ||
    !managementScopes(room).includes("enrollment") ||
    !hasCenterEnrollmentConsent(room, member)
  )
    return null;
  const consent = await delegationConsent(center, room.teacherId);
  if (!consent || !managementScopes(room).includes("enrollment")) return null;
  return { management: manager.revision, consent, joined: member.joinedAt };
}
async function current(center: string, seat: SponsoredSeat) {
  if (seat.simulatedUntil !== undefined && !giftSimulationEnabled()) return false;
  const grant = await enrollment(center, seat.classroom, seat.learner);
  return (
    grant?.management === seat.management &&
    grant?.consent === seat.consent &&
    grant?.joined === seat.joined
  );
}
// A reverse index is only a lookup hint. Losing a class, role, consent or
// management revision invalidates access even if an old hint remains.
export async function sponsoringCenters(learner: string) {
  const ids = (await kvGet<string[]>(hintKey(learner))) ?? [];
  const plans = await Promise.all(
    ids.map(async (center) => {
      const ledger = await kvGet<SeatLedger>(ledgerKey(center));
      if (!ledger || ledger.budget.until <= Date.now()) return null;
      const seat = ledger.seats.find((item) => item.learner === learner);
      if (!seat || !(await current(center, seat))) return null;
      const sponsor = await kvGet<Account>("user:" + center);
      if (!sponsor || (await resolvedAccountRole(sponsor)) !== "center")
        return null;
      const end = Math.min(ledger.budget.until, seat.simulatedUntil ?? Infinity);
      if (end <= Date.now()) return null;
      return {
        endsAt: new Date(end).toISOString(),
        name: "Sponsored · " + sponsor.name,
        entitlements: ledger.budget.limits,
      };
    }),
  );
  return plans.flatMap((p) => (p ? [p] : []));
}
export async function indexSponsorship(center: string, learner: string) {
  const index = hintKey(learner);
  await retryAtomicUpdate<string[], void>(
    () => kvGet<string[]>(index),
    (old) => {
      if (old?.includes(center)) return { result: undefined };
      if ((old?.length ?? 0) >= 40)
        throw new ApplicationError(
          "The sponsorship index has reached its limit.",
          409,
        );
      return { result: undefined, next: [...(old ?? []), center] };
    },
    (old, next) =>
      old ? kvCompareAndSet(index, old, next) : kvSetNX(index, next),
  );
}
export async function seatOperations(
  actor: Account,
  requested: string | null,
  input?: Record<string, unknown>,
): Promise<SeatView> {
  const primary =
    actor.role === "admin" &&
    isPrimaryAdminId(
      actor.id,
      process.env.SAT_ADMIN_ACCOUNT_IDS,
      process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID,
    );
  const center =
    actor.role === "center" && !requested
      ? actor.id
      : primary
        ? requested
        : null;
  if (!valid(center)) throw denied();
  const account = await kvGet<Account>("user:" + center);
  if (!account || (await resolvedAccountRole(account)) !== "center")
    throw denied();
  const key = ledgerKey(center);
  if (input) {
    const revision = randomUUID();
    if (
      primary
        ? input.action !== "provision"
        : input.action !== "grant" && input.action !== "release"
    )
      throw denied();
    const { learner, classroom } = input;
    if (input.action === "grant") {
      if (
        !valid(learner) ||
        !valid(classroom) ||
        !(await enrollment(center, classroom, learner))
      )
        throw denied();
      await indexSponsorship(center, learner);
    }
    await retryAtomicUpdate<SeatLedger, void>(
      () => kvGet<SeatLedger>(key),
      async (old) => {
        let seat: SponsoredSeat | undefined;
        if (input.action === "grant") {
          if (!valid(learner) || !valid(classroom)) throw denied();
          const context = await enrollment(center, classroom, learner);
          if (!context) throw denied();
          seat = { id: revision, learner, classroom, ...context };
        }
        return {
          result: undefined,
          next: changeSeats(
            old ?? initialSeats(),
            actor.id,
            revision,
            Date.now(),
            input,
            seat,
          ),
        };
      },
      (old, next) =>
        old ? kvCompareAndSet(key, old, next) : kvSetNX(key, next),
    );
  }
  const ledger = (await kvGet<SeatLedger>(key)) ?? initialSeats();
  const viewer=actor.id;
  const active = activeSeats(ledger, Date.now());
  const seats = primary
    ? []
    : await Promise.all(
        active.map(async (s) =>
          (await current(center, s))
            ? { id: s.id, learner: s.learner, classroom: s.classroom }
            : { id: s.id },
        ),
      );
  return {
    primary,
    // Keep seat, classroom and learner references out of this audit view.
    history: ledger.history.map(({actor,action,at,reason})=>({
      actor:actor===viewer?"You":actor===center?"Center owner":"Primary administrator",action,at,reason
    })),
    revision: ledger.revision,
    budget: ledger.budget,
    used: active.length,
    seats,
  };
}
