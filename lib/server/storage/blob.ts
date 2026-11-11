import {
  get,
  put,
  del,
  BlobNotFoundError,
  BlobPreconditionFailedError,
} from "@vercel/blob";
import type { KeyValueStore } from "./types.ts";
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
    const storageKey = "throttle:" + key;
    const prior = await this.get<{ count: number; until: number }>(storageKey);
    const now = Date.now();
    const next =
      prior && prior.until > now
        ? { count: prior.count + 1, until: prior.until }
        : { count: 1, until: now + windowSeconds * 1000 };
    await this.set(storageKey, next, windowSeconds);
    return next.count > max;
  }
}
