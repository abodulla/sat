import assert from "node:assert/strict";
import test from "node:test";
import {
  availableWorkspaceModes,
  defaultWorkspaceExperience,
  dynamicWorkspaceEnabled,
  effectiveWorkspaceExperience,
} from "../lib/domain/workspace-experience.ts";
import type { Account } from "../lib/server/auth/accounts.ts";
import { ApplicationError } from "../lib/server/errors.ts";
import type { KeyValueStore } from "../lib/server/storage/types.ts";
import { saveWorkspaceExperience } from "../lib/server/workspace-experience-store.ts";

const student: Account = {
  id: "account-1",
  email: "student@example.test",
  name: "Student",
  passwordHash: "private-hash",
  createdAt: "2026-12-09T12:00:00Z",
  role: "student",
  sessionVersion: 3,
};
const selection = {
  workspaceExperience: "dynamic",
  expectedWorkspaceExperience: "ai",
};
const resolveRole = async (account: Account) => account.role ?? "student";

function fixture(
  competingEdit?: (account: Account) => Account,
  initial = student,
) {
  let account = structuredClone(initial);
  let writeCount = 0;
  const store: Pick<KeyValueStore, "get" | "compareAndSet"> = {
    async get<T>(key: string) {
      assert.equal(key, `user:${student.id}`);
      return structuredClone(account) as T;
    },
    async compareAndSet(key, previous, next) {
      assert.equal(key, `user:${student.id}`);
      if (writeCount++ === 0 && competingEdit) account = competingEdit(account);
      if (JSON.stringify(previous) !== JSON.stringify(account)) return false;
      account = structuredClone(next as Account);
      return true;
    },
  };
  return {
    store,
    snapshot: () => structuredClone(account),
    writes: () => writeCount,
  };
}

test("only explicit true enables Dynamic and availability never grants access", () => {
  const enabled = process.env.NEXT_PUBLIC_ENABLE_DYNAMIC_WORKSPACE === "true";
  assert.equal(dynamicWorkspaceEnabled, enabled);
  assert.deepEqual(availableWorkspaceModes, enabled ? ["ai", "dynamic"] : ["ai"]);
  for (const saved of [undefined, "", "other", "ai", "dynamic"]) {
    assert.equal(effectiveWorkspaceExperience(saved), enabled && saved === "dynamic" ? "dynamic" : "ai");
    assert.equal(effectiveWorkspaceExperience(saved, { ai: true, dynamic: false }), "ai");
    assert.equal(effectiveWorkspaceExperience(saved, { ai: false, dynamic: true }), enabled ? "dynamic" : null);
    assert.equal(effectiveWorkspaceExperience(saved, { ai: false, dynamic: false }), null);
  }
  assert.equal(defaultWorkspaceExperience("dynamic"), "dynamic");
});

if (!dynamicWorkspaceEnabled) test("returning accounts cannot activate or erase dormant preferences", async () => {
  for (const role of ["student", "instructor", "parent", "center", "admin"] as const) {
    const account: Account = { ...student, role, workspaceExperience: "dynamic",
      roleExperiences: { instructor: "dynamic", parent: "dynamic", center: "dynamic", admin: "dynamic" } };
    const f = fixture(undefined, account);
    for (const [request, status] of [
      [selection, 403],
      [{ ...selection, expectedWorkspaceExperience: "dynamic" }, 403],
      [{ workspaceExperience: "ai", expectedWorkspaceExperience: "ai" }, 409],
      [{ workspaceExperience: "ai", expectedWorkspaceExperience: "dynamic" }, 403],
      [{ ...selection, id: "forged" }, 400],
    ] as const) {
      await assert.rejects(saveWorkspaceExperience(f.store, account, request, resolveRole, role),
        (e) => e instanceof ApplicationError && e.status === status);
    }
    assert.deepEqual(f.snapshot(), account);
    assert.equal(f.writes(), 0);
  }
});

if (dynamicWorkspaceEnabled) test("existing students default to AI and a successful switch can be retried safely", async () => {
  const f = fixture();
  assert.equal(defaultWorkspaceExperience(undefined), "ai");
  assert.equal(defaultWorkspaceExperience("dark"), "ai");
  assert.equal(defaultWorkspaceExperience("dynamic"), "dynamic");
  assert.equal(
    await saveWorkspaceExperience(f.store, student, selection, resolveRole),
    "dynamic",
  );
  assert.deepEqual(f.snapshot(), {
    ...student,
    workspaceExperience: "dynamic",
  });
  assert.equal(
    await saveWorkspaceExperience(f.store, student, selection, resolveRole),
    "dynamic",
  );
  assert.equal(f.writes(), 1);
  assert.equal(
    await saveWorkspaceExperience(
      f.store,
      student,
      {
        workspaceExperience: "ai",
        expectedWorkspaceExperience: "dynamic",
      },
      resolveRole,
    ),
    "ai",
  );
  assert.deepEqual(f.snapshot(), { ...student, workspaceExperience: "ai" });
});

if (dynamicWorkspaceEnabled) test("switching merges into the latest account without overwriting concurrent profile changes", async () => {
  const f = fixture((account) => ({
    ...account,
    name: "Updated concurrently",
  }));
  await saveWorkspaceExperience(f.store, student, selection, resolveRole);
  assert.deepEqual(f.snapshot(), {
    ...student,
    name: "Updated concurrently",
    workspaceExperience: "dynamic",
  });
  assert.equal(f.writes(), 2);
});

test("switching rejects extra fields, stale account sessions, and concurrent role changes", async () => {
  const invalid = fixture();
  await assert.rejects(
    saveWorkspaceExperience(
      invalid.store,
      student,
      { ...selection, role: "admin" },
      resolveRole,
    ),
    (error) => error instanceof ApplicationError && error.status === 400,
  );
  await assert.rejects(
    saveWorkspaceExperience(
      invalid.store,
      student,
      { workspaceExperience: "dynamic" },
      resolveRole,
    ),
    (error) => error instanceof ApplicationError && error.status === 400,
  );
  assert.equal(invalid.writes(), 0);

  if (!dynamicWorkspaceEnabled) {
    const revoked = fixture(undefined, { ...student, sessionVersion: 4 });
    await assert.rejects(saveWorkspaceExperience(revoked.store, student, selection, resolveRole),
      (error) => error instanceof ApplicationError && error.status === 401);
    const changed = fixture(undefined, { ...student, role: "instructor" });
    await assert.rejects(saveWorkspaceExperience(changed.store, student, selection, resolveRole),
      (error) => error instanceof ApplicationError && error.status === 403);
    assert.equal(revoked.writes() + changed.writes(), 0);
    return;
  }
  const reset = fixture((account) => ({ ...account, sessionVersion: 4 }));
  await assert.rejects(
    saveWorkspaceExperience(reset.store, student, selection, resolveRole),
    (error) => error instanceof ApplicationError && error.status === 401,
  );
  assert.equal(reset.snapshot().workspaceExperience, undefined);

  const promoted = fixture((account) => ({ ...account, role: "instructor" }));
  await assert.rejects(
    saveWorkspaceExperience(promoted.store, student, selection, resolveRole),
    (error) => error instanceof ApplicationError && error.status === 403,
  );
  assert.equal(promoted.snapshot().workspaceExperience, undefined);
});

if (dynamicWorkspaceEnabled) test("role layouts preserve other workspaces and reject a role change during a conditional save", async () => {
  const instructor: Account = {
    ...student,
    role: "instructor",
    workspaceExperience: "ai",
    roleExperiences: { parent: "dynamic" },
  };
  const f = fixture(undefined, instructor);
  assert.equal(
    await saveWorkspaceExperience(
      f.store,
      instructor,
      selection,
      resolveRole,
      "instructor",
    ),
    "dynamic",
  );
  assert.deepEqual(f.snapshot(), {
    ...instructor,
    roleExperiences: { parent: "dynamic", instructor: "dynamic" },
  });
  const stale = fixture(
    (account) => ({ ...account, role: "parent" }),
    instructor,
  );
  await assert.rejects(
    saveWorkspaceExperience(
      stale.store,
      instructor,
      selection,
      resolveRole,
      "instructor",
    ),
    (e) => e instanceof ApplicationError && e.status === 403,
  );
  assert.deepEqual(
    stale.snapshot().roleExperiences,
    instructor.roleExperiences,
  );
});
