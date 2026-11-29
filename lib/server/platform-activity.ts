import "server-only";
import { retryAtomicUpdate } from "../domain/atomic-update";
import { kvCompareAndSet, kvGet, kvSetNX } from "./storage";

export const PLATFORM_ACTIVITY_EVENTS = [
  "sign-in",
  "workspace-save",
  "practice-grade",
] as const;
export type PlatformActivityEvent = (typeof PLATFORM_ACTIVITY_EVENTS)[number];

type DailyCounter = { count: number };
const RETENTION_SECONDS = 400 * 24 * 60 * 60;
const dayKey = (date: Date) => date.toISOString().slice(0, 10);
const counterKey = (day: string, event: PlatformActivityEvent) =>
  `platform-activity:v1:${day}:${event}`;

/** Stores only daily event totals. No account IDs, IPs, answers, or content are recorded. */
export async function recordPlatformActivity(
  event: PlatformActivityEvent,
  at = new Date(),
): Promise<void> {
  if (!PLATFORM_ACTIVITY_EVENTS.includes(event)) throw new TypeError("Unknown platform activity event.");
  const key = counterKey(dayKey(at), event);
  await retryAtomicUpdate<DailyCounter, void>(
    () => kvGet<DailyCounter>(key),
    (previous) => {
      const count = previous?.count ?? 0;
      if (!Number.isSafeInteger(count) || count < 0 || count >= Number.MAX_SAFE_INTEGER)
        throw new Error("Platform activity counter is invalid.");
      return { result: undefined, next: { count: count + 1 } };
    },
    (previous, next) => previous === null
      ? kvSetNX(key, next, RETENTION_SECONDS)
      : kvCompareAndSet(key, previous, next, RETENTION_SECONDS),
  );
}

export async function readPlatformActivity(days = 30, now = new Date()) {
  if (!Number.isInteger(days) || days < 1 || days > 90)
    throw new RangeError("Activity range must be between 1 and 90 days.");
  const result = Array.from({ length: days }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - index - 1)));
    return { date: dayKey(date), events: { "sign-in": 0, "workspace-save": 0, "practice-grade": 0 } };
  });
  await Promise.all(result.map(async (day) => {
    const values = await Promise.all(PLATFORM_ACTIVITY_EVENTS.map((event) => kvGet<DailyCounter>(counterKey(day.date, event))));
    PLATFORM_ACTIVITY_EVENTS.forEach((event, index) => {
      const count = values[index]?.count ?? 0;
      if (Number.isSafeInteger(count) && count >= 0) day.events[event] = count;
    });
  }));
  return result;
}
