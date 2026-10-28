/**
 * Serializes cloud writes so an older response cannot overwrite a newer snapshot
 * from this browser tab. A failed write does not permanently block later retries.
 */
export function createWriteQueue<T>(write: (snapshot: T) => Promise<unknown>) {
  let tail: Promise<unknown> = Promise.resolve();
  return {
    /** Wait until previously scheduled writes settle, including failures. */
    async idle(): Promise<void> {
      await tail.catch(() => undefined);
    },
    enqueue(snapshot: T): Promise<void> {
      const next = tail.catch(() => undefined).then(() => write(snapshot));
      tail = next;
      return next.then(() => undefined);
    },
  };
}
