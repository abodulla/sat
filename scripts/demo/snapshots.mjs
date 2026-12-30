// Offline only. All paths are fixed, under the ignored local rehearsal root.
// Verify the complete private manifest before moving any active data.
import { cp, readFile, readdir, rename } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import {
  digest,
  root,
  home,
  info,
  privateDir,
  project,
  read,
  requireDemo,
  safeTree,
  write,
} from "./runtime.mjs";
import { verifyLocal } from "./accounts.mjs";

const snapshots = join(home, "snapshots");
const saved = join(snapshots, "prepared");
const entries = [".sat-studio-local", "credentials.json", "prepared.json"];
async function manifest(dir) {
  const files = {};
  async function scan(relative) {
    const path = join(dir, relative);
    const stat = await info(path);
    requireDemo(
      stat?.isFile() || stat?.isDirectory(),
      "Incomplete snapshot. No data replaced.",
    );
    if (stat.isDirectory())
      for (const name of (await readdir(path)).sort())
        await scan(relative + "/" + name);
    else files[relative] = digest(await readFile(path));
  }
  for (const path of entries) await scan(path);
  return files;
}
async function copy(src, dest) {
  await privateDir(dest);
  for (const name of entries) {
    await safeTree(join(src, name));
    await cp(join(src, name), join(dest, name), {
      recursive: true,
      force: false,
      errorOnExist: true,
    });
  }
}
export async function snapshot(meta) {
  requireDemo(root === home, "A drill may not replace the primary snapshot.");
  await privateDir(snapshots);
  requireDemo(
    !(await info(saved)),
    "The prepared snapshot already exists. Its contents were preserved.",
  );
  const stage = join(snapshots, "pending-" + randomUUID());
  const files = await manifest(project);
  await copy(project, stage);
  requireDemo(
    JSON.stringify(files) === JSON.stringify(await manifest(stage)),
    "The store changed while copying. Retry with the app stopped.",
  );
  await verifyLocal(stage, meta);
  await write(join(stage, "manifest.json"), {
    createdAt: new Date().toISOString(),
    files,
  });
  await rename(stage, saved);
  console.log(
    "Verified private snapshot at .sat-studio-demo/snapshots/prepared.",
  );
}

export async function verifySnapshot() {
  if (!(await info(snapshots)) || !(await info(saved))) {
    console.log(
      "No prepared snapshot. Stop the server and run npm run demo:snapshot before rehearsing.",
    );
    return;
  }
  const path = join(saved, "manifest.json");
  requireDemo(
    (await info(path))?.isFile(),
    "Missing prepared snapshot manifest.",
  );
  const { createdAt, files } = await read(path);
  requireDemo(
    Number.isFinite(Date.parse(createdAt)) &&
      JSON.stringify(files) === JSON.stringify(await manifest(saved)),
    "Prepared snapshot integrity check failed. Keep the current store and recover from a known good private copy.",
  );
  console.log(
    "Verified local prepared snapshot created " +
      new Date(createdAt).toISOString(),
  );
}

export async function restore() {
  requireDemo(
    (await info(snapshots))?.isDirectory() &&
      (await info(saved))?.isDirectory() &&
      (await info(join(saved, "manifest.json")))?.isFile(),
    "Missing prepared snapshot. No data replaced.",
  );
  const { files } = await read(join(saved, "manifest.json"));
  const stage = join(root, "restore-" + randomUUID());
  await copy(saved, stage);
  requireDemo(
    JSON.stringify(files) === JSON.stringify(await manifest(stage)),
    "Snapshot integrity check failed. Existing data preserved.",
  );
  const meta = await read(join(stage, "prepared.json"));
  requireDemo(
    meta.type === "studio-demo-v1",
    "Not a SAT Studio rehearsal snapshot.",
  );
  await verifyLocal(stage, meta);
  const backup = join(root, "backup-" + Date.now());
  await privateDir(backup);
  const credentials = join(root, "credentials.json");
  const old = await info(project),
    previous = await info(credentials);
  requireDemo(!old || old.isDirectory(), "Unexpected demo path.");
  if (old) await rename(project, join(backup, "project"));
  let moved = false;
  try {
    if (previous) {
      await rename(credentials, join(backup, "credentials.json"));
      moved = true;
    }
    await rename(stage, project);
    await write(credentials, await read(join(project, "credentials.json")));
  } catch (error) {
    if (await info(project)) await rename(project, stage);
    if (old) await rename(join(backup, "project"), project);
    if (moved) await rename(join(backup, "credentials.json"), credentials);
    throw error;
  }
  console.log("Restored isolated demo to its prepared state.");
  if (old || previous)
    console.log("Previous private state preserved at", backup);
}
