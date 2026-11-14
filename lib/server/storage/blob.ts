import {
  get,
  put,
  del,
  BlobNotFoundError,
  BlobPreconditionFailedError,
} from "@vercel/blob";
import type { KeyValueStore } from "./types.ts";
import { retryAtomicUpdate } from "../../domain/atomic-update.ts";
export type BlobOperations = {
  get: typeof get;
  put: typeof put;
  del: typeof del;
};
const defaultOperations: BlobOperations = { get, put, del };
type Stored<T> = { value: T; expiresAt?: number };
// Blob SDK handles URL escaping itself. Avoid percent escapes in input paths.
const pathFor = (key: string) =>
  `sat-studio-accounts-v3/${key.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
async function blobRead<T>(
  key: string,
  operations = defaultOperations,
): Promise<T | null> {
  let result;
  try {
    result = await operations.get(pathFor(key), {
      access: "private",
      useCache: false,
    });
  } catch (e) {
    if (
      e instanceof BlobNotFoundError ||
      (e as Error)?.name === "BlobNotFoundError"
    )
      return null;
    throw e;
  }
  if (!result) return null;
  const stored = JSON.parse(
    await new Response(result.stream).text(),
  ) as Stored<T>;
  if (stored.expiresAt && Date.now() > stored.expiresAt) return null;
  return stored.value;
}
async function blobWrite(
  key: string,
  value: unknown,
  ttlSeconds?: number,
  onlyIfAbsent = false,
  operations = defaultOperations,
): Promise<boolean> {
  const wrapped: Stored<unknown> = {
    value,
    ...(ttlSeconds ? { expiresAt: Date.now() + ttlSeconds * 1000 } : {}),
  };
  try {
    await operations.put(pathFor(key), JSON.stringify(wrapped), {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: !onlyIfAbsent,
    });
    return true;
  } catch (e) {
    // Registration uses a no-overwrite operation so two accounts can't claim an email.
    if (
      onlyIfAbsent &&
      /alreadyexists|already.exists|conflict/i.test(
        (e as Error)?.name + " " + (e as Error)?.message,
      )
    )
      return false;
    throw e;
  }
}

/** Private Blob adapter; writes preserve the existing document and expiry format. */
export class BlobStore implements KeyValueStore {
  private readonly operations: BlobOperations;
  constructor(operations: BlobOperations = defaultOperations) {
    this.operations = operations;
  }
  get<T>(key: string) {
    return blobRead<T>(key, this.operations);
  }
  async set(key: string, value: unknown, ttlSeconds?: number) {
    await blobWrite(key, value, ttlSeconds, false, this.operations);
  }
  setIfAbsent(key: string, value: unknown, ttlSeconds?: number) {
    return blobWrite(key, value, ttlSeconds, true, this.operations);
  }
  async delete(key: string) {
    await this.operations.del(pathFor(key));
  }
  async compareAndSet(
    key: string,
    expected: unknown,
    value: unknown,
    ttlSeconds?: number,
  ) {
    const snapshot = JSON.stringify(expected);
    const replacement = JSON.stringify(value);
    if (snapshot === undefined || replacement === undefined)
      throw new TypeError("Storage values must be JSON serializable.");
    if (
      ttlSeconds !== undefined &&
      (!Number.isInteger(ttlSeconds) || ttlSeconds < 1)
    )
      throw new TypeError("Storage expiry must be a positive integer.");
    let result;
    try {
      result = await this.operations.get(pathFor(key), {
        access: "private",
        useCache: false,
      });
    } catch (error) {
      if (
        error instanceof BlobNotFoundError ||
        (error as Error)?.name === "BlobNotFoundError"
      )
        return false;
      throw error;
    }
    if (!result || result.statusCode !== 200) return false;
    const stored = JSON.parse(
      await new Response(result.stream).text(),
    ) as Stored<unknown>;
    if (
      (stored.expiresAt && Date.now() > stored.expiresAt) ||
      JSON.stringify(stored.value) !== snapshot
    )
      return false;
    const etag = result.blob.etag;
    if (!etag)
      throw new Error("Cloud storage cannot safely compare this version.");
    const wrapped: Stored<unknown> = {
      value,
      ...(ttlSeconds ? { expiresAt: Date.now() + ttlSeconds * 1000 } : {}),
    };
    try {
      await this.operations.put(pathFor(key), JSON.stringify(wrapped), {
        access: "private",
        contentType: "application/json",
        addRandomSuffix: false,
        allowOverwrite: true,
        ifMatch: etag,
      });
      return true;
    } catch (error) {
      if (
        error instanceof BlobPreconditionFailedError ||
        (error as Error)?.name === "BlobPreconditionFailedError"
      )
        return false;
      throw error;
    }
  }
  async isRateLimited(key: string, max: number, windowSeconds: number) {
    if (!Number.isSafeInteger(max) || max < 1 ||
        !Number.isSafeInteger(windowSeconds) || windowSeconds < 1 ||
        windowSeconds > 365 * 86400)
      throw new TypeError("Invalid rate limit configuration.");

    // Separate time buckets avoid attempting a no-overwrite write against
    // an expired-but-still-existing private Blob object. This also bounds
    // counters by window and never resets the current bucket on each request.
    const now = Date.now();
    const windowMs = windowSeconds * 1000;
    const slot = Math.floor(now / windowMs);
    const storageKey = "throttle:" + key + ":" + slot;
    const ttl = Math.ceil(((slot + 1) * windowMs - now) / 1000) + 60;
    // Blob CAS uses the provider's ETag. Every concurrent request counts
    // exactly once; exhausting retries fails closed instead of allowing
    // unlimited authentication, registration or agent requests.
    const count = await retryAtomicUpdate<{count:number},number>(
      () => this.get<{count:number}>(storageKey),
      previous => {
        const prior = previous?.count ?? 0;
        if (!Number.isSafeInteger(prior) || prior < 0 ||
            prior >= Number.MAX_SAFE_INTEGER)
          throw new Error("Rate limit counter is invalid.");
        const next = { count: prior + 1 };
        return { result: next.count, next };
      },
      (previous,next) => previous === null
        ? this.setIfAbsent(storageKey,next,ttl)
        : this.compareAndSet(storageKey,previous,next,ttl),
      20,
    );
    return count > max;
  }
}
