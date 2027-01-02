import { availableWorkspaceModes, dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
// Run after npm run build. Only disposable loopback providers and generated accounts.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { makePasswordHash, hashToken } from "../lib/server/auth/credentials.ts";
import {
  REDIS_COMPARE_AND_SET_SCRIPT,
  REDIS_RATE_LIMIT_SCRIPT,
} from "../lib/server/storage/redis.ts";
import { verifyApprovals } from "./phase8-admin.mjs";
import { startPaymobFixture } from "./fixtures/paymob.mjs";

const storagePrefix = "sat-studio:next:v2:";
const host = "127.0.0.1";
const listen = async (server) => {
  server.listen(0, host);
  await once(server, "listening");
  return "http://" + host + ":" + server.address().port;
};
const close = (server) => new Promise((resolve) => server.close(resolve));
const routes = {
  billing: ["/api/admin/commercial/licensing", "PUT"],
  support: ["/api/admin/quality", "POST"],
  operations: ["/api/admin/operations", "POST"],
};
const scopes = process.argv.slice(2);
for (const scope of scopes) assert.ok(Object.hasOwn(routes, scope));
const selected = scopes.length ? scopes : Object.keys(routes);

function redis(values) {
  const expiry = new Map();
  return ([cmd, ...args]) => {
    const key = cmd === "EVAL" ? args[2] : args[0];
    assert.ok(key.startsWith(storagePrefix));
    if (expiry.get(key) <= Date.now()) {
      values.delete(key);
      expiry.delete(key);
    }
    const set = (value, seconds) => {
      values.set(key, value);
      if (+seconds > 0) expiry.set(key, Date.now() + seconds * 1000);
      else expiry.delete(key);
    };
    if (cmd === "GET") return values.get(key) ?? null;
    if (cmd === "DEL") return Number(values.delete(key));
    if (cmd === "SET") {
      if (args.slice(2).includes("NX") && values.has(key)) return null;
      const ex = args.indexOf("EX", 2);
      set(args[1], ex === -1 ? 0 : args[ex + 1]);
      return "OK";
    }
    assert.equal(cmd, "EVAL");
    const [lua, n, , expected, next, ttl] = args;
    assert.equal(n, 1);
    if (lua === REDIS_RATE_LIMIT_SCRIPT) {
      const count = Number(values.get(key) ?? 0) + 1;
      if (count === 1) set(String(count), expected);
      else values.set(key, String(count));
      return count;
    }
    assert.equal(lua, REDIS_COMPARE_AND_SET_SCRIPT);
    if (values.get(key) !== expected) return 0;
    set(next, ttl);
    return 1;
  };
}

async function run(mode) {
  const ids = Object.fromEntries(
    ["admin", "student", "reviewer", "center", "peer"].map((key) => [
      key,
      randomUUID(),
    ]),
  );
  const values = new Map(),
    cookieJars = new Map();
  const execute = redis(values);
  let revokeOnRead;
  let unavailable = false,
    fixtureError;
  const inbox = "delivery@example.test";
  let emailCalls = 0;
  const fixture = createServer(async (req, res) => {
    try {
      req.setEncoding("utf8");
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw);
      res.setHeader("content-type", "application/json");
      if (req.url === "/emails") {
        assert.equal(
          req.headers.authorization,
          "Bearer isolated-email-fixture-only",
        );
        assert.deepEqual(body.to, [inbox]);
        assert.equal(body.subject, "SAT Studio email delivery test");
        emailCalls++;
        if (emailCalls === 2) res.writeHead(503);
        res.end(
          JSON.stringify(
            emailCalls === 2
              ? { error: "Fixture outage" }
              : { id: randomUUID() },
          ),
        );
        return;
      }
      if (req.url === "/v1/chat/completions") {
        assert.equal(req.headers.authorization, "Bearer isolated-fixture-only");
        if (body.messages.at(-1).content === "Model outage test") {
          res.writeHead(503);
          res.end("{}");
          return;
        }
        res.end(
          JSON.stringify({
            usage: { prompt_tokens: 100, completion_tokens: 20 },
            choices: [
              {
                message: {
                  content:
                    "Multiply the outside factor by each term inside the parentheses.",
                },
              },
            ],
          }),
        );
        return;
      }
      assert.equal(req.url, "/");
      assert.equal(req.headers.authorization, "Bearer phase-seven-only");
      if (unavailable) {
        res.writeHead(503);
        res.end("{}");
        return;
      }
      const result = execute(body);
      if (body[0] === "GET" && body[1] === revokeOnRead) {
        values.delete(storagePrefix + "admin-grant:" + ids.reviewer);
        revokeOnRead = undefined;
      }
      res.end(JSON.stringify({ result }));
    } catch (e) {
      fixtureError = e;
      res.writeHead(400);
      res.end("{}");
    }
  });
  const url = await listen(fixture);
  const paymobFixture = await startPaymobFixture();
  const reserve = createServer();
  const base = await listen(reserve);
  await close(reserve);
  function start() {
    const app = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "--hostname",
        host,
        "--port",
        new URL(base).port,
      ],
      {
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          PATH: process.env.PATH,
          LANG: "C.UTF-8",
          TZ: "UTC",
          NEXT_TELEMETRY_DISABLED: "1",
          NEXT_PUBLIC_ENABLE_DYNAMIC_WORKSPACE: String(dynamicWorkspaceEnabled),
          SAT_PUBLIC_BASE_URL: base,
          SAT_ADMIN_ACCOUNT_IDS: ids.admin,
          SAT_REQUIRE_ADMIN_INVITATIONS: "1",
          SAT_CHAT_MODERATOR_IDS: ids.admin,
          SAT_STUDENT_CHAT_ENABLED: "0",
          UPSTASH_REDIS_REST_URL: url,
          UPSTASH_REDIS_REST_TOKEN: "phase-seven-only",
          RESEND_API_KEY: "isolated-email-fixture-only",
          SAT_RESET_EMAIL_FROM: "SAT Studio <isolated@example.test>",
          SAT_EMAIL_TEST_RECIPIENT: inbox,
          SAT_EMAIL_TEST_MODE: "isolated-http-fixture",
          SAT_EMAIL_FIXTURE_URL: url + "/emails",
          SAT_AGENT_FIXTURE_URL: url + "/v1/chat/completions",
          SAT_TUTOR_TEST_MODE: "isolated-http-fixture",
          SAT_AGENT_TEST_MODE: "isolated-http-fixture",
          SAT_AI_USD_PER_MILLION: JSON.stringify({
            "sat-fixture-tutor": { input: 2, cached: 1, output: 5 },
          }),
          PAYMOB_ENABLED: "1",
          PAYMOB_MODE: "test",
          PAYMOB_INTEGRATION_IDS: "9001",
          SAT_PAYMOB_TEST_MODE: "isolated-http-fixture",
          SAT_PAYMOB_FIXTURE_URL: paymobFixture.origin,
        },
      },
    );
    for (const stream of [app.stdout, app.stderr])
      stream.on("data", (s) => (log = (log + s).slice(-1500)));
    return app;
  }
  let log = "";
  let app = start();
  async function stop() {
    if (app.exitCode === null && app.signalCode === null) {
      const closed = once(app, "close");
      app.kill();
      await closed;
    }
  }
  const call = async (
    user,
    path,
    body,
    status = 200,
    method = body ? "POST" : "GET",
    headers = {},
  ) => {
    assert.equal(new URL(path, base).origin, base);
    const res = await fetch(base + path, {
      method,
      redirect: "error",
      headers: {
        "content-type": "application/json",
        origin: base,
        "x-sat-request": "1",
        cookie: cookieJars.get(user) ?? "",
        ...(ids[user] ? { "x-sat-account": ids[user] } : {}),
        ...headers,
      },
      body: JSON.stringify(body),
    });
    if (fixtureError) throw fixtureError;
    const data = await res.json();
    assert.ok(
      [status].flat().includes(res.status),
      [user, method, path, res.status, "expected", status, data.error].join(
        " ",
      ),
    );
    if (path.startsWith("/api/admin/") || path === "/api/service-status")
      assert.match(res.headers.get("cache-control") ?? "", /no-store/i);
    if (path === "/api/auth/login")
      cookieJars.set(user, res.headers.get("set-cookie").split(";")[0]);
    return data;
  };
  async function ready() {
    const until = Date.now() + 30000;
    while (!(await fetch(base + "/api/auth/me").catch(() => null))?.ok) {
      assert.ok(
        app.exitCode === null && Date.now() < until,
        "Next failed to start",
      );
      await delay(100);
    }
  }
  try {
    await ready();
    const grant = storagePrefix + "admin-grant:" + ids.reviewer;
    const createdAt = new Date().toISOString();
    values.set(
      grant,
      JSON.stringify({ role: "admin", grantedBy: ids.admin, createdAt }),
    );
    const password = randomUUID();
    for (const [user, id] of Object.entries(ids)) {
      const email = user + "@example.test";
      values.set(
        storagePrefix + "email:" + hashToken(email),
        JSON.stringify(id),
      );
      values.set(
        storagePrefix + "user:" + id,
        JSON.stringify({
          id,
          email,
          name: "Fixture " + user,
          role: user === "center" ? "center" : "student",
          createdAt,
          emailVerifiedAt: createdAt,
          preferredExam: "sat",
          passwordHash: await makePasswordHash(password),
          workspaceExperience: mode,
          roleExperiences: { admin: mode, center: mode },
        }),
      );
      const result = await call(user, "/api/auth/login", { email, password });
      assert.equal(
        result.user.role,
        user === "reviewer" ? "admin" : user === "peer" ? "student" : user,
      );
    }
    await call(
      "guest",
      "/api/auth/register",
      {
        email: "no-public-admin@example.test",
        name: "Admin Applicant",
        role: "admin",
        password,
      },
      403,
    );
    async function revokeDuring(resource, request) {
      const saved = values.get(grant);
      revokeOnRead = storagePrefix + resource;
      await request();
      assert.equal(revokeOnRead, undefined);
      values.set(grant, saved);
    }
    if (selected.includes("billing")) {
      await verifyApprovals({ call, ids, revokeDuring });
      console.log(
        "PASS",
        mode,
        "independent approval, replay and revoked administrator edits",
      );
    }
    for (const scope of selected) {
      const [path, method] = routes[scope];
      await call("guest", path, undefined, 401);
      await call("student", path, {}, 403, method);
      await call("admin", path, {}, 403, method, {
        origin: "https://other.example.test",
      });
      await call("admin", path, {}, 409, method, {
        "x-sat-account": ids.student,
      });
      unavailable = true;
      await call("admin", path, undefined, 503);
      unavailable = false;
      await call("admin", path);
      await call("reviewer", path);
      const saved = values.get(grant);
      values.delete(grant);
      await call("reviewer", path, undefined, 403);
      await call("reviewer", path, {}, 403, method);
      values.set(grant, saved);
      // Revoke after the session check, while a valid edit reads its target.
      const [resource, edit] = {
        operations: [
          "admin-operations:v1",
          {
            id: randomUUID(),
            action: "draft",
            revision: 0,
            channel: "help",
            topic: "access",
            audience: "admin",
          },
        ],
        support: [
          "admin-quality:v1",
          {
            id: randomUUID(),
            revision: 0,
            action: "propose",
            text: "Please use Help to report any further issues.",
          },
        ],
        billing: [
          "commercial:v1:planning",
          {
            action: "estimate",
            expectedRevision: 0,
            reason: "Review seat requirements",
            centerId: ids.center,
            seats: 1,
            period: "2027-01",
          },
        ],
      }[scope];
      await revokeDuring(resource, () =>
        call("reviewer", path, edit, 403, method),
      );
      assert.equal(values.has(storagePrefix + resource), false);
      if (scope === "operations") {
        const test = "/api/admin/integrations";
        await call("reviewer", test, {}, 403);
        await call("admin", test, {});
        const health = (await call("admin", path)).observed.email;
        assert.equal(health.passed, true);
        await call("admin", test, {}, 503);
        const outage = (await call("admin", path)).observed.email;
        assert.equal(outage.passed, false);
        assert.equal(outage.lastSuccess, health.at);
        await call("guest", "/api/service-status", undefined, 401);
        assert.deepEqual(await call("admin", "/api/service-status"), {
          updates: [],
          notices: [],
        });
      }
      const suite = await import("./phase7-" + scope + ".mjs");
      const context = {
        base,
        call,
        mode,
        ids,
        values,
        storagePrefix,
        cookieJars,
        revokeDuring,
        paymobFixture,
      };
      const finish = await suite.api(context);
      console.log("PASS", mode, scope, "API, revocation and storage outage");
      if (process.env.SAT_BROWSER_TESTS === "1") {
        const { exercise } = await import("./phase4-browser.mjs");
        const { checkLayout, checkHelp } = await import("./phase7-layout.mjs");
        await exercise(
          { ...context, checkLayout },
          async function administrator(ctx) {
            if (scope === "operations") {
              const { adminRoleReview } = await import("./test-role-ui.mjs");
              await adminRoleReview(ctx);
            }
            await suite.browser(ctx);
            if (scope === "operations") await checkHelp(ctx);
          },
        );
      }
      if (scope === "billing") await finish();
    }
    const revisions = async () =>
      Promise.all(
        selected.map(
          async (scope) => (await call("admin", routes[scope][0])).revision,
        ),
      );
    const persisted = await revisions();
    assert.ok(persisted.every((revision) => revision > 0));
    await stop();
    app = start();
    await ready();
    assert.deepEqual(await revisions(), persisted);
    console.log("PASS", mode, "saved revisions after application restart");
    if (fixtureError) throw fixtureError;
    assert.equal(
      emailCalls,
      selected.includes("operations") ? 2 : 0,
      "Rehearsals and approvals cannot trigger delivery",
    );
  } catch (e) {
    console.error(log);
    throw e;
  } finally {
    await stop();
    await Promise.all([close(fixture), paymobFixture.close()]);
  }
}
for (const mode of availableWorkspaceModes.toReversed()) await run(mode);
