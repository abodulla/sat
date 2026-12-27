import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  sign,
} from "node:crypto";
import { customFetch } from "openid-client";
import {
  authorize,
  claimAttempt,
  googleProvider,
  googleIdentity,
  googleAccountMatches,
  type GoogleAttempt,
} from "../lib/server/auth/google.ts";
import type { Account } from "../lib/server/auth/accounts.ts";

const env = {
  SAT_PUBLIC_BASE_URL: "https://studio.example.test",
  SAT_GOOGLE_CLIENT_ID: "fixture",
  SAT_GOOGLE_CLIENT_SECRET: "fixture-only",
};
const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const key = {
  ...publicKey.export({ format: "jwk" }),
  kid: "fixture",
  alg: "RS256",
  use: "sig",
};
const encode = (data: unknown) =>
  Buffer.from(JSON.stringify(data)).toString("base64url");

test("Google remains off without complete credentials and an exact HTTPS origin", () => {
  assert.equal(googleProvider({}), null);
  assert.equal(googleProvider({ ...env, SAT_GOOGLE_CLIENT_SECRET: " " }), null);
  assert.equal(googleProvider({ ...env, SAT_GOOGLE_CLIENT_ID: "" }), null);
  for (const bad of [
    "http://public.test",
    "https://user@public.test",
    "https://public.test/redirect",
    "https://public.test?go=away",
  ])
    assert.equal(googleProvider({ ...env, SAT_PUBLIC_BASE_URL: bad }), null);
});

async function fixture(
  overrides: Record<string, unknown> = {},
  badSignature = false,
) {
  const provider = googleProvider(env)!;
  const { attempt, url } = await authorize(provider, null);
  const start = new URL(url);
  assert.equal(start.origin, "https://accounts.google.com");
  assert.equal(
    start.searchParams.get("redirect_uri"),
    env.SAT_PUBLIC_BASE_URL + "/api/auth/google/callback",
  );
  assert.equal(start.searchParams.get("code_challenge_method"), "S256");
  assert.equal(
    start.searchParams.get("code_challenge"),
    createHash("sha256").update(attempt.verifier).digest("base64url"),
  );
  assert.ok(
    !url.includes(attempt.verifier) &&
      !url.includes(env.SAT_GOOGLE_CLIENT_SECRET),
  );
  const now = Math.floor(Date.now() / 1000);
  const payload =
    encode({ alg: "RS256", kid: key.kid }) +
    "." +
    encode({
      iss: "https://accounts.google.com",
      aud: provider.id,
      sub: "same-user",
      exp: now + 300,
      iat: now,
      nonce: attempt.nonce,
      email: "Student@example.test",
      email_verified: true,
      ...overrides,
    });
  const signature = sign("RSA-SHA256", Buffer.from(payload), privateKey);
  if (badSignature) signature[0] ^= 1;
  let jwks = false;
  provider.config[customFetch] = async (url, options) => {
    if (url === "https://www.googleapis.com/oauth2/v3/certs") {
      jwks = true;
      return Response.json({ keys: [key] });
    }
    assert.equal(url, "https://oauth2.googleapis.com/token");
    const form = new URLSearchParams(String(options.body));
    assert.equal(form.get("code_verifier"), attempt.verifier);
    assert.equal(form.get("redirect_uri"), provider.redirect);
    assert.equal(form.get("client_secret"), env.SAT_GOOGLE_CLIENT_SECRET);
    return Response.json({
      token_type: "Bearer",
      access_token: "fixture",
      id_token: payload + "." + signature.toString("base64url"),
    });
  };
  const params = new URLSearchParams({
    state: attempt.state,
    code: "fixture-code",
  });
  return {
    attempt,
    params,
    exchange: () => googleIdentity(provider, attempt, params),
    usedKeys: () => jwks,
  };
}

test("signed Google code flow validates JWKS, issuer, audience, nonce, time, email and signature", async () => {
  const valid = await fixture();
  const result = await valid.exchange();
  assert.equal(result.email, "student@example.test");
  assert.equal(result.subject.length, 64);
  assert.equal(valid.usedKeys(), true);
  for (const claims of [
    { iss: "https://other.test" },
    { aud: "other" },
    { azp: "other" },
    { nonce: "wrong" },
    { exp: 1 },
    { iat: Date.now() },
    { email_verified: false },
    { email_verified: "true" },
    { sub: "" },
  ])
    await assert.rejects((await fixture(claims)).exchange);
  await assert.rejects((await fixture({}, true)).exchange);
  const wrong = await fixture();
  wrong.params.set("state", "wrong");
  await assert.rejects(wrong.exchange);
  const denied = await fixture();
  denied.params.delete("code");
  denied.params.set("error", "access_denied");
  await assert.rejects(denied.exchange);
});

test("the browser attempt is time bounded, state bound and consumed atomically", async () => {
  const { attempt, params } = await fixture();
  const handle = randomBytes(32).toString("base64url");
  let saved: GoogleAttempt | null = { ...attempt, expires: 0 };
  const store = {
    async get<T>() {
      return saved as T | null;
    },
    async compareAndSet(_key: string, expected: unknown) {
      if (saved !== expected) return false;
      saved = null;
      return true;
    },
  };
  assert.equal(await claimAttempt(store, handle, params), null);
  saved = attempt;
  assert.equal(await claimAttempt(store, "", params), null);
  assert.equal(
    await claimAttempt(store, handle, new URLSearchParams({ state: "wrong" })),
    null,
  );
  const both = await Promise.all([
    claimAttempt(store, handle, params),
    claimAttempt(store, handle, params),
  ]);
  assert.equal(both.filter(Boolean).length, 1);
});

test("matching emails never auto-link and a link requires the original verified account, session and password generation", async () => {
  const identity = await (await fixture()).exchange();
  const account: Account = {
    id: "one",
    name: "Learner",
    role: "student",
    passwordHash: "unused",
    createdAt: "2026-01-01",
    email: identity.email,
    emailVerifiedAt: "2026-01-02",
  };
  const proof = { accountId: "one", version: 0, sessionHash: "browser" };
  assert.equal(googleAccountMatches(account, identity, null, null), false);
  assert.equal(googleAccountMatches(account, identity, proof, proof), true);
  for (const session of [
    null,
    { ...proof, accountId: "two" },
    { ...proof, version: 1 },
    { ...proof, sessionHash: "other" },
  ])
    assert.equal(
      googleAccountMatches(account, identity, proof, session),
      false,
    );
  for (const changed of [
    { email: "other@example.test" },
    { sessionVersion: 1 },
    { emailVerifiedAt: undefined },
    { emailVerificationRequired: true },
    { googleSubject: "other" },
  ])
    assert.equal(
      googleAccountMatches({ ...account, ...changed }, identity, proof, proof),
      false,
    );
  const linked = { ...account, googleSubject: identity.subject };
  for (const state of [{ suspended: true }, { deletedAt: "2026-01-03" }]) {
    assert.equal(googleAccountMatches({ ...account, ...state }, identity, proof, proof), false);
    assert.equal(googleAccountMatches({ ...linked, ...state }, identity, null, null), false);
  }
  assert.equal(googleAccountMatches(linked, identity, null, null), true);
  assert.equal(googleAccountMatches(linked, identity, null, proof), false);
  assert.equal(
    googleAccountMatches(
      linked,
      { ...identity, subject: "different" },
      null,
      null,
    ),
    false,
  );
});
