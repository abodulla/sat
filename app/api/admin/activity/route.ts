import {
  permissionHistory,
  decisionAccounts,
} from "@/lib/server/permission-history";
import { accountEvent } from "@/lib/domain/admin-activity";
import { deniedPromotions } from "@/lib/server/admin-lifecycle";
import { loggedInAccount, kvGet } from "@/lib/cloud";
import { listAdminAccounts } from "@/lib/server/account-directory";
import { summarizeAdminActivity } from "@/lib/domain/admin-activity";
import { isPrimaryAdminId } from "@/lib/domain/admin-access";
import type { Account } from "@/lib/server/auth/accounts";
import { fail, json } from "@/lib/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Bounded, non-exhaustive operational history of indexed accounts only.
 * Not a complete security-event log. Never include credentials or grades.
 */
export async function GET() {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin")
      return fail("Administrator access required.", 403);
    const primary = isPrimaryAdminId(
      actor.id,
      process.env.SAT_ADMIN_ACCOUNT_IDS,
      process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID,
    );
    const directory = await listAdminAccounts(0, 25);
    const ids = new Set([
      ...(await decisionAccounts()),
      ...directory.users.map((user) => user.id),
    ]);
    const records = await Promise.all(
      [...ids].map((id) => kvGet<Account>("user:" + id)),
    );
    const denials = (await deniedPromotions()).map((entry) => ({
      id: entry.actorId,
      name:
        records.find((r) => r?.id === entry.actorId)?.name ??
        "Account " + entry.actorId.slice(0, 8),
      adminAudit: [entry],
    }));
    const activity = summarizeAdminActivity(
      [...records.flatMap((account) => (account ? [account] : [])), ...denials],
      primary,
    );
    const history = await permissionHistory();
    for (const record of [...records, ...denials]) {
      if (!record) continue;
      if ("staffDecisions" in record)
        for (const decision of record.staffDecisions ?? [])
          if (primary || !decision.primaryOnly) history.push(decision.event);
      // Newest first. A superseding decision before a deadline cancels
      // that expiry, while a later reapproval preserves the old expiry.
      let end = Date.now();
      for (const change of record.adminAudit ?? []) {
        if (
          change.changedFields.includes("role") ||
          change.changedFields.includes("delete")
        ) {
          if (
            change.expiresAt &&
            change.expiresAt <= end &&
            (primary || change.afterRole !== "admin")
          )
            history.push({
              id: "expiry-" + change.id,
              at: change.expiresAt,
              actor: "System",
              record: "Account " + record.id.slice(0, 12),
              action: "Temporary " + change.afterRole + " role",
              reason: "Permission deadline reached",
              outcome: "Expired",
            });
          end = Date.parse(change.at);
        }
        if (
          !primary &&
          (change.beforeRole === "admin" || change.afterRole === "admin")
        )
          continue;
        history.push(accountEvent(record.id, change));
      }
    }
    history.sort((a, b) => b.at - a.at);
    return json({
      history,
      partial: true,
      ...activity,
      accountsInspected: records.length,
      hasMore: directory.hasMore,
      note: "Includes recent decisions and the newest indexed accounts. Earlier changes may be missing.",
    });
  } catch {
    return fail("Administrative activity is temporarily unavailable.", 503);
  }
}
