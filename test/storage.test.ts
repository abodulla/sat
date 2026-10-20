import test from "node:test";
import assert from "node:assert/strict";
import { RedisStore } from "../lib/server/storage/redis.ts";
import { UnconfiguredStore } from "../lib/server/storage/unconfigured.ts";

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

test("Redis rate limit expires the first counter and blocks only above the limit", async () => {
  const { store, commands } = redisFixture([1, 1, 30, 31]);
  assert.equal(await store.isRateLimited("tutor:user", 30, 3600), false);
  assert.equal(await store.isRateLimited("tutor:user", 30, 3600), false);
  assert.equal(await store.isRateLimited("tutor:user", 30, 3600), true);
  assert.deepEqual(commands, [
    ["INCR", "sat-studio:next:v2:throttle:tutor:user"],
    ["EXPIRE", "sat-studio:next:v2:throttle:tutor:user", 3600],
    ["INCR", "sat-studio:next:v2:throttle:tutor:user"],
    ["INCR", "sat-studio:next:v2:throttle:tutor:user"],
  ]);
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
