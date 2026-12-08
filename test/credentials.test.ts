import test from "node:test";
import assert from "node:assert/strict";
import { scryptSync } from "node:crypto";
import {
  makePasswordHash,
  checkPassword,
  hashToken,
} from "../lib/server/auth/credentials.ts";

test("password hashes stay compatible with the existing salt:digest account format", async () => {
  const password = "example-password-for-test";
  const [first, second] = await Promise.all([
    makePasswordHash(password),
    makePasswordHash(password),
  ]);
  assert.match(first, /^[a-f0-9]{32}:[a-f0-9]{128}$/);
  assert.notEqual(first, second);
  assert.equal(await checkPassword(password, first), true);
  const oldSalt = "legacy-salt";
  const oldHash = oldSalt + ":" + scryptSync(password, oldSalt, 64).toString("hex");
  assert.equal(await checkPassword(password, oldHash), true);
  assert.equal(await checkPassword("wrong-password", first), false);
  assert.equal(await checkPassword(password, "invalid-hash"), false);
  assert.equal(await checkPassword(password, first.slice(0, -2)), false);
  assert.equal(
    hashToken("existing-session"),
    "3f1949198187f577e8df4af00cba78e59972cafff7fdb6f8ca97c7b5ca477822",
  );
});

