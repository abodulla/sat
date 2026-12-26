import "server-only";
import { randomUUID } from "node:crypto";
import type {
  Branch,
  SiteCalendar,
  PlanningEditor,
} from "../domain/room-reservations";
import type { Account } from "./auth/accounts";
import { loggedInAccount } from "./auth/sessions";
import { delegationConsent, listConsent } from "./consent-links";
import { reject } from "./errors";
import { kvCompareAndSet, kvGet } from "./storage";

const key = (id: string) => "center-rooms:v1:" + id;
const denied = () => reject("Branch planning access is unavailable.", 403);
async function current(actor: Account) {
  const active = await loggedInAccount();
  if (active?.id !== actor.id || active.role !== actor.role) denied();
}

// The connection generation and the explicit grant must both still match.
// Scheduling and reporting duties confer no branch-wide rights.
async function valid(center: string, grant: PlanningEditor) {
  return (
    (await delegationConsent(center, grant.staffId)) === grant.connection &&
    grant.expiresAt > Date.now()
  );
}

async function save(actor: Account, input: Record<string, unknown>) {
  const owner = actor.role === "center";
  const {
    branchId,
    revision,
    horizon,
    staffId,
    expiresAt,
    action = "save",
  } = input;
  const center = owner ? actor.id : input.centerId;
  if (
    typeof center !== "string" ||
    !/^[\da-f-]{36}$/i.test(center) ||
    (owner && input.centerId !== undefined && input.centerId !== actor.id)
  )
    return denied();
  if (
    !owner &&
    (center === actor.id ||
      !["save", "accept", "decline"].includes(String(action)) ||
      staffId !== undefined ||
      expiresAt !== undefined)
  )
    return denied();
  const saved = await kvGet<SiteCalendar>(key(center));
  const next = structuredClone(saved);
  const branch = next?.branches?.find((b) => b.id === branchId);
  if (!saved || !next || !branch) return denied();
  const editors = branch.editors ?? [];
  const mine = editors.find((e) => e.staffId === actor.id);
  if (
    !owner &&
    (!mine ||
      !(await valid(center, mine)) ||
      (action === "save" && !mine.accepted))
  )
    return denied();
  if (revision !== (branch.preferencesRevision ?? "initial"))
    reject("Refresh this branch before saving.", 409);
  let affected: PlanningEditor | undefined;
  if (action === "save") {
    if (horizon !== 7 && horizon !== 14 && horizon !== 30)
      reject("Choose a valid planning period.");
    branch.horizon = horizon;
  } else if (action === "grant" || action === "revoke") {
    if (
      !owner ||
      typeof staffId !== "string" ||
      staffId === actor.id ||
      !/^[\da-f-]{36}$/i.test(staffId)
    )
      return denied();
    branch.editors = editors.filter((e) => e.staffId !== staffId);
    if (action === "grant") {
      const connection = await delegationConsent(center, staffId);
      if (!connection) return denied();
      if (
        typeof expiresAt !== "number" ||
        !Number.isSafeInteger(expiresAt) ||
        expiresAt <= Date.now() ||
        expiresAt > 8640000000000000
      )
        reject("Choose a future expiry.");
      affected = { staffId, connection, expiresAt, accepted: false };
      branch.editors.push(affected);
    } else if (branch.editors.length === editors.length) return denied();
  } else if (!owner && mine && (action === "accept" || action === "decline")) {
    if (action === "accept") mine.accepted = true;
    else branch.editors = editors.filter((e) => e !== mine);
  } else return denied();
  branch.preferencesRevision = randomUUID();
  branch.planningHistory = [
    {
      actor: actor.id,
      action,
      target: typeof staffId === "string" ? staffId : undefined,
      at: Date.now(),
    },
    ...(branch.planningHistory ?? []),
  ].slice(0, 100);
  await current(actor);
  if (!owner && (!mine || !(await valid(center, mine)))) return denied();
  if (affected && !(await valid(center, affected))) return denied();
  // Grant changes and planning edits use the same CAS, including revocations.
  if (!(await kvCompareAndSet(key(center), saved, next)))
    reject("The branch changed. Refresh and try again.", 409);
}

const summary = (b: Branch) => ({
  id: b.id,
  name: b.name,
  revision: b.preferencesRevision ?? "initial",
});
export async function preferences(
  actor: Account,
  input?: Record<string, unknown>,
) {
  if (actor.role !== "center" && actor.role !== "instructor") return denied();
  if (input) await save(actor, input);
  if (actor.role === "center") {
    const state = await kvGet<SiteCalendar>(key(actor.id));
    await current(actor);
    return {
      branches: (state?.branches ?? []).map((b) => ({
        ...summary(b),
        horizon: b.horizon ?? 7,
        editors: b.editors?.map(({ staffId, accepted, expiresAt }) => ({
          staffId,
          accepted,
          expiresAt,
        })),
      })),
    };
  }
  const { links } = await listConsent("center", actor);
  const groups = await Promise.all(
    links
      .filter((l) => l.status === "approved")
      .map(async (link) => {
        const state = await kvGet<SiteCalendar>(key(link.id));
        const consent = await delegationConsent(link.id, actor.id);
        return (state?.branches ?? []).flatMap((branch) => {
          const grant = branch.editors?.find(
            (e) => e.staffId === actor.id && e.connection === consent,
          );
          if (!grant) return [];
          return [
            {
              ...summary(branch),
              centerId: link.id,
              centerName: "name" in link ? link.name : link.email,
              accepted: grant.accepted,
              expiresAt: grant.expiresAt,
              ...(grant.accepted ? { horizon: branch.horizon ?? 7 } : {}),
            },
          ];
        });
      }),
  );
  await current(actor);
  return { branches: groups.flat().filter((g) => g.expiresAt > Date.now()) };
}
