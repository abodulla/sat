import test from "node:test";
import assert from "node:assert/strict";
import { createWriteQueue } from "../lib/client/write-queue.ts";

test("cloud write queue serializes even slow writes", async () => {
  const seen: number[] = [];
  let releaseFirst: (() => void) | undefined;
  const firstPending = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });
  const queue = createWriteQueue(async (value: number) => {
    seen.push(value);
    if (value === 1) await firstPending;
  });
  const first = queue.enqueue(1);
  const second = queue.enqueue(2);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(seen, [1]);
  releaseFirst?.();
  await Promise.all([first, second]);
  assert.deepEqual(seen, [1, 2]);
});

test("cloud write queue retries after a failed request", async () => {
  const writes: number[] = [];
  const queue = createWriteQueue(async (value: number) => {
    if (value === 1) throw new Error("Network temporarily unavailable");
    writes.push(value);
  });
  await assert.rejects(queue.enqueue(1), /Network temporarily unavailable/);
  await queue.enqueue(2);
  assert.deepEqual(writes, [2]);
});
