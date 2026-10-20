import type { KeyValueStore } from "./types.ts";
const PREFIX = "sat-studio:next:v2:";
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
  async setIfAbsent(key: string, value: unknown) {
    return (
      (await this.command<string | null>(
        "SET",
        PREFIX + key,
        JSON.stringify(value),
        "NX",
      )) === "OK"
    );
  }
  async delete(key: string) {
    await this.command("DEL", PREFIX + key);
  }
  async isRateLimited(key: string, max: number, windowSeconds: number) {
    const count = await this.command<number>(
      "INCR",
      PREFIX + "throttle:" + key,
    );
    if (count === 1)
      await this.command("EXPIRE", PREFIX + "throttle:" + key, windowSeconds);
    return count > max;
  }
}
