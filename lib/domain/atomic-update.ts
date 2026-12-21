/**
 * Reapply a mutation to the latest snapshot after a competing cloud write.
 * The mutation callback must be side-effect free: it may be invoked repeatedly.
 * Returning no 'next' is an intentional no-op and performs no write.
 * Storage adapters provide atomic compareAndSet / setIfAbsent semantics.
 */
export class AtomicConflictError extends Error {
  constructor() {
    super("This record changed repeatedly while saving. Please retry.");
    this.name = "AtomicConflictError";
  }
}

export async function retryAtomicUpdate<T, R>(
  read: () => Promise<T | null>,
  change: (snapshot: T | null) => { result: R; next?: T } | Promise<{ result: R; next?: T }>,
  write: (previous: T | null, next: T) => Promise<boolean>,
  attempts = 8,
): Promise<R> {
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > 20)
    throw new RangeError("Invalid retry count.");
  for (let index = 0; index < attempts; index++) {
    const previous = await read();
    // The caller may freely edit the clone; the old snapshot remains the CAS precondition.
    const edit = await change(previous === null ? null : structuredClone(previous));
    if (edit.next === undefined) return edit.result;
    if (await write(previous, edit.next)) return edit.result;
  }
  throw new AtomicConflictError();
}
