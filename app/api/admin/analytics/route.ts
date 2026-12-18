import { providerReport } from "@/lib/server/provider-cost";
import { loggedInAccount } from "@/lib/cloud";
import { fail, json } from "@/lib/http";
import { listAdminAccountsByRole } from "@/lib/server/account-directory";
import { listAdminClassrooms } from "@/lib/classrooms";
import type { AccountRole } from "@/lib/roles";
import { readPlatformActivity } from "@/lib/server/platform-activity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROLES: AccountRole[] = ["student", "instructor", "parent", "center", "admin"];

/** Aggregate platform counts only; no account, classroom, or learner records leave the server. */
export async function GET() {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to access administration.", 401);
    if (actor.role !== "admin") return fail("Administrator access required.", 403);

    const [roleDirectories, classrooms, dailyActivity, providerUsage] = await Promise.all([
      Promise.all(ROLES.map(async (role) => {
        const result = await listAdminAccountsByRole(role, 0, 1);
        return [role, result.totalIndexed] as const;
      })),
      listAdminClassrooms(0, 1),
      readPlatformActivity(30),
      providerReport().catch(() => null),
    ]);
    const accountsByRole = Object.fromEntries(roleDirectories) as Record<AccountRole, number>;
    const indexedAccounts = Object.values(accountsByRole).reduce((sum, count) => sum + count, 0);
    const activityTotals = dailyActivity.reduce((totals, day) => ({
      signIns: totals.signIns + day.events["sign-in"],
      workspaceSaves: totals.workspaceSaves + day.events["workspace-save"],
      practiceGrades: totals.practiceGrades + day.events["practice-grade"],
    }), { signIns: 0, workspaceSaves: 0, practiceGrades: 0 });

    return json({
      providerUsage,
      generatedAt: new Date().toISOString(),
      coverage: "Counts include indexed accounts and classrooms only. Older records may be missing until their owner signs in or opens the classroom workspace.",
      accounts: {
        indexedTotal: indexedAccounts,
        byRole: accountsByRole,
      },
      classrooms: {
        indexedTotal: classrooms.totalIndexed,
      },
      activity: {
        status: "event-counts",
        windowDays: 30,
        daily: dailyActivity,
        totals: activityTotals,
        note: "Counts successful sign-ins, cloud workspace saves, and authenticated practice grading events. These are event totals, not unique active users, sessions, or study-time measurements.",
      },
      privacy: "Only aggregate counts are returned. Names, emails, identifiers, class rosters, grades, answers, and private messages are excluded.",
    });
  } catch {
    return fail("Platform analytics are temporarily unavailable.", 503);
  }
}
