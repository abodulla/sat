import "server-only";

type ServiceWarning =
  | "provider-count-unavailable"
  | "account-storage-unavailable"
  | "database-probe-failed"
  | "study-agent-request-failed"
  | "tutor-provider-unavailable"
  | "workspace-backup-write-failed";

const lastWarning = new Map<ServiceWarning, number>();

/** Emit fixed event names without request data or provider errors. */
export function logServiceWarning(event: ServiceWarning) {
  const now = Date.now();
  const previous = lastWarning.get(event);
  if (previous !== undefined && now - previous < 60_000) return;
  lastWarning.set(event, now);
  console.warn(JSON.stringify({ service: "sat-studio", event }));
}

import { kvGet, kvCompareAndSet, kvSetNX } from "./storage";
import { retryAtomicUpdate } from "../domain/atomic-update";
import type { Observation } from "../domain/service-operations";

const key = (service: string) => "service-observation:v1:" + service;
export function lastObservation(service: "email" | "ai") {
  return kvGet<Observation>(key(service));
}

/** Keep only timestamps and the latest observed outcome. Instrumentation must
 * never turn a successful delivery into a failed operation or retry it. */
export async function recordHealth(service: "email" | "ai", passed: boolean) {
  const at = new Date().toISOString();
  try {
    await retryAtomicUpdate<Observation, void>(
      () => lastObservation(service),
      (previous) => {
        if (
          previous &&
          previous.at > at &&
          (!passed || (previous.lastSuccess && previous.lastSuccess >= at))
        )
          return { result: undefined };
        const next =
          previous && previous.at > at
            ? { ...previous, lastSuccess: at }
            : { at, passed, lastSuccess: passed ? at : previous?.lastSuccess };
        return { result: undefined, next };
      },
      (old, next) =>
        old
          ? kvCompareAndSet(key(service), old, next)
          : kvSetNX(key(service), next),
      3,
    );
  } catch {
    // The service store can itself be unavailable during an incident.
  }
}
