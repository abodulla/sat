import "server-only";
import { randomUUID } from "node:crypto";
import type { Account } from "./auth/accounts";
import { loggedInAccount } from "./auth/sessions";
import { reviewOwnership, type Ownership } from "../domain/branch-review";
import { centerRestricted } from "../domain/center-review";
import { delegationConsent } from "./consent-links";
import { reject } from "./errors";
import { kvCompareAndSet, kvGet, kvSetNX, rateLimited } from "./storage";

type Verification = { staffId: string; epoch: string; decision: Ownership };

// Independent evidence only. No access path reads these decisions as a grant.
export async function verifyStaff(
  actor: Account,
  center: Account,
  input?: Record<string, unknown>,
) {
  const admin = actor.role === "admin";
  if ((!admin && actor.id !== center.id) || centerRestricted(center))
    reject("Center approval required.", 403);
  const key = "center-staff-review:v1:" + center.id;
  const previous = await kvGet<Verification[]>(key);
  let records = previous ?? [];
  if (input) {
    const { staffId } = input;
    if (typeof staffId !== "string" || staffId === actor.id)
      reject("Choose a connected instructor.", 403);
    const epoch = await delegationConsent(center.id, staffId);
    if (!epoch) reject("Current staff approval required.", 403);
    if (
      await rateLimited(
        "staff-verification:" + actor.id,
        admin ? 160 : 30,
        3600,
      )
    )
      reject("Try again later.", 429);
    const existing = records.find(
      (row) => row.staffId === staffId && row.epoch === epoch,
    );
    const decision = reviewOwnership(
      existing?.decision,
      center.id,
      actor.id,
      admin,
      input,
      randomUUID(),
    );
    records = [
      ...records.filter((row) => row !== existing),
      { staffId, epoch, decision },
    ];
    const live = await loggedInAccount();
    if (
      live?.id !== actor.id ||
      live.role !== actor.role ||
      (await delegationConsent(center.id, staffId)) !== epoch
    )
      reject("Staff access changed.", 403);
    if (
      !(previous
        ? await kvCompareAndSet(key, previous, records)
        : await kvSetNX(key, records))
    )
      reject("Staff review changed. Refresh and try again.", 409);
  }
  const current = await Promise.all(
    records.map(async (row) => {
      const staff = await kvGet<Account>("user:" + row.staffId);
      if (
        !staff ||
        staff.suspended ||
        staff.emailVerificationRequired ||
        (await delegationConsent(center.id, row.staffId)) !== row.epoch
      )
        return null;
      const { status, revision, history } = row.decision;
      return {
        staffId: row.staffId,
        name: staff.name,
        status,
        revision,
        history: history.map((h) => ({
          text: h.text,
          action: h.action,
          at: h.at,
        })),
      };
    }),
  );
  return { staff: current.filter(Boolean) };
}
