import test from "node:test";
import assert from "node:assert/strict";
import {
  cloudStorageCredentials,
  hostedEnvironmentMarkers,
  emailDeliveryMode,
  emailRequestContext,
  EmailConfigurationError,
  resolveEmailConfiguration,
  type EmailRequestContext,
} from "../lib/server/auth/email-policy.ts";
import { sendConfiguredEmail } from "../lib/server/auth/email-transport.ts";
import { configuredMailbox } from "../lib/server/auth/configured-mailbox.ts";

const local = { NODE_ENV: "development" };
const context: EmailRequestContext = {
  url: "http://localhost:3147/api/auth/register",
  host: "localhost:3147",
  origin: "http://localhost:3147",
  forwardedHost: "localhost:3147",
  forwardedProto: "http",
  forwardedPort: "3147",
  forwardedFor: "::1",
};
const configured = {
  NODE_ENV: "production",
  RESEND_API_KEY: "fixture-key",
  SAT_RESET_EMAIL_FROM: "sender@example.test",
  SAT_PUBLIC_BASE_URL: "https://studio.example.test",
};

test("support and delivery-test configuration accept one bare mailbox", () => {
  assert.equal(configuredMailbox(" support+sat@example.test "),"support+sat@example.test");
  for (const address of [undefined,"","Support <support@example.test>",
    "support@example.test,student@example.test","support@example.test?bcc=other@example.test",
    "support@example.test\nBcc: other@example.test","support%0a@example.test"])
    assert.equal(configuredMailbox(address),null);
});

test("credential-free local-file development uses the exact loopback origin and custom port", () => {
  assert.deepEqual(
    resolveEmailConfiguration(local, "local-file-dev", context),
    {
      delivery: "local-outbox",
      origin: "http://localhost:3147",
      from: "SAT Studio local development <local@example.test>",
    },
  );
  assert.equal(
    emailDeliveryMode(local, "local-file-dev", context),
    "local-outbox",
  );
  assert.equal(
    resolveEmailConfiguration(local, "local-file-dev", {
      ...context,
      url: "http://127.0.0.1:3147/api/auth/me",
      origin: null,
    }).origin,
    "http://localhost:3147",
    "Next's normalized listening hostname may be another literal loopback alias.",
  );
  for (const host of ["localhost", "127.0.0.1:4567", "[::1]:4567"]) {
    const value = resolveEmailConfiguration(local, "local-file-dev", {
      url: `http://${host}/api/auth/me`,
      host,
    });
    assert.equal(value.origin, `http://${host}`);
  }
});

test("configured local base URL must remain loopback and match the actual browser origin", () => {
  assert.equal(
    resolveEmailConfiguration(
      { ...local, SAT_PUBLIC_BASE_URL: "http://localhost:3147/" },
      "local-file-dev",
      context,
    ).delivery,
    "local-outbox",
  );
  for (const base of [
    "https://studio.example.test",
    "http://localhost:3000",
    "http://127.0.0.1:3147",
    "http://localhost:3147/path",
    "http://localhost:3147/?token=secret",
    "http://localhost:3147/#secret",
    "http://127.1:3147",
    "http://localhost.attacker.test:3147",
  ]) {
    assert.throws(
      () =>
        resolveEmailConfiguration(
          { ...local, SAT_PUBLIC_BASE_URL: base },
          "local-file-dev",
          context,
        ),
      EmailConfigurationError,
    );
  }
});

test("every hosted marker and every partial cloud credential disables local mail", () => {
  for (const name of [
    ...hostedEnvironmentMarkers,
    ...cloudStorageCredentials,
  ]) {
    assert.equal(
      emailDeliveryMode(
        { ...local, [name]: "fixture-present" },
        "local-file-dev",
        context,
      ),
      "unavailable",
      name,
    );
  }
  for (const environment of [
    {},
    { NODE_ENV: "production" },
    { NODE_ENV: "test" },
    { ...local, SAT_DEV_LOCAL_STORAGE: "0" },
  ])
    assert.equal(
      emailDeliveryMode(environment, "local-file-dev", context),
      "unavailable",
    );
  for (const storage of ["redis", "private-blob", "not-configured"])
    assert.equal(emailDeliveryMode(local, storage, context), "unavailable");
  assert.equal(emailDeliveryMode(local, "local-file-dev"), "unavailable");
});

test("partial mail credentials fail without choosing a local fallback", () => {
  for (const extra of [
    { RESEND_API_KEY: "fixture-key" },
    { SAT_RESET_EMAIL_FROM: "sender@example.test" },
    {
      RESEND_API_KEY: "fixture-key",
      SAT_RESET_EMAIL_FROM: "sender@example.test",
    },
    { SAT_EMAIL_TEST_MODE: "isolated-http-fixture" },
    { SAT_EMAIL_FIXTURE_URL: "http://127.0.0.1:1234/emails" },
  ])
    assert.equal(
      emailDeliveryMode({ ...local, ...extra }, "local-file-dev", context),
      "unavailable",
    );
});

test("request URL, Host, Origin, and all proxy hints must describe direct loopback routing", () => {
  const unsafe: Partial<EmailRequestContext>[] = [
    { url: "https://studio.example.test/api/auth/register" },
    { url: "http://localhost:80/api/auth/register" },
    { url: "http://user:password@localhost:3147/api/auth/register" },
    { host: "studio.example.test" },
    { host: "localhost:3148" },
    { host: "127.1:3147" },
    { host: "localhost:3147@studio.example.test" },
    { host: "localhost:3147/path" },
    { origin: "null" },
    { origin: "https://localhost:3147" },
    { origin: "http://127.0.0.1:3147" },
    { origin: "http://localhost:3147/path" },
    { origin: "http://localhost:3147?secret=value" },
    { forwarded: "for=127.0.0.1;host=localhost:3147;proto=http" },
    { forwardedHost: "studio.example.test" },
    { forwardedHost: "localhost:3147, localhost:3147" },
    { forwardedProto: "https" },
    { forwardedProto: "http, http" },
    { forwardedPort: "3148" },
    { forwardedFor: "203.0.113.10" },
    { forwardedFor: "127.0.0.1, 127.0.0.1" },
    { realIp: "192.168.1.10" },
  ];
  for (const override of unsafe)
    assert.equal(
      emailDeliveryMode(local, "local-file-dev", { ...context, ...override }),
      "unavailable",
      JSON.stringify(override),
    );
  for (const address of [
    "127.0.0.1",
    "::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
  ])
    assert.equal(
      emailDeliveryMode(local, "local-file-dev", {
        ...context,
        forwardedFor: address,
        realIp: address,
      }),
      "local-outbox",
    );
});

test("request adapter includes every relevant header without reading body data", () => {
  const headers = new Headers({
    host: "localhost:3147",
    origin: "http://localhost:3147",
    "x-forwarded-for": "127.0.0.1",
  });
  assert.deepEqual(emailRequestContext({ url: context.url, headers }), {
    url: context.url,
    host: "localhost:3147",
    origin: "http://localhost:3147",
    forwarded: null,
    forwardedHost: null,
    forwardedProto: null,
    forwardedPort: null,
    forwardedFor: "127.0.0.1",
    realIp: null,
  });
});

test("configured Resend remains the provider in local and hosted environments", () => {
  for (const environment of [
    configured,
    { ...configured, NODE_ENV: "development" },
    { ...configured, VERCEL: "1" },
  ]) {
    const provider = resolveEmailConfiguration(
      environment,
      "local-file-dev",
      context,
    );
    assert.equal(provider.delivery, "resend");
    assert.equal(provider.origin, "https://studio.example.test");
    if (provider.delivery === "resend")
      assert.equal(provider.endpoint, "https://api.resend.com/emails");
  }
  for (const environment of [
    { ...configured, SAT_PUBLIC_BASE_URL: "http://localhost:3147" },
    {
      ...configured,
      NODE_ENV: "development",
      VERCEL: "1",
      SAT_PUBLIC_BASE_URL: "http://localhost:3147",
    },
    {
      ...configured,
      SAT_PUBLIC_BASE_URL: "https://user:secret@studio.example.test",
    },
  ])
    assert.equal(
      emailDeliveryMode(environment, "redis", context),
      "unavailable",
    );
});

test("isolated HTTP fixture is explicit, loopback-only, and forbidden on hosted runtimes", () => {
  const environment = {
    ...configured,
    SAT_PUBLIC_BASE_URL: "http://127.0.0.1:3147",
    SAT_EMAIL_TEST_MODE: "isolated-http-fixture",
    SAT_EMAIL_FIXTURE_URL: "http://127.0.0.1:3148/emails",
  };
  const provider = resolveEmailConfiguration(environment, "redis");
  assert.equal(provider.delivery, "resend");
  if (provider.delivery === "resend")
    assert.equal(provider.apiKey, "isolated-email-fixture-only");
  for (const override of [
    { VERCEL: "1" },
    { SAT_EMAIL_FIXTURE_URL: "" },
    { SAT_EMAIL_FIXTURE_URL: "http://localhost:3148/emails" },
    { SAT_EMAIL_FIXTURE_URL: "http://127.0.0.1:3148/emails?secret=1" },
    { SAT_EMAIL_FIXTURE_URL: "https://studio.example.test/emails" },
  ])
    assert.equal(
      emailDeliveryMode({ ...environment, ...override }, "redis"),
      "unavailable",
    );
});

const message = {
  to: "local@example.test",
  subject: "Fixture",
  text: "Private fixture token",
  html: "<p>Fixture</p>",
};

test("local transport never calls HTTP and propagates mailbox write failure", async () => {
  const provider = resolveEmailConfiguration(local, "local-file-dev", context);
  let stored = 0;
  let requested = 0;
  await sendConfiguredEmail(provider, message, "verification", {
    fetcher: async () => {
      requested++;
      throw new Error("HTTP forbidden");
    },
    writeLocal: async (_from, sent, purpose) => {
      stored++;
      assert.equal(sent, message);
      assert.equal(purpose, "verification");
    },
  });
  assert.equal(stored, 1);
  assert.equal(requested, 0);
  await assert.rejects(
    () =>
      sendConfiguredEmail(provider, message, "password-reset", {
        fetcher: async () => {
          requested++;
          throw new Error("HTTP forbidden");
        },
        writeLocal: async () => {
          throw new Error("Mailbox fault");
        },
      }),
    /Mailbox fault/,
  );
  assert.equal(requested, 0);
});

test("configured provider failures cannot create a local success", async () => {
  const provider = resolveEmailConfiguration(configured, "redis");
  let stored = 0;
  await assert.rejects(
    () =>
      sendConfiguredEmail(provider, message, "verification", {
        fetcher: async () =>
          Response.json({ name: "invalid_api_key" }, { status: 401 }),
        warn: () => {},
        writeLocal: async () => {
          stored++;
        },
      }),
    /Email delivery failed/,
  );
  assert.equal(stored, 0);
});

test("local transport cannot silently claim an invitation email was sent", async () => {
  const provider = resolveEmailConfiguration(local, "local-file-dev", context);
  let stored = 0;
  await assert.rejects(
    () =>
      sendConfiguredEmail(provider, message, "invitation", {
        writeLocal: async () => {
          stored++;
        },
      }),
    /Email delivery failed/,
  );
  assert.equal(stored, 0);
});
