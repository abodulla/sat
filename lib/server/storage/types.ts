/** Provider-independent storage contract. Existing persisted key formats are preserved. */
export interface KeyValueStore {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlSeconds?: number): Promise<void>;
  setIfAbsent(key: string, value: unknown): Promise<boolean>;
  delete(key: string): Promise<void>;
  isRateLimited(
    key: string,
    max: number,
    windowSeconds: number,
  ): Promise<boolean>;
}
