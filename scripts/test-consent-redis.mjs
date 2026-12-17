/** Independent, disposable Redis rehearsal. Only the process we spawn here
 * is used. No deployed data, TCP port, account or external endpoint. */
import { strict as assert } from "node:assert";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { REDIS_NOTIFY_SCRIPT } from "../lib/server/storage/redis.ts";

const dir = await mkdtemp(join(tmpdir(), "sat-consent-"));
const socket = join(dir, "redis.sock");
const env = { PATH: process.env.PATH };
const server = spawn(
  "redis-server",
  [
    "--port",
    "0",
    "--unixsocket",
    socket,
    "--unixsocketperm",
    "700",
    "--save",
    "",
    "--appendonly",
    "no",
    "--dir",
    dir,
  ],
  { env, stdio: "ignore" },
);
const exit = once(server, "exit");
let consumer;
try {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await stat(socket).catch(() => false)) break;
    await delay(20);
  }
  const cli = (...args) =>
    execFileSync("redis-cli", ["-s", socket, "--raw", ...args], {
      env,
      encoding: "utf8",
    }).trim();
  const channel = "sat-family-v1-isolated";
  const key = "consent-links:v1:parent:isolated";
  assert.equal(cli("SET", key, "approved"), "OK");
  consumer = spawn("redis-cli", ["-s", socket, "--raw", "SUBSCRIBE", channel], {
    env,
  });
  const input = createInterface({ input: consumer.stdout });
  const lines = input[Symbol.asyncIterator]();
  const read = async () => {
    const timeout = new AbortController();
    try {
      return await Promise.race([
        lines.next().then((row) => row.value),
        delay(4000, null, { signal: timeout.signal }).then(() => {
          throw Error("Redis subscription timed out.");
        }),
      ]);
    } finally {
      timeout.abort();
    }
  };
  assert.deepEqual(
    [await read(), await read(), await read()],
    ["subscribe", channel, "1"],
  );
  const change = (previous, next) =>
    cli("EVAL", REDIS_NOTIFY_SCRIPT, "1", key, previous, next, channel);
  assert.equal(change("older", "revoked"), "0");
  assert.equal(cli("GET", key), "approved");
  assert.equal(change("approved", "revoked"), "1");
  assert.equal(change("approved", "replayed"), "0");
  assert.equal(cli("PUBLISH", channel, "end"), "1");
  assert.deepEqual(
    [await read(), await read(), await read()],
    ["message", channel, "changed"],
  );
  assert.deepEqual(
    [await read(), await read(), await read()],
    ["message", channel, "end"],
  );
  assert.equal(cli("GET", key), "revoked");
  console.log(
    "PASS: real Redis committed one withdrawal and emitted one notification across processes. Stale writers emitted none.",
  );
} finally {
  consumer?.kill();
  server.kill();
  await exit;
  await rm(dir, { recursive: true, force: true });
}
