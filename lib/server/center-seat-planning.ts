import "server-only";
import { randomUUID } from "node:crypto";
import { workspaceRevision as hash } from "../domain/workspace-revisions";
import { initialSeats, type SeatLedger } from "../domain/sponsored-seats";
import {
  allocateBatch,
  seatForecast,
  selectBatch,
  type Candidate,
  type PlanningView,
} from "../domain/center-planning";
import { entitlements } from "./entitlements";
import { requireFeature } from "./entitlements/http";
import { billing } from "./billing";
import { giftSimulationEnabled, simulatedGiftCoverage } from "./family-gifts";
import {
  enrollment,
  ledgerKey,
  indexSponsorship,
  sponsoringCenters,
} from "./sponsored-seats";
import { listCenterProposals, getManagedClassroom } from "./center-management";
import { resolvedAccountRole, type Account } from "./auth/accounts";
import { loggedInAccount } from "./auth/sessions";
import { kvGet, kvCompareAndSet } from "./storage";
import { reject } from "./errors";

async function covered(learner: string) {
  const account = await kvGet<Account>("user:" + learner);
  if (
    !account ||
    account.suspended ||
    account.deletedAt ||
    account.emailVerificationRequired ||
    (await resolvedAccountRole(account)) !== "student"
  )
    return null;
  const [access, passes, sponsors, gifts] = await Promise.all([
    entitlements.snapshot({ id: learner, role: "student" }),
    billing.studentPlanAccess(learner),
    sponsoringCenters(learner),
    giftSimulationEnabled() ? simulatedGiftCoverage(learner) : [],
  ]);
  return Boolean(
    (access.activePlan && access.activePlan.tier !== "Free") ||
    access.features["ai.tutoring"].source === "grant" ||
    passes.coverage.length ||
    sponsors.length ||
    gifts.length,
  );
}

async function roster(actor: Account) {
  const { proposals } = await listCenterProposals(actor);
  const rooms = await Promise.all(
    proposals
      .filter(
        (p) =>
          p.status === "approved" &&
          p.connectionApproved &&
          p.management?.status === "active" &&
          (p.management.scopes ?? ["enrollment"]).includes("enrollment"),
      )
      .map(async (p) => {
        const { classroom: r } = await getManagedClassroom(actor, p.id);
        if (!r.scopes.includes("enrollment"))
          reject("Classroom enrollment access changed.", 403);
        return {
          id: r.id,
          revision: p.management!.revision,
          members: r.members.map((m) => ({
            learner: m.id,
            name: m.name,
            classroom: r.id,
            roomName: r.name,
            joined: m.joinedAt,
          })),
        };
      }),
  );
  return rooms;
}
async function current(actor: Account) {
  const session = await loggedInAccount();
  if (!session || session.role !== "center" || session.id !== actor.id)
    reject("Center access changed.", 403);
  await requireFeature(session, "analytics.advanced");
}

export async function seatPlanning(
  actor: Account,
  input: Record<string, unknown>,
  write: boolean,
) {
  if (actor.role !== "center") reject("Learning center access required.", 403);
  await requireFeature(actor, "analytics.advanced");
  const enabled = giftSimulationEnabled();
  if (write && !enabled)
    reject("Batch allocation requires an isolated simulation.", 403);
  if (write && input.action !== "preview" && input.action !== "allocate")
    reject("Choose a batch action.");
  const key = ledgerKey(actor.id);
  const rooms = await roster(actor);
  const rows = rooms.flatMap((r) => r.members);
  const learners = [...new Set(rows.map((row) => row.learner))];
  // Bound concurrent reads. Never return pass, billing or usage details to the center.
  const coverage = new Set<string>(),
    excluded = new Set<string>();
  for (let i = 0; i < learners.length; i += 12)
    await Promise.all(
      learners.slice(i, i + 12).map(async (learner) => {
        const active = await covered(learner);
        if (active === null) excluded.add(learner);
        else if (active) coverage.add(learner);
      }),
    );
  const eligible: Candidate[] = rows
    .filter((row) => !excluded.has(row.learner))
    .map(({ learner, name, classroom, roomName }) => ({
      learner,
      name,
      classroom,
      roomName,
    }));
  const ledger = (await kvGet<SeatLedger>(key)) ?? initialSeats();
  const result = seatForecast(
    rooms.length,
    eligible,
    coverage,
    ledger,
    Date.now(),
  );
  const revision = hash([actor.id, ledger.revision, rooms, result]);
  const view: PlanningView = {
    ...result,
    candidates: enabled ? result.candidates : [],
    enabled,
    revision,
    until: ledger.budget.until,
  };
  async function verifyRoster() {
    if (hash(rooms) !== hash(await roster(actor)))
      reject("Enrollment changed. Refresh the forecast.", 409);
    await current(actor);
  }
  if (!write) {
    await verifyRoster();
    return view;
  }
  if (input.revision !== revision)
    reject("The forecast changed. Review the current learners.", 409);
  const selected = selectBatch(
    input.learners,
    result.candidates,
    result.forecast.available,
  );
  const seats = await Promise.all(
    selected.map(async (learner) => {
      const { classroom } = result.candidates.find(
        (c) => c.learner === learner,
      )!;
      const grant = await enrollment(actor.id, classroom, learner);
      if (!grant) reject("Enrollment access changed.", 403);
      return { learner, classroom, ...grant };
    }),
  );
  const token = hash([revision, seats]);
  if (input.action === "preview") {
    await verifyRoster();
    return { ...view, preview: { learners: selected, token } };
  }
  if (input.confirm !== true) reject("Confirm the reviewed batch first.");
  if (token !== input.token)
    reject("Review this batch again before allocating seats.", 409);
  const batch = seats.map((seat) => ({ ...seat, id: randomUUID() }));
  // Reverse indexes alone grant no rights. Retry after interruption can safely reuse them.
  await Promise.all(selected.map((id) => indexSponsorship(actor.id, id)));
  await Promise.all(
    batch.map(async (seat) => {
      const grant = await enrollment(actor.id, seat.classroom, seat.learner);
      if (
        !grant ||
        grant.management !== seat.management ||
        grant.consent !== seat.consent ||
        grant.joined !== seat.joined
      )
        reject("Enrollment access changed.", 403);
      if ((await covered(seat.learner)) !== false)
        reject("Learner coverage changed. Refresh the forecast.", 409);
    }),
  );
  await current(actor);
  const next = allocateBatch(ledger, actor.id, input.reason, Date.now(), batch);
  if (!(await kvCompareAndSet(key, ledger, next)))
    reject("Seat assignments changed. Refresh the forecast.", 409);
  return { allocated: batch.length };
}
