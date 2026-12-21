import { loggedInAccount } from "@/lib/cloud";
import { fail, json } from "@/lib/http";
import { cloudEnabled, cloudProvider, checkStorage } from "@/lib/server/storage";
import { WORKSPACE_BACKUP_DAYS, WORKSPACE_BACKUP_TTL_SECONDS } from "@/lib/domain/workspace-backups";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Reports only the configured recovery capability. It does not enumerate
 * personal snapshots or claim that an infrastructure-level restore was tested.
 */
export async function GET() {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to access administration.", 401);
    if (actor.role !== "admin") return fail("Administrator access required.", 403);

    let storageReachable = false;
    if (cloudEnabled) {
      try {
        storageReachable = await checkStorage();
      } catch {
        storageReachable = false;
      }
    }

    return json({
      checkedAt: new Date().toISOString(),
      storage: {
        configured: cloudEnabled,
        provider: cloudProvider,
        reachable: storageReachable,
      },
      workspaceRecovery: {
        enabled: cloudEnabled,
        retentionDays: WORKSPACE_BACKUP_DAYS,
        storageTtlDays: WORKSPACE_BACKUP_TTL_SECONDS / 86400,
        nativeExpiry: cloudProvider === "redis",
        cadence: "First successful workspace save per UTC day",
        integrity: "Snapshot shape and SHA-256 revision are checked before listing, export, or restore.",
        isolation: "Snapshots are namespaced to the signed-in account; administrators cannot browse personal snapshots.",
      },
      infrastructureRecovery: {
        status: "not-verified",
        note: "Provider-level database snapshots, off-site retention, and a full platform restore drill are not verified by this application endpoint.",
      },
      limitations: [
        "Storage reachability is a point-in-time connectivity check, not proof that a backup write or restore succeeds.",
        "This report does not count individual user snapshots or expose their contents.",
        "A successful application-level workspace restore does not replace an infrastructure-level disaster recovery test.",
      ],
    });
  } catch {
    return fail("Backup and recovery status is temporarily unavailable.", 503);
  }
}
