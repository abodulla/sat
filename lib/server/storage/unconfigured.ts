import type { KeyValueStore } from "./types.ts";
/** Fail closed when cloud storage is unavailable, including the existing rate-limit policy. */
export class UnconfiguredStore implements KeyValueStore {
  async get<T>(_key: string): Promise<T | null> {
    throw new Error("Cloud accounts are not configured.");
  }
  async set(
    _key: string,
    _value: unknown,
    _ttlSeconds?: number,
  ): Promise<void> {
    throw new Error("Cloud accounts are not configured.");
  }
  async setIfAbsent(_key: string, _value: unknown, _ttlSeconds?: number): Promise<boolean> {
    throw new Error("Cloud accounts are not configured.");
  }
  async delete(_key: string): Promise<void> {
    throw new Error("Cloud accounts are not configured.");
  }
  async compareAndSet(
    _key: string,
    _expected: unknown,
    _value: unknown,
    _ttlSeconds?: number,
  ): Promise<boolean> {
    throw new Error("Cloud accounts are not configured.");
  }
  async isRateLimited(_key: string, _max: number, _windowSeconds: number) {
    return true;
  }
}
