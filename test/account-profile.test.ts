import test from "node:test";
import assert from "node:assert/strict";
import {
  AccountProfileError,
  validAccountName,
} from "../lib/domain/account-profile.ts";
import { updateAccountProfile } from "../lib/server/account-profile-store.ts";
import type { Account } from "../lib/server/auth/accounts.ts";
import type { KeyValueStore } from "../lib/server/storage/types.ts";

const account = (role: Account["role"] = "student"): Account => ({
  id: "account-1",
  email: "profile@example.test",
  name: "Original name",
  createdAt: "2026-12-05T12:00:00Z",
  passwordHash: "private-hash",
  role,
  preferredExam: "sat",
  sessionVersion: 4,
  adminGrantNonce: "protected-admin-grant",
  emailVerificationRequired: true,
  emailVerifiedAt: "2026-12-05T12:01:00Z",
  requestedAccessRole: "instructor",
});
function fixture(initial: Account | null) {
  let current = structuredClone(initial);
  let onWrite: (() => void) | undefined;
  let writes = 0;
  const store: Pick<KeyValueStore, "get" | "compareAndSet"> = {
    async get<T>(key: string): Promise<T | null> {
      assert.equal(key, "user:account-1");
      return structuredClone(current) as T | null;
    },
    async compareAndSet(key, previous, next) {
      assert.equal(key, "user:account-1");
      writes++;
      onWrite?.();
      onWrite = undefined;
      if (JSON.stringify(current) !== JSON.stringify(previous)) return false;
      current = structuredClone(next as Account);
      return true;
    },
  };
  return {
    store,
    snapshot: () => structuredClone(current),
    writes: () => writes,
    race: (change: (value: Account) => Account) => {
      onWrite = () => {
        current = change(current!);
      };
    },
  };
}

test("every account role can rename itself while all credentials, permissions, and verification fields remain intact", async () => {
  for (const role of [
    "student",
    "instructor",
    "parent",
    "center",
    "admin",
  ] as const) {
    const original = account(role),
      f = fixture(original);
    const result = await updateAccountProfile(f.store, original, {
      name: "  Updated name  ",
      expectedName: original.name,
    });
    assert.deepEqual(result, { ...original, name: "Updated name" });
    assert.deepEqual(f.snapshot(), result);
    assert.equal(f.writes(), 1);
    assert.deepEqual(
      await updateAccountProfile(f.store, original, {
        name: "Updated name",
        expectedName: original.name,
      }),
      result,
    );
    assert.equal(
      f.writes(),
      1,
      "A lost success response can be retried without another write.",
    );
  }
});

test("concurrent unrelated account changes are preserved by the name-only compare-and-set", async () => {
  const original = account(),
    f = fixture(original);
  f.race((current) => ({
    ...current,
    role: "instructor",
    emailVerifiedAt: "2026-12-06T10:00:00Z",
  }));
  const result = await updateAccountProfile(f.store, original, {
    name: "New display name",
    expectedName: original.name,
  });
  assert.equal(result.name, "New display name");
  assert.equal(result.role, "instructor");
  assert.equal(result.emailVerifiedAt, "2026-12-06T10:00:00Z");
  assert.equal(result.passwordHash, original.passwordHash);
  assert.equal(f.writes(), 2);
});

test("a competing rename returns a conflict and a password reset invalidates the in-flight profile edit", async () => {
  for (const [change, status] of [
    [
      (current: Account) => ({ ...current, name: "Changed on another device" }),
      409,
    ],
    [
      (current: Account) => ({
        ...current,
        passwordHash: "new-hash",
        sessionVersion: 5,
      }),
      401,
    ],
  ] as const) {
    const original = account(),
      f = fixture(original);
    f.race(change);
    await assert.rejects(
      () =>
        updateAccountProfile(f.store, original, {
          name: "My draft",
          expectedName: original.name,
        }),
      (error: unknown) =>
        error instanceof AccountProfileError && error.status === status,
    );
    assert.deepEqual(f.snapshot(), change(original));
  }
});

test("profile input rejects role, identity, and credential fields, invalid names, and missing version preconditions", async () => {
  const original = account(),
    f = fixture(original);
  for (const extra of [
    { role: "admin" },
    { id: "another-account" },
    { email: "other@example.test" },
    { passwordHash: "x" },
  ]) {
    await assert.rejects(
      () =>
        updateAccountProfile(f.store, original, {
          name: "New name",
          expectedName: original.name,
          ...extra,
        }),
      /Only your display name/,
    );
  }
  for (const name of ["", "X", "x".repeat(61), "Name\nSecond", 42, null]) {
    assert.equal(validAccountName(name), false);
    await assert.rejects(
      () =>
        updateAccountProfile(f.store, original, {
          name,
          expectedName: original.name,
        }),
      /2–60 characters/,
    );
  }
  await assert.rejects(
    () => updateAccountProfile(f.store, original, { name: "New name" }),
    /Load your current account name/,
  );
  assert.equal(validAccountName("عبد الله"), true);
  assert.deepEqual(f.snapshot(), original);
  assert.equal(f.writes(), 0);
});

test("deleted accounts and repeated CAS conflicts never fall back to unconditional writes", async () => {
  const original = account();
  await assert.rejects(
    () =>
      updateAccountProfile(fixture(null).store, original, {
        name: "New name",
        expectedName: original.name,
      }),
    (error: unknown) =>
      error instanceof AccountProfileError && error.status === 401,
  );
  let writes = 0;
  const store: Pick<KeyValueStore, "get" | "compareAndSet"> = {
    async get<T>() {
      return structuredClone(original) as T;
    },
    async compareAndSet() {
      writes++;
      return false;
    },
  };
  await assert.rejects(
    () =>
      updateAccountProfile(store, original, {
        name: "New name",
        expectedName: original.name,
      }),
    (error: unknown) =>
      error instanceof AccountProfileError && error.status === 409,
  );
  assert.equal(writes, 8);
});
