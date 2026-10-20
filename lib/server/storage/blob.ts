import { get, put, del } from "@vercel/blob";
import type { KeyValueStore } from "./types.ts";
type Stored<T> = { value: T; expiresAt?: number };
// Blob SDK handles URL escaping itself. Avoid percent escapes in input paths.
const pathFor = (key: string) =>
  `sat-studio-accounts-v3/${key.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
async function blobRead<T>(key: string): Promise<T | null> {
  let result;
  try {
    result = await get(pathFor(key), { access: "private", useCache: false });
  } catch (e) {
    if ((e as Error)?.name === "BlobNotFoundError") return null;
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
): Promise<boolean> {
  const wrapped: Stored<unknown> = {
    value,
    ...(ttlSeconds ? { expiresAt: Date.now() + ttlSeconds * 1000 } : {}),
  };
  try {
    await put(pathFor(key), JSON.stringify(wrapped), {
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
  get<T>(key: string) {
    return blobRead<T>(key);
  }
  async set(key: string, value: unknown, ttlSeconds?: number) {
    await blobWrite(key, value, ttlSeconds);
  }
  setIfAbsent(key: string, value: unknown) {
    return blobWrite(key, value, undefined, true);
  }
  async delete(key: string) {
    await del(pathFor(key));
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
