import test from "node:test";
import assert from "node:assert/strict";
import {
  deliverEmail,
  EmailDeliveryError,
  type EmailPurpose,
} from "../lib/server/auth/email-delivery.ts";

const provider = {
  apiKey: "fixture-secret-key",
  from: "sender@example.test",
  endpoint: "https://email.example.test/send",
};
const message = {
  to: "student@example.test",
  subject: "Test verification",
  text: "Private one-time link: https://studio.example.test/#token=fixture-secret-token",
  html: "<p>Private fixture message</p>",
};

test("transactional mail keeps the provider payload and does not log successful messages", async () => {
  const logged: unknown[] = [];
  await deliverEmail(provider, message, "verification", {
    fetcher: async (url, init) => {
      assert.equal(url, provider.endpoint);
      assert.equal(init?.method, "POST");
      assert.equal(init?.cache, "no-store");
      assert.ok(init?.signal);
      assert.equal(
        new Headers(init?.headers).get("authorization"),
        "Bearer " + provider.apiKey,
      );
      assert.deepEqual(JSON.parse(String(init?.body)), {
        from: provider.from,
        ...message,
        to: [message.to],
      });
      return Response.json({ id: "message-id" }, { status: 202 });
    },
    warn: (...args) => {
      logged.push(args);
    },
  });
  assert.deepEqual(logged, []);
});

test("verification, reset and invitation failures share safe provider diagnostics", async () => {
  for (const purpose of [
    "verification",
    "password-reset",
    "invitation",
  ] satisfies EmailPurpose[]) {
    const logged: unknown[][] = [];
    await assert.rejects(
      () =>
        deliverEmail(provider, message, purpose, {
          fetcher: async () =>
            Response.json(
              {
                name: "invalid_api_key",
                message: `${provider.apiKey} ${message.to} ${message.text}`,
              },
              { status: 401 },
            ),
          warn: (...args) => {
            logged.push(args);
          },
        }),
      EmailDeliveryError,
    );
    assert.deepEqual(logged, [
      [
        "Transactional email delivery failed.",
        {
          purpose,
          providerStatus: 401,
          providerErrorType: "invalid_api_key",
        },
      ],
    ]);
    const output = JSON.stringify(logged);
    for (const privateValue of [
      provider.apiKey,
      message.to,
      "fixture-secret-token",
    ])
      assert.equal(output.includes(privateValue), false);
  }
});

test("unknown provider names and raw response fields cannot leak into diagnostics", async () => {
  const logged: unknown[][] = [];
  await assert.rejects(
    () =>
      deliverEmail(provider, message, "password-reset", {
        fetcher: async () =>
          Response.json(
            {
              name: `${message.to} ${provider.apiKey}`,
              request: message,
            },
            { status: 422 },
          ),
        warn: (...args) => {
          logged.push(args);
        },
      }),
    { name: "EmailDeliveryError", message: "Email delivery failed." },
  );
  assert.deepEqual(logged, [
    [
      "Transactional email delivery failed.",
      {
        purpose: "password-reset",
        providerStatus: 422,
        providerErrorType: "provider_rejected",
      },
    ],
  ]);
});

test("unreadable provider responses retain only status and a fixed diagnostic code", async () => {
  const logged: unknown[][] = [];
  await assert.rejects(
    () =>
      deliverEmail(provider, message, "invitation", {
        fetcher: async () =>
          new Response("private unparseable response", { status: 502 }),
        warn: (...args) => {
          logged.push(args);
        },
      }),
    EmailDeliveryError,
  );
  assert.deepEqual(logged, [
    [
      "Transactional email delivery failed.",
      {
        purpose: "invitation",
        providerStatus: 502,
        providerErrorType: "unreadable_provider_response",
      },
    ],
  ]);
});

test("network and timeout failures log no raw exception messages or arbitrary names", async () => {
  for (const name of [
    "TimeoutError",
    "AbortError",
    "private-secret-error-name",
  ]) {
    const logged: unknown[][] = [];
    const failure = Object.assign(new Error(provider.apiKey + message.to), {
      name,
    });
    await assert.rejects(
      () =>
        deliverEmail(provider, message, "verification", {
          fetcher: async () => {
            throw failure;
          },
          warn: (...args) => {
            logged.push(args);
          },
        }),
      EmailDeliveryError,
    );
    assert.deepEqual(logged, [
      [
        "Transactional email delivery failed.",
        {
          purpose: "verification",
          providerStatus: null,
          providerErrorType:
            name === "private-secret-error-name"
              ? "network_error"
              : "request_timeout",
        },
      ],
    ]);
  }
});
