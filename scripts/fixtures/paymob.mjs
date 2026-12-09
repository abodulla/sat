import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";

/** Independent HTTP fixture: never contacts Paymob or accepts real credentials. */
export async function startPaymobFixture() {
  const intentions = new Map();
  const transactions = new Map();
  const state = { failNextIntentionResponse: false, intentions, transactions };
  let intentionCounter = 1000;
  let transactionCounter = 5000;
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      let raw = "";
      for await (const chunk of req) raw += chunk;
      assert.ok(raw.length < 40_000);
      const body = raw ? JSON.parse(raw) : {};
      let result;
      let status = 200;
      if (req.method === "GET" && url.pathname === "/checkout") {
        assert.equal(
          url.searchParams.get("publicKey"),
          "isolated-paymob-fixture-public",
        );
        assert.match(
          url.searchParams.get("clientSecret") ?? "",
          /^fixture_[0-9]+$/,
        );
        res.writeHead(200, {
          "content-type": "text/html",
          "cache-control": "no-store",
        });
        res.end(
          "<!doctype html><html lang='en'><title>Isolated Paymob checkout</title><h1>Isolated test checkout</h1><p>No real payment is collected.</p></html>",
        );
        return;
      }
      if (req.method === "POST" && url.pathname === "/v1/intention/") {
        assert.equal(
          req.headers.authorization,
          "Token isolated-paymob-fixture-secret",
        );
        assert.equal(body.currency, "EGP");
        assert.deepEqual(body.payment_methods, [9001]);
        assert.ok(Number.isSafeInteger(body.amount) && body.amount > 0);
        assert.match(body.billing_data.email, /@example\.test$/);
        assert.match(body.special_reference, /^sat_[a-f0-9]{40}$/);
        assert.match(
          body.notification_url,
          /^http:\/\/127\.0\.0\.1:[0-9]+\/api\/billing\/paymob\/callback$/,
        );
        assert.equal(
          new URL(body.redirection_url).searchParams.get("billingOrder"),
          body.special_reference,
        );
        assert.equal(
          intentions.has(body.special_reference),
          false,
          "A checkout retry must not create a second provider intention.",
        );
        const id = ++intentionCounter;
        result = {
          id: `pi_test_fixture_${id}`,
          intention_order_id: id,
          client_secret: `fixture_${id}`,
          special_reference: body.special_reference,
        };
        intentions.set(body.special_reference, { ...result, request: body });
        if (state.failNextIntentionResponse) {
          state.failNextIntentionResponse = false;
          status = 503;
          result = { error: "Isolated ambiguous provider response" };
        }
      } else if (req.method === "POST" && url.pathname === "/api/auth/tokens") {
        assert.deepEqual(body, { api_key: "isolated-paymob-fixture-api" });
        result = { token: "fixture-token" };
      } else if (
        req.method === "GET" &&
        /^\/api\/acceptance\/transactions\/[0-9]+$/.test(url.pathname)
      ) {
        assert.equal(req.headers.authorization, "Bearer fixture-token");
        result = transactions.get(url.pathname.split("/").at(-1));
      } else if (
        req.method === "POST" &&
        url.pathname === "/api/ecommerce/orders/transaction_inquiry"
      ) {
        assert.equal(req.headers.authorization, "Bearer fixture-token");
        assert.equal(body.auth_token, "fixture-token");
        result = [...transactions.values()]
          .reverse()
          .find((transaction) =>
            body.order_id
              ? String(transaction.order.id) === String(body.order_id)
              : transaction.order.merchant_order_id === body.merchant_order_id,
          );
      } else throw new Error("Unexpected payment fixture endpoint");
      if (!result) {
        status = 404;
        result = { error: "No fixture transaction" };
      }
      res.writeHead(status, {
        "content-type": "application/json",
        "cache-control": "no-store",
      });
      res.end(JSON.stringify(result));
    } catch (error) {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          error:
            error instanceof Error ? error.message : "Invalid fixture request",
        }),
      );
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    ...state,
    state,
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
    transaction(orderId, overrides = {}) {
      const intention = intentions.get(orderId);
      assert.ok(intention, "Create a provider intention before settling it.");
      const transaction = {
        id: ++transactionCounter,
        pending: false,
        amount_cents: intention.request.amount,
        success: true,
        is_auth: false,
        is_capture: false,
        is_standalone_payment: true,
        is_voided: false,
        is_refunded: false,
        is_3d_secure: true,
        integration_id: 9001,
        has_parent_transaction: false,
        order: { id: intention.intention_order_id, merchant_order_id: orderId },
        created_at: new Date().toISOString(),
        currency: "EGP",
        source_data: { pan: "2346", sub_type: "MasterCard", type: "card" },
        error_occured: false,
        owner: 1,
        is_live: false,
        refunded_amount_cents: 0,
        ...overrides,
      };
      transactions.set(String(transaction.id), transaction);
      return transaction;
    },
    async callback(
      base,
      transaction,
      { signature, expectedStatus = 200 } = {},
    ) {
      const response = await fetch(
        `${base}/api/billing/paymob/callback?hmac=${signature ?? fixtureHmac(transaction)}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ type: "TRANSACTION", obj: transaction }),
        },
      );
      const body = await response.json();
      assert.equal(response.status, expectedStatus, JSON.stringify(body));
      return body;
    },
  };
}

function fixtureHmac(transaction) {
  const t = transaction;
  // Paymob's documented transaction callback order, independent of app code.
  const signed = [
    t.amount_cents,
    t.created_at,
    t.currency,
    t.error_occured,
    t.has_parent_transaction,
    t.id,
    t.integration_id,
    t.is_3d_secure,
    t.is_auth,
    t.is_capture,
    t.is_refunded,
    t.is_standalone_payment,
    t.is_voided,
    t.order.id,
    t.owner,
    t.pending,
    t.source_data.pan,
    t.source_data.sub_type,
    t.source_data.type,
    t.success,
  ].join("");
  return createHmac("sha512", "isolated-paymob-fixture-hmac")
    .update(signed)
    .digest("hex");
}
