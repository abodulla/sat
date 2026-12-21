import test from "node:test";
import assert from "node:assert/strict";
import {
  RedisStore,
  REDIS_COMPARE_AND_SET_SCRIPT,
  REDIS_RATE_LIMIT_SCRIPT,
} from "../lib/server/storage/redis.ts";
import { BlobStore, type BlobOperations } from "../lib/server/storage/blob.ts";
import { UnconfiguredStore } from "../lib/server/storage/unconfigured.ts";
import { BlobNotFoundError, BlobPreconditionFailedError } from "@vercel/blob";

function redisFixture(results: unknown[]) {
  const commands: unknown[][] = [];
  const fetcher = (async (input, init) => {
    assert.equal(input, "https://storage.example.test");
    assert.equal(init?.cache, "no-store");
    assert.equal(
      new Headers(init?.headers).get("Authorization"),
      "Bearer test-token",
    );
    commands.push(JSON.parse(String(init?.body)) as unknown[]);
    return Response.json({ result: results.shift() });
  }) as typeof fetch;
  return {
    store: new RedisStore(
      "https://storage.example.test/",
      "test-token",
      fetcher,
    ),
    commands,
  };
}

test("Redis preserves existing key prefixes, JSON data, expiry and NX reservation", async () => {
  const workspace = {
    name: "Existing student",
    tests: [],
    practices: [],
    tasks: [],
    target: 1500,
  };
  const { store, commands } = redisFixture([
    "OK",
    JSON.stringify(workspace),
    null,
    "OK",
    null,
    1,
  ]);
  await store.set("workspace:user-1", workspace, 3600);
  assert.deepEqual(await store.get("workspace:user-1"), workspace);
  assert.equal(await store.get("missing"), null);
  assert.equal(await store.setIfAbsent("email:existing-hash", "user-1"), true);
  assert.equal(await store.setIfAbsent("email:existing-hash", "user-2"), false);
  await store.delete("session:existing-hash");
  assert.deepEqual(commands, [
    [
      "SET",
      "sat-studio:next:v2:workspace:user-1",
      JSON.stringify(workspace),
      "EX",
      3600,
    ],
    ["GET", "sat-studio:next:v2:workspace:user-1"],
    ["GET", "sat-studio:next:v2:missing"],
    ["SET", "sat-studio:next:v2:email:existing-hash", '"user-1"', "NX"],
    ["SET", "sat-studio:next:v2:email:existing-hash", '"user-2"', "NX"],
    ["DEL", "sat-studio:next:v2:session:existing-hash"],
  ]);
});

test("Redis rate limit increments with expiry atomically and blocks only above the limit", async () => {
  const { store, commands } = redisFixture([1, 30, 31]);
  assert.equal(await store.isRateLimited("tutor:user", 30, 3600), false);
  assert.equal(await store.isRateLimited("tutor:user", 30, 3600), false);
  assert.equal(await store.isRateLimited("tutor:user", 30, 3600), true);
  assert.deepEqual(commands, [
    [
      "EVAL",
      REDIS_RATE_LIMIT_SCRIPT,
      1,
      "sat-studio:next:v2:throttle:tutor:user",
      3600,
    ],
    [
      "EVAL",
      REDIS_RATE_LIMIT_SCRIPT,
      1,
      "sat-studio:next:v2:throttle:tutor:user",
      3600,
    ],
    [
      "EVAL",
      REDIS_RATE_LIMIT_SCRIPT,
      1,
      "sat-studio:next:v2:throttle:tutor:user",
      3600,
    ],
  ]);
});

test("Redis rate-limit transport failure does not fall back to non-atomic commands", async () => {
  const commands: unknown[][] = [];
  const store = new RedisStore(
    "https://storage.example.test",
    "test-token",
    async (_url, init) => {
      commands.push(JSON.parse(String(init?.body)));
      throw new Error("Injected lost atomic response.");
    },
  );
  await assert.rejects(
    () => store.isRateLimited("login:user", 20, 900),
    /lost atomic response/,
  );
  assert.deepEqual(commands, [
    [
      "EVAL",
      REDIS_RATE_LIMIT_SCRIPT,
      1,
      "sat-studio:next:v2:throttle:login:user",
      900,
    ],
  ]);
});

test("Redis rate limits reject invalid windows before issuing a storage command", async () => {
  const { store, commands } = redisFixture([]);
  for (const [max, seconds] of [
    [0, 60],
    [1, 0],
    [1, 1.5],
    [1, 366 * 86400],
    [NaN, 60],
  ])
    await assert.rejects(
      () => store.isRateLimited("login", max, seconds),
      /Invalid rate limit/,
    );
  assert.deepEqual(commands, []);
});

test("Redis rate limits fail closed on invalid provider counters", async () => {
  for (const count of [null, 0, -1, "1", 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    const { store } = redisFixture([count]);
    await assert.rejects(
      () => store.isRateLimited("login", 20, 900),
      /response is invalid/,
    );
  }
});

test("Redis surfaces transport and provider errors instead of reporting successful reads", async () => {
  const failed = new RedisStore(
    "https://storage.example.test",
    "test-token",
    (async () => new Response("", { status: 503 })) as typeof fetch,
  );
  await assert.rejects(
    () => failed.get("workspace:user"),
    /temporarily unavailable/,
  );
  const rejected = new RedisStore(
    "https://storage.example.test",
    "test-token",
    (async () => Response.json({ error: "provider detail" })) as typeof fetch,
  );
  await assert.rejects(
    () => rejected.set("workspace:user", {}),
    /operation failed/,
  );
});

test("unconfigured cloud storage fails closed and never pretends to persist data", async () => {
  const store = new UnconfiguredStore();
  await assert.rejects(() => store.get("user"), /not configured/);
  await assert.rejects(() => store.set("user", {}), /not configured/);
  await assert.rejects(() => store.setIfAbsent("user", {}), /not configured/);
  await assert.rejects(() => store.delete("user"), /not configured/);
  assert.equal(await store.isRateLimited("tutor", 30, 3600), true);
});

test("Redis compare-and-set atomically rejects a stale snapshot without rolling back progress", async () => {
  const key = "sat-studio:next:v2:mock-exam:example";
  const initial = { moduleIndex: 0, answers: { q1: 2 } };
  const values = new Map([[key, JSON.stringify(initial)]]);
  const commands: unknown[][] = [];
  const fetcher = (async (_input, options) => {
    const command = JSON.parse(String(options?.body)) as (string | number)[];
    commands.push(command);
    if (command[0] === "GET")
      return Response.json({ result: values.get(String(command[1])) ?? null });
    assert.equal(command[0], "EVAL");
    assert.equal(command[1], REDIS_COMPARE_AND_SET_SCRIPT);
    assert.equal(command[2], 1);
    const [, , , name, expected, replacement] = command;
    if (values.get(String(name)) !== expected)
      return Response.json({ result: 0 });
    values.set(String(name), String(replacement));
    return Response.json({ result: 1 });
  }) as typeof fetch;
  const first = new RedisStore(
    "https://storage.example.test",
    "test-token",
    fetcher,
  );
  const second = new RedisStore(
    "https://storage.example.test",
    "test-token",
    fetcher,
  );
  const results = await Promise.all([
    first.compareAndSet(
      "mock-exam:example",
      initial,
      { moduleIndex: 1 },
      86400,
    ),
    second.compareAndSet(
      "mock-exam:example",
      initial,
      { moduleIndex: 0, answers: { q1: 0 } },
      86400,
    ),
  ]);
  assert.deepEqual(results, [true, false]);
  assert.deepEqual(await first.get("mock-exam:example"), { moduleIndex: 1 });
  assert.equal(
    await first.compareAndSet("missing", null, { moduleIndex: 1 }),
    false,
  );
  const evalCommands = commands.filter((command) => command[0] === "EVAL");
  assert.equal(evalCommands[0][6], "86400");
  assert.equal(evalCommands[2][6], "");
  await assert.rejects(
    () => first.compareAndSet("mock-exam:example", initial, {}, 0),
    /positive integer/,
  );
});

function blobFixture(value: unknown, expiresAt?: number) {
  let body = JSON.stringify({
    value,
    ...(expiresAt === undefined ? {} : { expiresAt }),
  });
  let etag = "v1";
  let missing = false;
  let writes = 0;
  let writeError: Error | undefined;
  const operations: BlobOperations = {
    get: async (pathname, options) => {
      assert.equal(options.access, "private");
      assert.equal(options.useCache, false);
      if (missing) return null;
      const snapshot = body,
        version = etag;
      await Promise.resolve(); // Concurrent clients may read the same version.
      return {
        statusCode: 200,
        stream: new Response(snapshot).body!,
        headers: new Headers(),
        blob: {
          url: "https://private.example.test/blob",
          downloadUrl: "https://private.example.test/blob",
          pathname,
          contentDisposition: "attachment",
          cacheControl: "private, no-store",
          uploadedAt: new Date(),
          etag: version,
          contentType: "application/json",
          size: snapshot.length,
        },
      };
    },
    put: async (pathname, nextBody, options) => {
      assert.equal(options.access, "private");
      assert.equal(options.addRandomSuffix, false);
      assert.equal(options.allowOverwrite, true);
      if (writeError) throw writeError;
      if (options.ifMatch !== etag) throw new BlobPreconditionFailedError();
      writes++;
      body = String(nextBody);
      etag = `v${writes + 1}`;
      return {
        url: "https://private.example.test/blob",
        downloadUrl: "https://private.example.test/blob",
        pathname,
        contentType: "application/json",
        contentDisposition: "attachment",
        etag,
      };
    },
    del: async () => {
      missing = true;
    },
  };
  return {
    store: new BlobStore(operations),
    operations,
    read: () => JSON.parse(body) as { value: unknown; expiresAt?: number },
    writes: () => writes,
    failWrites: (error: Error) => {
      writeError = error;
    },
  };
}

test("private Blob compare-and-set uses ETags so only one concurrent snapshot can win", async () => {
  const initial = { moduleIndex: 0 };
  const fixture = blobFixture(initial);
  const otherClient = new BlobStore(fixture.operations);
  const before = Date.now();
  const results = await Promise.all([
    fixture.store.compareAndSet(
      "mock-exam:example",
      initial,
      { moduleIndex: 1 },
      86400,
    ),
    otherClient.compareAndSet(
      "mock-exam:example",
      initial,
      { moduleIndex: 0, answers: { q1: 0 } },
      86400,
    ),
  ]);
  assert.deepEqual(results, [true, false]);
  assert.deepEqual(fixture.read().value, { moduleIndex: 1 });
  assert.ok(fixture.read().expiresAt! >= before + 86400 * 1000);
  assert.equal(fixture.writes(), 1);
  assert.equal(
    await fixture.store.compareAndSet("mock-exam:example", initial, {
      moduleIndex: 2,
    }),
    false,
  );
  assert.equal(fixture.writes(), 1);
});

test("private Blob compare-and-set never recreates expired/missing snapshots or hides provider failures", async () => {
  const initial = { moduleIndex: 0 };
  const expired = blobFixture(initial, Date.now() - 1);
  assert.equal(
    await expired.store.compareAndSet("exam", initial, { moduleIndex: 1 }),
    false,
  );
  assert.equal(expired.writes(), 0);
  await expired.operations.del("exam");
  assert.equal(
    await expired.store.compareAndSet("exam", null, { moduleIndex: 1 }),
    false,
  );
  const missingBySdkError = new BlobStore({
    ...expired.operations,
    get: async () => {
      throw new BlobNotFoundError();
    },
  });
  assert.equal(await missingBySdkError.get("exam"), null);
  assert.equal(
    await missingBySdkError.compareAndSet("exam", initial, { moduleIndex: 1 }),
    false,
  );
  const failing = blobFixture(initial);
  failing.failWrites(new Error("Provider unavailable"));
  await assert.rejects(
    () => failing.store.compareAndSet("exam", initial, { moduleIndex: 1 }),
    /Provider unavailable/,
  );
  assert.deepEqual(failing.read().value, initial);
  assert.equal(failing.writes(), 0);
  const absent = new UnconfiguredStore();
  await assert.rejects(
    () => absent.compareAndSet("exam", initial, { moduleIndex: 1 }),
    /not configured/,
  );
});
