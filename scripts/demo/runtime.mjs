// All state belongs to this checkout's ignored demo. Never copy .env or use
// a pre-existing development server. Next must really be in development mode.
import { dynamicWorkspaceEnabled } from "../../lib/domain/workspace-experience.ts";
import { isHostedEnvironment } from "../../lib/server/auth/local-email-runtime.mjs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  access,
  appendFile,
  cp,
  lstat,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as pause } from "node:timers/promises";

export const source = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const home = join(source, ".sat-studio-demo");
export const drill = process.argv.includes("--drill");
export const root = drill ? join(home, "drill") : home;
export const port = drill ? 3211 : 3210;
export const base = "http://127.0.0.1:" + port;
export const project = join(root, "project");
export const storeAt = (dir) => join(dir, ".sat-studio-local");
// Keep the verified preparation server on default Next dev. Warm the interactive runner with Turbopack.
const turbo = process.argv[2] === "start";
const next = join(source, "node_modules/next/dist/bin/next");
const lock = join(root, "operator.json");
const identity = join(root, "server.json");
export class DemoError extends Error {}
export function requireDemo(condition, message) {
  if (!condition) throw new DemoError(message);
}
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export const read = async (path) => JSON.parse(await readFile(path, "utf8"));
export const write = (path, obj) =>
  writeFile(path, JSON.stringify(obj, null, 2), { mode: 0o600, flag: "wx" });
export async function info(path) {
  const details = await lstat(path).catch((err) => {
    if (err.code !== "ENOENT") throw err;
  });
  requireDemo(
    !details?.isSymbolicLink(),
    "Refusing a symbolic link in private demo storage.",
  );
  return details;
}
export async function privateDir(dir) {
  if (!(await info(dir))) await mkdir(dir, { mode: 0o700 });
  const d = await info(dir);
  requireDemo(
    d.isDirectory() && (process.platform === "win32" || !(d.mode & 0o077)),
    "The demo needs a private directory accessible only to its owner.",
  );
}
export async function safeTree(path) {
  const entry = await info(path);
  if (entry?.isFile()) return;
  requireDemo(
    entry?.isDirectory(),
    "A demonstration file or directory is missing.",
  );
  for (const name of await readdir(path)) await safeTree(join(path, name));
}
const alive = (pid) => {
  if (!Number.isSafeInteger(pid) || pid < 1) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code !== "ESRCH";
  }
};

export async function exclusive(operation) {
  requireDemo(
    !isHostedEnvironment(process.env) &&
      process.env.SAT_STAGING !== "1" &&
      process.env.NODE_ENV !== "production",
    "Use a local development shell, not a hosted, staging or production environment.",
  );
  await privateDir(home);
  if (drill) await privateDir(root);
  if (await info(lock)) {
    const previous = await read(lock);
    requireDemo(
      !alive(previous.pid),
      "The demo is running or busy. Stop it with Ctrl+C before taking a snapshot or changing data.",
    );
    await rename(lock, join(root, "stale-" + randomUUID() + ".json"));
  }
  await write(lock, { pid: process.pid });
  try {
    const reservation = createServer();
    reservation.on("error", () => {});
    try {
      reservation.listen(port, "127.0.0.1");
      await once(reservation, "listening");
    } catch {
      throw new DemoError(
        "Port " +
          port +
          " is occupied. Close the other application using that port, then retry.",
      );
    } finally {
      if (reservation.listening)
        await new Promise((done) => reservation.close(done));
    }
    await operation();
  } finally {
    await rm(lock, { force: true });
  }
}

async function workspace(dir) {
  await access(next).catch(() => {
    throw new DemoError(
      "Missing Next.js. Install locked dependencies with npm ci.",
    );
  });
  requireDemo(
    !(await readdir(dir)).some((name) => /^\.env(?:\.|$)/.test(name)),
    "Unexpected configuration in the private demo project. Restore a clean snapshot.",
  );
  await info(join(dir, ".next"));
  const envFound =
    (await readdir(source)).some((name) =>
      /^\.env(?:$|\.(?!example))/.test(name),
    ) ||
    Object.keys(process.env).some((name) =>
      /^(?:SAT_|OPENAI_|UPSTASH_|BLOB_|RESEND_|PAYMOB_|GOOGLE_)/.test(name),
    );
  if (envFound)
    console.log(
      "Ignoring parent service settings. Only isolated loopback configuration will be used.",
    );
  // Keep the private store and webpack cache between starts. Replace only
  // generated source copies. Never copy the checkout's development store.
  for (const name of [
    "app",
    "features",
    "components",
    "public",
    "lib",
    "package.json",
    "package-lock.json",
    "next.config.ts",
    "tsconfig.json",
  ]) {
    const src = join(source, name),
      dest = join(dir, name);
    await safeTree(src);
    if (await info(dest)) await rm(dest, { recursive: true });
    await cp(src, dest, { recursive: true });
  }
  await appendFile(
    join(dir, "next.config.ts"),
    "\nnextConfig.devIndicators = false;\nnextConfig.onDemandEntries = { maxInactiveAge: 3600000, pagesBufferLength: 128 };\n" +
      (turbo
        ? `nextConfig.turbopack = { root: ${JSON.stringify(source)} };\n`
        : ""),
  );
  const modules = join(dir, "node_modules");
  const link = await lstat(modules).catch((err) => {
    if (err.code !== "ENOENT") throw err;
  });
  if (link) {
    requireDemo(
      link.isSymbolicLink(),
      "Unexpected dependency directory in demo runtime.",
    );
    await rm(modules);
  }
  await symlink(
    join(source, "node_modules"),
    modules,
    process.platform === "win32" ? "junction" : "dir",
  );
}

async function diagnostic(path) {
  const response = await fetch(base + path, {
    redirect: "error",
    signal: AbortSignal.timeout(180000),
  });
  requireDemo(
    response.ok,
    "Local diagnostics failed. Stop the demo and check its storage.",
  );
  return response;
}

// Next dev compiles handlers on the first request. Cold compilation can take
// longer than the browser's report or tutor deadline. OPTIONS calls compile
// these routes without sending credentials or performing learning operations.
async function warmPresentation() {
  const resources = [
    "account/report",
    "account/display",
    "account/role-experience",
    "account/workspace-experience",
    "account/entitlements",
    "workspace",
    "practice/grade",
    "tutor",
    "dashboard/student-results",
    "exams/history",
    "lessons",
    "dashboard/instructor-review",
    "classrooms",
    "consent-links",
    "center/classrooms",
    "center/rooms",
    "admin/overview",
    "admin/users",
  ];
  console.log("Warming local dashboards, reports and study tools…");
  for (let i = 0; i < resources.length; i += 6) {
    await Promise.all(
      resources.slice(i, i + 6).map(async (name) => {
        const result = await fetch(base + "/api/" + name, {
          method: "OPTIONS",
          redirect: "error",
          signal: AbortSignal.timeout(120000),
        });
        await result.body?.cancel();
        requireDemo(
          result.ok,
          "Could not prepare the local " +
            name +
            " endpoint. Restart the demo.",
        );
      }),
    );
  }
}

export async function checkServer() {
  const id = await read(identity).catch(() => null);
  requireDemo(
    id && alive(id.pid) && alive(id.child) && /^[a-f\d]{32}$/.test(id.key),
    "No trusted demo server. Run npm run demo:start and wait for readiness.",
  );
  const nonce = await (await diagnostic("/identity-" + id.key + ".txt")).text();
  requireDemo(
    digest(nonce) === id.challenge,
    "Wrong server on the demo port. Nothing was sent.",
  );
  const health = await (await diagnostic("/api/health")).json();
  const auth = await (await diagnostic("/api/auth/me")).json();
  requireDemo(
    health.accountsEnabled === true &&
      health.storageConnected === true &&
      health.storageProvider === "local-file-dev" &&
      auth.storageProvider === "local-file-dev" &&
      auth.user === null &&
      auth.emailDelivery === "local-outbox" &&
      auth.googleEnabled === false,
    "Refusing a server without isolated file storage and the private outbox.",
  );
  return {
    accountsEnabled: true,
    storageConnected: true,
    storageProvider: health.storageProvider,
    emailDelivery: auth.emailDelivery,
  };
}

export async function launch(dir, adminId, operation) {
  if (await info(storeAt(dir))) await safeTree(storeAt(dir));
  await workspace(dir);
  // This public value only identifies a newly launched project copy. It
  // contains no session, account, admin ID or reusable authorization material.
  const key = randomBytes(16).toString("hex"),
    nonce = randomBytes(32).toString("hex");
  await writeFile(join(dir, "public", "identity-" + key + ".txt"), nonce, {
    flag: "wx",
    mode: 0o600,
  });
  const env = {
    NODE_ENV: "development",
    NEXT_PUBLIC_ENABLE_DYNAMIC_WORKSPACE: String(dynamicWorkspaceEnabled),
    SAT_DEV_LOCAL_STORAGE: "1",
    SAT_REQUIRE_CENTER_REVIEW: "1",
    SAT_STUDENT_CHAT_ENABLED: "0",
    NEXT_TELEMETRY_DISABLED: "1",
    TZ: "Africa/Cairo",
    LANG: "C.UTF-8",
    ...(adminId
      ? {
          SAT_ADMIN_ACCOUNT_IDS: adminId,
          SAT_PRIMARY_ADMIN_ACCOUNT_ID: adminId,
        }
      : {}),
  };
  for (const name of [
    "PATH",
    "HOME",
    "SystemRoot",
    "USERPROFILE",
    "TEMP",
    "TMP",
    "LOCALAPPDATA",
    "APPDATA",
    "ComSpec",
    "PATHEXT",
  ])
    if (process.env[name]) env[name] = process.env[name];
  const windows = process.platform === "win32";
  const child = spawn(
    process.execPath,
    [
      next,
      "dev",
      ...(turbo ? ["--turbopack"] : []),
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      cwd: dir,
      env,
      detached: !windows,
      stdio: "ignore",
    },
  );
  const ended = once(child, "close");
  function stop() {
    if (child.exitCode !== null || child.signalCode) return;
    if (windows)
      spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
      });
    else
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {}
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    if (await info(identity)) await rm(identity);
    await write(identity, {
      pid: process.pid,
      child: child.pid,
      key,
      challenge: digest(nonce),
    });
    const deadline = Date.now() + 180000;
    while (true) {
      requireDemo(
        alive(child.pid) && Date.now() < deadline,
        "Next dev failed to start. Check Node 22.18+, npm ci and port " +
          port +
          ".",
      );
      try {
        await checkServer();
        break;
      } catch (e) {
        if (e instanceof DemoError) throw e;
        await pause(350);
      }
    }
    if (operation) return await operation();
    await (await diagnostic("/")).arrayBuffer();
    await warmPresentation();
    console.log(
      "Ready at " +
        base +
        " • local-file-dev • local-outbox • press Ctrl+C to stop.",
    );
    const [code] = await ended;
    requireDemo(
      !code,
      "The local server stopped unexpectedly. Restart with npm run demo:start.",
    );
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
    stop();
    await ended;
    await rm(identity, { force: true });
  }
}
