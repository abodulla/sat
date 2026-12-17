import { eventData } from "../../domain/event-data.ts";
import type { KeyValueStore } from "./types.ts";
const PREFIX = "sat-studio:next:v2:";
export const REDIS_COMPARE_AND_SET_SCRIPT =
  "if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end if ARGV[3] ~= '' then redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3]) else redis.call('SET', KEYS[1], ARGV[2]) end return 1";
// Publish inside the successful CAS. Other workers can only read the new
// grant when they receive the signal, even if the caller loses the response.
export const REDIS_NOTIFY_SCRIPT =
  "if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end redis.call('SET', KEYS[1], ARGV[2]) redis.call('PUBLISH', ARGV[3], 'changed') return 1";
export const REDIS_RATE_LIMIT_SCRIPT =
  "local count = redis.call('INCR', KEYS[1]); if count == 1 or redis.call('TTL', KEYS[1]) < 0 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end; return count";
/** Redis REST adapter. The fetch dependency can be replaced in isolated tests. */
export class RedisStore implements KeyValueStore {
  private readonly url: string;
  private readonly token: string;
  private readonly fetcher: typeof fetch;
  constructor(url: string, token: string, fetcher: typeof fetch = fetch) {
    this.url = url.replace(/\/$/, "");
    this.token = token;
    this.fetcher = fetcher;
  }
  private async command<T = unknown>(...args: (string | number)[]): Promise<T> {
    const response = await this.fetcher(this.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok)
      throw new Error("Cloud storage is temporarily unavailable.");
    const result = (await response.json()) as { result: T; error?: string };
    if (result.error) throw new Error("Cloud storage operation failed.");
    return result.result;
  }

  async get<T>(key: string): Promise<T | null> {
    const value = await this.command<string | null>("GET", PREFIX + key);
    return value ? (JSON.parse(value) as T) : null;
  }
  async set(key: string, value: unknown, ttlSeconds?: number) {
    const args: (string | number)[] = [
      "SET",
      PREFIX + key,
      JSON.stringify(value),
    ];
    if (ttlSeconds) args.push("EX", ttlSeconds);
    await this.command(...args);
  }
  async setIfAbsent(key: string, value: unknown, ttlSeconds?: number) {
    if (
      ttlSeconds !== undefined &&
      (!Number.isInteger(ttlSeconds) || ttlSeconds < 1)
    )
      throw new TypeError("Storage expiry must be a positive integer.");
    return (
      (await this.command<string | null>(
        "SET",
        PREFIX + key,
        JSON.stringify(value),
        "NX",
        ...(ttlSeconds ? ["EX", ttlSeconds] : []),
      )) === "OK"
    );
  }
  async delete(key: string) {
    await this.command("DEL", PREFIX + key);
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
    return (
      (await this.command<number>(
        "EVAL",
        REDIS_COMPARE_AND_SET_SCRIPT,
        1,
        PREFIX + key,
        snapshot,
        replacement,
        ttlSeconds === undefined ? "" : String(ttlSeconds),
      )) === 1
    );
  }
  async notify(channel: string) {
    await this.command<number>("PUBLISH", channel, "changed");
  }

  async compareAndNotify(
    key: string,
    expected: unknown[],
    next: unknown[],
    channel: string,
  ) {
    return (
      (await this.command<number>(
        "EVAL",
        REDIS_NOTIFY_SCRIPT,
        1,
        PREFIX + key,
        JSON.stringify(expected),
        JSON.stringify(next),
        channel,
      )) === 1
    );
  }

  /** Upstash REST subscriptions acknowledge the channel before any projection
   * is requested. The server never forwards raw Redis messages or channels. */
  async *subscribe(channel: string, signal: AbortSignal) {
    const response = await this.fetcher(
      this.url + "/subscribe/" + encodeURIComponent(channel),
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + this.token,
          Accept: "text/event-stream",
        },
        cache: "no-store",
        redirect: "error",
        signal,
      },
    );
    if (
      !response.ok ||
      !response.body ||
      !response.headers.get("content-type")?.startsWith("text/event-stream")
    )
      throw new Error("Subscription unavailable.");
    let active = false;
    for await (const event of eventData(response.body)) {
      if (!active && event === "subscribe," + channel + ",1") {
        active = true;
        yield "ready" as const;
      } else if (active && event === "message," + channel + ",changed") {
        yield "changed" as const;
      } else if (event) {
        throw new Error("Invalid subscription event.");
      }
    }
  }

  async isRateLimited(key: string, max: number, windowSeconds: number) {
    if (
      !Number.isSafeInteger(max) ||
      max < 1 ||
      !Number.isSafeInteger(windowSeconds) ||
      windowSeconds < 1 ||
      windowSeconds > 365 * 86400
    )
      throw new TypeError("Invalid rate limit configuration.");
    // Increment and expiry are a single operation. A lost HTTP response can
    // over-count one request, but cannot leave a permanent lockout counter.
    // Repair old counters without a TTL without extending an active window.
    const count = await this.command<number>(
      "EVAL",
      REDIS_RATE_LIMIT_SCRIPT,
      1,
      PREFIX + "throttle:" + key,
      windowSeconds,
    );
    if (!Number.isSafeInteger(count) || count < 1)
      throw new Error("Cloud rate limit response is invalid.");
    return count > max;
  }
}
