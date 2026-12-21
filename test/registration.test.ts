import test from "node:test";
import assert from "node:assert/strict";
import { persistRegistration } from "../lib/server/auth/registration.ts";
import type { Account } from "../lib/server/auth/accounts.ts";
import type { KeyValueStore } from "../lib/server/storage/types.ts";

const emailKey = "email:fixture-address-hash";
const pendingAccount = (id: string): Account => ({
  id,
  email: "student@example.test",
  name: "Test student",
  passwordHash: "fixture-password-hash:" + id,
  createdAt: "2026-12-05T12:00:00.000Z",
  role: "student",
  preferredExam: "sat",
  emailVerificationRequired: true,
});

function fixture() {
  const values = new Map<string, unknown>();
  const writes: string[] = [];
  let fault: { key: string; afterCommit: boolean } | undefined;
  const store: Pick<KeyValueStore, "get" | "setIfAbsent"> = {
    async get<T>(key: string): Promise<T | null> {
      return values.has(key) ? (structuredClone(values.get(key)) as T) : null;
    },
    async setIfAbsent(key, value) {
      writes.push(key);
      const failure = fault?.key === key ? fault : undefined;
      if (failure) fault = undefined;
      if (failure && !failure.afterCommit)
        throw new Error("Injected storage failure.");
      if (values.has(key)) return false;
      values.set(key, structuredClone(value));
      if (failure) throw new Error("Injected lost write response.");
      return true;
    },
  };
  return {
    store,
    values,
    writes,
    fail(key: string, afterCommit = false) {
      fault = { key, afterCommit };
    },
  };
}

test("a failed account write leaves the email available for a fresh registration", async () => {
  const f = fixture();
  const first = pendingAccount("first");
  f.fail("user:first");
  await assert.rejects(
    () => persistRegistration(f.store, emailKey, first),
    /storage failure/,
  );
  assert.equal(f.values.has(emailKey), false);
  assert.equal(f.values.has("user:first"), false);
  const retry = pendingAccount("retry");
  assert.equal(await persistRegistration(f.store, emailKey, retry), true);
  assert.equal(f.values.get(emailKey), retry.id);
  assert.deepEqual(f.values.get("user:retry"), retry);
});

test("registration recovers account and email writes whose success response was lost", async () => {
  for (const key of ["user:pending", emailKey]) {
    const f = fixture();
    const account = pendingAccount("pending");
    f.fail(key, true);
    assert.equal(await persistRegistration(f.store, emailKey, account), true);
    assert.equal(f.values.get(emailKey), account.id);
    assert.deepEqual(f.values.get("user:pending"), account);
    assert.deepEqual(f.writes, ["user:pending", emailKey]);
  }
});

test("an interrupted email claim remains retryable without deleting pending or existing records", async () => {
  const f = fixture();
  const first = pendingAccount("first");
  f.fail(emailKey);
  await assert.rejects(
    () => persistRegistration(f.store, emailKey, first),
    /storage failure/,
  );
  assert.equal(f.values.has(emailKey), false);
  assert.deepEqual(f.values.get("user:first"), first);
  const retry = pendingAccount("retry");
  assert.equal(await persistRegistration(f.store, emailKey, retry), true);
  assert.equal(f.values.get(emailKey), retry.id);
  assert.deepEqual(f.values.get("user:first"), first);
});

test("concurrent registrations publish exactly one complete account for an email", async () => {
  const f = fixture();
  const first = pendingAccount("first"),
    second = pendingAccount("second");
  const results = await Promise.all([
    persistRegistration(f.store, emailKey, first),
    persistRegistration(f.store, emailKey, second),
  ]);
  assert.equal(results.filter(Boolean).length, 1);
  const winner = results[0] ? first : second;
  assert.equal(f.values.get(emailKey), winner.id);
  assert.deepEqual(f.values.get("user:" + winner.id), winner);
  assert.equal(f.values.has("session:" + first.id), false);
  assert.equal(f.values.has("session:" + second.id), false);
});

test("existing accounts and legacy incomplete email mappings are never reassigned", async () => {
  for (const hasAccount of [true, false]) {
    const f = fixture();
    const existing = pendingAccount("existing");
    f.values.set(emailKey, existing.id);
    if (hasAccount) f.values.set("user:existing", existing);
    const before = structuredClone(f.values);
    assert.equal(
      await persistRegistration(f.store, emailKey, pendingAccount("new")),
      false,
    );
    assert.deepEqual(f.values, before);
    assert.deepEqual(f.writes, []);
  }
});

test("an account-ID collision cannot replace the stored account or claim its email", async () => {
  const f = fixture();
  const existing = {
    ...pendingAccount("same-id"),
    email: "other@example.test",
  };
  f.values.set("user:same-id", existing);
  await assert.rejects(
    () => persistRegistration(f.store, emailKey, pendingAccount("same-id")),
    /could not be created safely/,
  );
  assert.deepEqual(f.values.get("user:same-id"), existing);
  assert.equal(f.values.has(emailKey), false);
});

test("an unavailable read-back never turns an unresolved write failure into success", async () => {
  const f = fixture();
  f.fail("user:pending");
  const store: Pick<KeyValueStore, "get" | "setIfAbsent"> = {
    ...f.store,
    async get<T>(key: string) {
      if (key.startsWith("user:")) throw new Error("Read-back unavailable.");
      return f.store.get<T>(key);
    },
  };
  await assert.rejects(
    () => persistRegistration(store, emailKey, pendingAccount("pending")),
    /Injected storage failure/,
  );
  assert.equal(f.values.has(emailKey), false);
});
