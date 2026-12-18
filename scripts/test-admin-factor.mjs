import { strict as assert } from "node:assert";
import { createServer } from "node:http";
import { once } from "node:events";
import { setTimeout as pause } from "node:timers/promises";
import { createHmac, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";

// A separate process shares only the disposable loopback data store. No
// test-only override to the application's role or TOTP policy is necessary.
export async function testAdminFactor({
  port,
  adminId,
  email,
  password,
  oldCookie,
}) {
  const reservation = createServer();
  reservation.listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const local = reservation.address().port;
  await new Promise((resolve) => reservation.close(resolve));
  const base = "http://127.0.0.1:" + local;
  const key = randomBytes(20);
  const bits = [...key].map((b) => b.toString(2).padStart(8, "0")).join("");
  const secret = bits
    .match(/.{5}/g)
    .map((v) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[parseInt(v, 2)])
    .join("");
  const isolated = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(local),
    ],
    {
      env: {
        PATH: process.env.PATH,
        NEXT_TELEMETRY_DISABLED: "1",
        SAT_PUBLIC_BASE_URL: base,
        UPSTASH_REDIS_REST_URL: "http://127.0.0.1:" + port,
        UPSTASH_REDIS_REST_TOKEN: "integration-fixture-only",
        SAT_ADMIN_ACCOUNT_IDS: adminId,
        SAT_ADMIN_TOTP_KEYS: JSON.stringify({ [adminId]: secret }),
      },
      stdio: "ignore",
    },
  );
  try {
    for (let n = 0; n < 100; n++) {
      if (
        await fetch(base + "/api/health").then(
          () => true,
          () => false,
        )
      )
        break;
      if (isolated.exitCode !== null)
        throw Error("Isolated factor server stopped.");
      await pause(150);
    }
    const adminRead = (cookie) =>
      fetch(base + "/api/admin/integrations", {
        headers: { cookie, "x-sat-request": "1" },
      });
    assert.equal((await adminRead(oldCookie)).status, 401);
    const login = (authenticator) =>
      fetch(base + "/api/auth/login", {
        method: "POST",
        headers: {
          origin: base,
          "content-type": "application/json",
          "x-sat-request": "1",
        },
        body: JSON.stringify({ email, password, authenticator }),
      });
    assert.equal((await login()).status, 401);
    const timestamp = Buffer.alloc(8);
    timestamp.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
    const bytes = createHmac("sha1", key).update(timestamp).digest();
    const code = String(
      (bytes.readUInt32BE(bytes.at(-1) & 15) & 0x7fffffff) % 1e6,
    ).padStart(6, "0");
    const attempts = await Promise.all([login(code), login(code)]);
    assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 401]);
    const cookie = attempts
      .find((r) => r.ok)
      .headers.get("set-cookie")
      .split(";")[0];
    assert.equal((await adminRead(cookie)).status, 200);
    console.log(
      "PASS: MFA enforcement rejects old sessions and grants exactly one of two concurrent authenticator logins.",
    );
  } finally {
    if (isolated.exitCode === null) {
      const closed = once(isolated, "exit");
      isolated.kill("SIGTERM");
      await closed;
    }
  }
}
