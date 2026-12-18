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
