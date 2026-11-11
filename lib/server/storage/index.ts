import "server-only";
import { RedisStore } from "./redis";
import { BlobStore } from "./blob";
import { UnconfiguredStore } from "./unconfigured";
import type { KeyValueStore } from "./types";
const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
const useRedis = Boolean(redisUrl && redisToken);
const useBlob = Boolean(
  process.env.BLOB_READ_WRITE_TOKEN ||
  (process.env.BLOB_STORE_ID && process.env.VERCEL_OIDC_TOKEN),
);
export const cloudEnabled = useRedis || useBlob;
export const cloudProvider = useRedis
  ? "redis"
  : useBlob
    ? "private-blob"
    : "not-configured";
// Composition root: all application services share a single selected storage strategy.
export const storage: KeyValueStore = useRedis
  ? new RedisStore(redisUrl!, redisToken!)
  : useBlob
    ? new BlobStore()
    : new UnconfiguredStore();
export const kvGet = <T>(key: string) => storage.get<T>(key);
export const kvSet = (key: string, value: unknown, ttlSeconds?: number) =>
  storage.set(key, value, ttlSeconds);
export const kvSetNX = (key: string, value: unknown, ttlSeconds?: number) =>
  storage.setIfAbsent(key, value, ttlSeconds);
export const kvCompareAndSet = (
  key: string,
  expected: unknown,
  value: unknown,
  ttlSeconds?: number,
) => storage.compareAndSet(key, expected, value, ttlSeconds);
export const kvDel = (key: string) => storage.delete(key);
export const rateLimited = (key: string, max: number, windowSeconds: number) =>
  storage.isRateLimited(key, max, windowSeconds);
export async function checkStorage() {
  if (!cloudEnabled) return false;
  await storage.get("health:auth");
  return true;
}
