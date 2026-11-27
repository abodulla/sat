import "server-only";

import { kvCompareAndSet, kvGet, kvSetNX } from "@/lib/server/storage";
import { AtomicConflictError, retryAtomicUpdate } from "@/lib/domain/atomic-update";
import { ApplicationError } from "@/lib/server/errors";

const key = (userId: string) => `student-notification-state:${userId}`;
const MAX_READ_IDS = 500;

type NotificationState = {
  readIds: string[];
  updatedAt: string;
};

function cleanIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > MAX_READ_IDS)
    throw new ApplicationError("Invalid notification selection.", 400);
  const ids = value.map((id) => {
    if (typeof id !== "string" || !/^[a-zA-Z0-9:_-]{3,180}$/.test(id))
      throw new ApplicationError("Invalid notification identifier.", 400);
    return id;
  });
  return [...new Set(ids)];
}

export async function getStudentNotificationState(userId: string) {
  const state = await kvGet<NotificationState>(key(userId));
  return { readIds: state?.readIds ?? [], updatedAt: state?.updatedAt ?? null };
}

export async function markStudentNotificationsRead(
  userId: string,
  ids: unknown,
) {
  const requested = cleanIds(ids);
  if (requested.length === 0) return getStudentNotificationState(userId);

  try {
    await retryAtomicUpdate(
      () => kvGet<NotificationState>(key(userId)),
      (current) => {
        const readIds = [...new Set([...(current?.readIds ?? []), ...requested])].slice(-MAX_READ_IDS);
        if (current && readIds.length === current.readIds.length &&
          readIds.every((id, index) => id === current.readIds[index]))
          return { result: current };
        return {
          result: { readIds, updatedAt: new Date().toISOString() },
          next: { readIds, updatedAt: new Date().toISOString() },
        };
      },
      (previous, next) => previous === null
        ? kvSetNX(key(userId), next)
        : kvCompareAndSet(key(userId), previous, next),
    );
  } catch (error) {
    if (error instanceof AtomicConflictError)
      throw new ApplicationError(error.message, 409);
    throw error;
  }
  return getStudentNotificationState(userId);
}
