// Full-store drill for the disposable Redis fixture only. No service URLs,
// user-supplied files or provider credentials cross this boundary.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const digest = (text) => createHash("sha256").update(text).digest("hex");
const rows = ({ values, expirations }) =>
  [...values].map(([key, value]) => [key, value, expirations.get(key) ?? null]);
const encode = (records) => JSON.stringify({ version: 1, records });
const fingerprint = (store) =>
  digest(encode(rows(store).sort(([a], [b]) => a.localeCompare(b, "en"))));

function unpack(text, checksum) {
  assert.ok(digest(text) === checksum, "Damaged recovery file");
  const { version, records } = JSON.parse(text);
  assert.equal(version, 1);
  const values = new Map(),
    expirations = new Map();
  for (const [key, value, expires] of records) {
    assert.ok(!values.has(key) && typeof value === "string");
    values.set(key, value);
    if (expires !== null) expirations.set(key, expires);
  }
  return { values, expirations };
}

// Capture a consistent delta, including deletions and absolute expiration
// times. A read of the source after capture must still match before cutover.
function changes(then, now) {
  const updated = rows(now).filter(
    ([key, value, expires]) =>
      then.values.get(key) !== value ||
      (then.expirations.get(key) ?? null) !== expires,
  );
  const deleted = [...then.values.keys()].filter((key) => !now.values.has(key));
  return { updated, deleted, revision: fingerprint(now) };
}
function reconcile(target, { updated, deleted }) {
  for (const key of deleted) {
    target.values.delete(key);
    target.expirations.delete(key);
  }
  for (const [key, value, expires] of updated) {
    target.values.set(key, value);
    if (expires === null) target.expirations.delete(key);
    else target.expirations.set(key, expires);
  }
}

export async function verifyRecovery({
  request,
  source,
  activate,
  room,
  managed,
  outbound,
  cookieJars,
}) {
  const root = await mkdtemp(join(tmpdir(), "sat-q11-"));
  const file = join(root, "snapshot");
  const read = (user, path, status = 200) => request(path, { user, status });
  const classroom = "/api/classrooms/" + room.id;
  const centerPath = "/api/center/classrooms/" + managed.roomId;
  const proposals = "/api/center/instructor-proposals";
  const family = async () =>
    (await read("guardian-2", "/api/consent-links?kind=parent")).links[0];
  const practices = async () =>
    (await read("peer", "/api/workspace")).data.practices;
  const exams = async () =>
    (await read("student", "/api/exams/history")).records;
  const readClass = async () => (await read("teacher", classroom)).room;
  // R25 compares authenticated identities as well as their effective grants.
  const identities = async () =>
    Promise.all(
      ["student", "teacher", "guardian-2", "managed-center", "admin"].map(
        async (account) => {
          const { id, role } = (await read(account, "/api/auth/me")).user;
          return { id, role };
        },
      ),
    );
  try {
    // Fork before making changes. The rest of the suite keeps its own grants.
    const live = structuredClone(source);
    activate(live);
    const guardian = (await read("guardian-2", "/api/auth/me")).user;
    const proposal = (await read("managed-teacher", proposals)).proposals.find(
      (p) => p.id === managed.roomId,
    );
    await read("managed-center", centerPath);
    assert.equal((await family()).progress.practiceSessions, 0);
    const practice = await practices(),
      history = await exams(),
      course = await readClass();
    assert.ok(
      practice.length &&
        history.some((e) =>
          e.modules.some((m) => m.review.some((q) => q.selected >= 0)),
        ),
    );
    assert.ok(
      course.assignments.length &&
        course.submissions.some((s) => s.teacherRubric),
    );
    const previous = await read("sibling", "/api/workspace");
    const peer = (await read("peer-device", "/api/auth/me")).user;
    const initial = structuredClone(live);
    const snapshot = encode(rows(initial)),
      checksum = digest(snapshot);
    await writeFile(file, snapshot, { mode: 0o600, flag: "wx" });
    const target = previous.data.target === 1490 ? 1500 : 1490;
    await request("/api/workspace", {
      user: "sibling",
      method: "PUT",
      body: {
        expectedRevision: previous.revision,
        data: { ...previous.data, target },
      },
    });
    await request("/api/consent-links", {
      user: "sibling",
      method: "POST",
      body: { kind: "parent", action: "revoke", requesterId: guardian.id },
    });
    await request(proposals, {
      user: "managed-teacher",
      method: "POST",
      body: {
        action: "set-management",
        roomId: managed.roomId,
        enabled: false,
        expectedRevision: proposal.management.revision,
      },
    });
    // A pre-revocation session must not be revived by the backup either.
    cookieJars.set("q11-before", cookieJars.get("peer-device"));
    cookieJars.set("q11-logout", cookieJars.get("peer-device"));
    await request("/api/auth/logout", {
      method: "POST",
      user: "q11-logout",
      expectedAccountId: peer.id,
    });
    const delta = changes(initial, live);
    assert.ok(delta.updated.length >= 3);
    const attempts = outbound();
    const confirmed = await identities();
    assert.deepEqual(
      confirmed.map(({ role }) => role),
      ["student", "instructor", "parent", "center", "admin"],
    );
    const verify = async () => {
      assert.deepEqual(await identities(), confirmed);
      assert.equal((await family()).status, "revoked");
      assert.equal((await family()).progress, undefined);
      await read("managed-center", centerPath, 403);
      await read("managed-teacher", "/api/classrooms/" + managed.roomId);
      await read("managed-student", "/api/classrooms/" + managed.roomId);
      await read("q11-before", "/api/workspace", 401);
      await read("admin", "/api/admin/backups");
      await read("sibling", "/api/admin/backups", 403);
      assert.equal(
        (await read("sibling", "/api/workspace")).data.target,
        target,
      );
      assert.deepEqual(await practices(), practice);
      assert.deepEqual(await exams(), history);
      const current = await readClass();
      assert.deepEqual(current.assignments, course.assignments);
      assert.deepEqual(current.submissions, course.submissions);
    };
    const raw = await readFile(file, "utf8");
    assert.throws(() => unpack(raw.slice(0, -1), checksum), /Damaged/);
    const partial = unpack(raw, checksum);
    reconcile(partial, { ...delta, updated: delta.updated.slice(1) });
    const cutover = (candidate) => {
      if (
        fingerprint(candidate) !== delta.revision ||
        fingerprint(live) !== delta.revision
      )
        throw Error("Recovery revision mismatch");
      activate(candidate);
    };
    assert.throws(() => cutover(partial), /revision mismatch/);
    // An interrupted staging write never reaches the HTTP server.
    assert.equal(fingerprint(live), delta.revision);
    const started = performance.now();
    const recovered = unpack(await readFile(file, "utf8"), checksum);
    reconcile(recovered, delta);
    reconcile(recovered, delta);
    cutover(recovered);
    const restoredCount = recovered.values.size;
    assert.equal(restoredCount, live.values.size);
    await verify();
    const restoredMs = Math.ceil(performance.now() - started);
    // Simulate failed post-cutover health checks. Switch back to the frozen
    // confirmed store, never to the older grant-bearing backup.
    const rollback = performance.now();
    activate(live);
    assert.equal(fingerprint(live), delta.revision);
    await verify();
    const rollbackMs = Math.ceil(performance.now() - rollback);
    assert.deepEqual(outbound(), attempts);
    console.log(
      "PASS Q11 recovery",
      JSON.stringify({
        restoredMs,
        rollbackMs,
        before: initial.values.size,
        restored: restoredCount,
        updates: delta.updated.length,
        deletions: delta.deleted.length,
        practices: practice.length,
        exams: history.length,
        assignments: course.assignments.length,
        submissions: course.submissions.length,
        revoked: 2,
        roles: confirmed.length,
        lost: 0,
        providerRequests: 0,
      }),
    );
  } finally {
    cookieJars.delete("q11-before");
    cookieJars.delete("q11-logout");
    activate(source);
    await rm(root, { recursive: true, force: true });
  }
}
