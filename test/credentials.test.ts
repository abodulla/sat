import test from "node:test";
import assert from "node:assert/strict";
import {
  makePasswordHash,
  checkPassword,
  hashToken,
} from "../lib/server/auth/credentials.ts";

test("password hashes stay compatible with the existing salt:digest account format", () => {
  const password = "example-password-for-test";
  const first = makePasswordHash(password),
    second = makePasswordHash(password);
  assert.match(first, /^[a-f0-9]{32}:[a-f0-9]{128}$/);
  assert.notEqual(first, second);
  assert.equal(checkPassword(password, first), true);
  assert.equal(checkPassword("wrong-password", first), false);
  assert.equal(checkPassword(password, "invalid-hash"), false);
  assert.equal(checkPassword(password, first.slice(0, -2)), false);
  assert.equal(
    hashToken("existing-session"),
    "3f1949198187f577e8df4af00cba78e59972cafff7fdb6f8ca97c7b5ca477822",
  );
});

