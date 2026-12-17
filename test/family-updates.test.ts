import test from "node:test";
import assert from "node:assert/strict";
import { eventData } from "../lib/domain/event-data.ts";
import {
  RedisStore,
  REDIS_NOTIFY_SCRIPT,
} from "../lib/server/storage/redis.ts";

function response(parts: string[]) {
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const part of parts)
          controller.enqueue(new TextEncoder().encode(part));
        controller.close();
      },
    }),
    { headers: { "content-type": "text/event-stream; charset=utf-8" } },
  );
}

test("family events tolerate split lines, heartbeats and coalesced frames", async () => {
  const wire = response([
    ": heartbeat\n\nda",
    "ta: rea",
    "dy\r\n\r\ndata: changed\n\ndata: pulse\n\n",
  ]);
  assert.deepEqual(await Array.fromAsync(eventData(wire.body!)), [
    "ready",
    "changed",
    "pulse",
  ]);
  await assert.rejects(() =>
    Array.fromAsync(eventData(response(["x".repeat(4097)]).body!)),
  );
});

test("a failed conditional write cannot publish a successful revocation", async () => {
  const commands: unknown[][] = [];
  const redis = new RedisStore(
    "https://example.test",
    "fixture",
    async (_url, request) => {
      commands.push(JSON.parse(String(request?.body)));
      return Response.json({ result: commands.length === 1 ? 0 : 1 });
    },
  );
  const run = () =>
    redis.compareAndNotify("grant", ["old"], ["new"], "isolated");
  assert.equal(await run(), false);
  assert.equal(await run(), true);
  assert.deepEqual(commands[0], [
    "EVAL",
    REDIS_NOTIFY_SCRIPT,
    1,
    "sat-studio:next:v2:grant",
    '["old"]',
    '["new"]',
    "isolated",
  ]);
  assert.match(
    REDIS_NOTIFY_SCRIPT,
    /return 0 end .*'SET'.*'PUBLISH'.*'changed'/,
  );
  assert.deepEqual(commands[0], commands[1]);
});

test("subscriptions acknowledge the exact channel and fail closed on unexpected messages", async () => {
  const controller = new AbortController();
  const subscribe = (frames: string[]) =>
    new RedisStore("https://example.test/", "fixture", async (url, init) => {
      assert.equal(url, "https://example.test/subscribe/one");
      assert.equal(init?.signal, controller.signal);
      assert.equal(init?.cache, "no-store");
      assert.equal(init?.redirect, "error");
      assert.equal(
        new Headers(init?.headers).get("authorization"),
        "Bearer fixture",
      );
      return response(frames);
    }).subscribe("one", controller.signal);
  const ready = "data: subscribe,one,1\n\n";
  assert.deepEqual(
    await Array.fromAsync(
      subscribe([ready, "data: message,one,cha", "nged\n\n"]),
    ),
    ["ready", "changed"],
  );
  for (const frames of [
    ["data: subscribe,two,1\n\n"],
    ["data: message,one,changed\n\n"],
    [ready, "data: message,two,changed\n\n"],
    [ready, "data: message,one,other\n\n"],
  ])
    await assert.rejects(
      () => Array.fromAsync(subscribe(frames)),
      /Invalid subscription/,
    );
});

import { familySignals } from "../lib/server/storage/family-signals.ts";
import { LocalFileStore } from "../lib/server/storage/local-file.ts";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";

test("isolated file writer pushes only committed grants, detects a second worker and detaches on abort", async () => {
  const directory = await mkdtemp(join(tmpdir(), "family-events-"));
  const stop = new AbortController();
  const store = new LocalFileStore(directory);
  const subscribers = new Map();
  const bus = familySignals(store, subscribers);
  const events: string[] = [];
  const key = "consent-links:v1:parent:child";
  const approved = [{ actorId: "guardian", status: "approved" }];
  const revoked = [{ actorId: "guardian", status: "revoked" }];
  try {
    await store.set(key, approved);
    await store.set("consent-requests:v1:parent:guardian", [
      { targetId: "child" },
    ]);
    const listening = bus.watch("guardian", stop.signal, (event) =>
      events.push(event),
    );
    for (let i = 0; !events.length && i < 100; i++) await delay(10);
    assert.deepEqual(events, ["ready"]);
    assert.equal(await bus.write(key, [], revoked, "guardian"), false);
    assert.equal(await bus.write(key, approved, revoked, "guardian"), true);
    assert.deepEqual(events, ["ready", "changed"]);
    stop.abort();
    await listening;
    const second = new AbortController();
    const resumed = bus.watch("guardian", second.signal, (event) =>
      events.push(event),
    );
    try {
      for (let i = 0; events.length < 3 && i < 100; i++) await delay(10);
      assert.equal(events[2], "ready");
      const other = new LocalFileStore(directory);
      await other.compareAndSet(key, revoked, approved);
      for (let i = 0; events.length === 3 && i < 200; i++) await delay(10);
      assert.equal(events[3], "changed");
    } finally {
      second.abort();
      await resumed;
    }
    assert.equal(subscribers.size, 0);
  } finally {
    stop.abort();
    await rm(directory, { recursive: true, force: true });
  }
});

test("separate non-Redis workers relay only an opaque channel and invalidation", async () => {
  const directory = await mkdtemp(join(tmpdir(), "family-broker-"));
  const stop = new AbortController();
  let connection: ReadableStreamDefaultController<Uint8Array> | undefined;
  const bytes = new TextEncoder();
  const publish: string[][] = [];
  const relay = new RedisStore(
    "https://example.test",
    "fixture",
    async (url, init) => {
      if (String(url).includes("/subscribe/")) {
        const channel = String(url).split("/").pop();
        assert.match(channel ?? "", /^sat-family-v1-[0-9a-f]{64}$/);
        return new Response(
          new ReadableStream<Uint8Array>({
            start(c) {
              connection = c;
              c.enqueue(bytes.encode("data: subscribe," + channel + ",1\n\n"));
              init?.signal?.addEventListener("abort", () => c.close(), {
                once: true,
              });
            },
          }),
          { headers: { "content-type": "text/event-stream" } },
        );
      }
      const command = JSON.parse(String(init?.body));
      publish.push(command);
      connection?.enqueue(
        bytes.encode("data: message," + command[1] + "," + command[2] + "\n\n"),
      );
      return Response.json({ result: 1 });
    },
  );
  try {
    const store = new LocalFileStore(directory);
    const parent = familySignals(store, new Map(), relay);
    const learner = familySignals(
      new LocalFileStore(directory),
      new Map(),
      relay,
    );
    await store.set("grant", ["old"]);
    const events: string[] = [];
    const listening = parent.watch("guardian", stop.signal, (event) =>
      events.push(event),
    );
    for (let i = 0; !events.length && i < 100; i++) await delay(10);
    assert.deepEqual(events, ["ready"]);
    assert.equal(
      await learner.write("grant", [], ["revoked"], "guardian"),
      false,
    );
    assert.deepEqual(publish, []);
    assert.ok(await learner.write("grant", ["old"], ["revoked"], "guardian"));
    for (let i = 0; events.length === 1 && i < 100; i++) await delay(10);
    assert.deepEqual(events, ["ready", "changed"]);
    assert.deepEqual(publish, [["PUBLISH", publish[0][1], "changed"]]);
    assert.match(publish[0][1], /^sat-family-v1-[0-9a-f]{64}$/);
    stop.abort();
    await listening;
  } finally {
    stop.abort();
    await rm(directory, { recursive: true, force: true });
  }
});
