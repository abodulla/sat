import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { rename, rm } from "node:fs/promises";
import {
  project,
  root,
  checkServer,
  exclusive,
  launch,
  read,
  write,
  requireDemo,
  DemoError,
  info,
  privateDir,
} from "./runtime.mjs";
import {
  openAccounts,
  register,
  verifyLocal,
  verifyStory,
} from "./accounts.mjs";
import { connect } from "./connections.mjs";

const command = process.argv[2];
const metadata = "prepared.json";
const path = join(project, metadata);
const credentials = join(root, "credentials.json");
async function prepared() {
  requireDemo(
    (await info(project))?.isDirectory() && (await info(path))?.isFile(),
    "Missing prepared demo. Use npm run demo:prepare or recover with demo:restore.",
  );
  const meta = await read(path);
  requireDemo(
    meta?.type === "studio-demo-v1",
    "Unrecognized storage. No changes made.",
  );
  await verifyLocal(project, meta);
  if (!(await info(credentials)))
    await write(credentials, await read(join(project, "credentials.json")));
  requireDemo(
    JSON.stringify(await read(credentials)) ===
      JSON.stringify(await read(join(project, "credentials.json"))),
    "Credential copy mismatch. Restore a known demo snapshot.",
  );
  return meta;
}
async function prepare() {
  if (await info(project)) {
    const ready = await prepared();
    console.log(
      "Using existing verified demo from " +
        ready.day +
        ". Records and preferences preserved.",
    );
    return;
  }
  requireDemo(
    !(await info(credentials)),
    "Private credentials already exist. Restore the corresponding snapshot.",
  );
  const stage = join(root, "preparing-" + randomUUID());
  await privateDir(stage);
  try {
    console.log(
      "Preparing private invitations and verifying the local outbox…",
    );
    const admin = await launch(stage, null, () => register(stage));
    console.log("Authenticating synthetic accounts and approving staff…");
    await launch(stage, admin, async () => {
      const ctx = await openAccounts(stage, true);
      console.log("Connecting guardians and enrolling learners…");
      ctx.room = await connect(ctx);
      console.log("Preparing learning history and coursework…");
      await (await import("./learning.mjs")).seedLearning(ctx);
      console.log("Preparing center schedule, attendance and reviews…");
      await (await import("./operations.mjs")).seedOperations(ctx);
      console.log("Preparing completed and resumable exams…");
      await (await import("./seed-exam.mjs")).seedExam(ctx);
      const ids = Object.fromEntries(
        Object.entries(ctx.users).map(([role, user]) => [role, user.id]),
      );
      const meta = {
        type: "studio-demo-v1",
        ids,
        room: ctx.room.id,
        day: ctx.day(),
      };
      await verifyLocal(stage, meta);
      for (const role of Object.keys(ids))
        await ctx.api(role, "/api/auth/logout", {});
      await write(join(stage, metadata), meta);
    });
    await rename(stage, project);
  } catch (error) {
    // Only the unpublished scratch project created by this invocation.
    await rm(stage, { recursive: true, force: true });
    throw error;
  }
  await prepared();
  console.log(
    "Prepared five workspaces and two additional students. See the ignored credentials.json in the demo directory.",
  );
}

async function execute() {
  const flags = process.argv.slice(3);
  requireDemo(
    !flags.length ||
      (flags.length === 1 &&
        flags[0] === "--drill" &&
        ["start", "verify", "restore"].includes(command)),
    "Unsupported option. Only start, verify and restore accept --drill.",
  );
  if (command === "verify") {
    const diagnostics = await checkServer();
    await verifyStory(project, await prepared());
    console.log(diagnostics);
    console.log(
      "Verified the seven synthetic account records, credential hashes, onboarding, staff approvals, consent, classroom and learning records.",
    );
    await (await import("./snapshots.mjs")).verifySnapshot();
    return;
  }
  await exclusive(async () => {
    if (command === "prepare") return prepare();
    if (command === "start")
      return launch(project, (await prepared()).ids.admin);
    if (command === "snapshot")
      return (await import("./snapshots.mjs")).snapshot(await prepared());
    if (command === "restore")
      return (await import("./snapshots.mjs")).restore();
    throw new DemoError("Use prepare, start, verify, snapshot or restore.");
  });
}
execute().catch((error) => {
  console.error(
    error instanceof DemoError
      ? error.message
      : "Demo operation failed. Check prerequisites and recover the backup if needed.",
  );
  if (!(error instanceof DemoError)) {
    const location = error.stack?.match(
      /[/\\]demo[/\\]([a-z-]+\.mjs:\d+:\d+)/i,
    )?.[1];
    if (location) console.error("Check the local demo helper at", location);
  }
  process.exitCode = 1;
});
