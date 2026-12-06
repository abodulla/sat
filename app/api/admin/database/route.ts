import { randomUUID } from "node:crypto";
import { loggedInAccount } from "@/lib/cloud";
import { fail, json } from "@/lib/http";
import {
  checkStorage,
  cloudEnabled,
  cloudProvider,
  kvCompareAndSet,
  kvDel,
  kvGet,
  kvSetNX,
} from "@/lib/server/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ProbeValue = { revision: number };

/**
 * Performs a short-lived, isolated storage read/write/CAS probe.
 * The random key is always deleted in finally and also expires automatically.
 */
export async function GET() {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to access administration.", 401);
    if (actor.role !== "admin") return fail("Administrator access required.", 403);

    let reachable = false;
    try {
      reachable = await checkStorage();
    } catch {
      reachable = false;
    }

    const startedAt = Date.now();
    const key = "health:admin-cas:" + randomUUID();
    let created = false;
    let initialWrite = false;
    let readBack = false;
    let compareAndSet = false;
    let staleWriteRejected = false;
    let finalValueVerified = false;
    let cleanupSucceeded = true;

    if (cloudEnabled && reachable) {
      try {
        created = await kvSetNX(key, { revision: 1 } satisfies ProbeValue, 60);
        initialWrite = created;
        if (created) {
          const first = await kvGet<ProbeValue>(key);
          readBack = first?.revision === 1;
          if (readBack) {
            compareAndSet = await kvCompareAndSet(
              key, first, { revision: 2 } satisfies ProbeValue, 60,
            );
            staleWriteRejected = !(await kvCompareAndSet(
              key, first, { revision: 3 } satisfies ProbeValue, 60,
            ));
            const finalValue = await kvGet<ProbeValue>(key);
            finalValueVerified = finalValue?.revision === 2;
          }
        }
      } catch {
        // Report the failed capability without exposing provider errors.
      } finally {
        if (created) {
          try {
            await kvDel(key);
          } catch {
            cleanupSucceeded = false;
          }
        }
      }
    }

    const casHealthy = initialWrite && readBack && compareAndSet &&
      staleWriteRejected && finalValueVerified && cleanupSucceeded;

    return json({
      checkedAt: new Date().toISOString(),
      provider: cloudProvider,
      configured: cloudEnabled,
      reachable,
      probe: {
        status: casHealthy ? "passed" : "not-verified",
        initialWrite,
        readBack,
        compareAndSet,
        staleWriteRejected,
        finalValueVerified,
        cleanupSucceeded,
        durationMs: Date.now() - startedAt,
      },
      limitations: [
        "This is a short-lived synthetic probe, not a load test or a full audit of every application write path.",
        "Provider durability, replication, disaster recovery, and restore procedures require separate verification.",
        "A failed probe may reflect a transient provider issue; retry before diagnosing persistent failure.",
      ],
    });
  } catch {
    return fail("Database reliability status is temporarily unavailable.", 503);
  }
}
