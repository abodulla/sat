import test from "node:test";
import assert from "node:assert/strict";
import {
  checkedCheckoutUrl,
  parseEgpAmount,
} from "../features/billing/billing-view-model.ts";

test("EGP prices preserve exact piastres and enforce the server range", () => {
  assert.equal(parseEgpAmount("0.01"), 1);
  assert.equal(parseEgpAmount("19.90"), 1990);
  assert.equal(parseEgpAmount(" 999.9 "), 99990);
  assert.equal(parseEgpAmount("1000000.00"), 100000000);
  for (const value of [
    "0",
    "-10",
    "1.001",
    "1e3",
    "12,50",
    "01",
    "1000000.01",
    "Infinity",
    "",
  ]) {
    assert.throws(() => parseEgpAmount(value), value);
  }
});

test("payment redirects only allow the Egypt Paymob checkout host", () => {
  const valid =
    "https://eg.checkout.paymob.com/?publicKey=test&clientSecret=fixture";
  assert.equal(checkedCheckoutUrl(valid, "live", "https://sat.example"), valid);
  for (const url of [
    "https://eg.checkout.paymob.com.attacker.test/",
    "https://attacker.test/",
    "https://eg.checkout.paymob.com@attacker.test/",
    "https://user:secret@eg.checkout.paymob.com/",
    "http://eg.checkout.paymob.com/",
    "https://eg.checkout.paymob.com:444/",
    "javascript:alert(1)",
    "//eg.checkout.paymob.com/",
    "http://127.0.0.1:9001/checkout",
  ])
    assert.throws(
      () => checkedCheckoutUrl(url, "live", "https://sat.example"),
      url,
    );
});

test("isolated payment fixtures require test mode and a matching local app host", () => {
  const local = "http://127.0.0.1:9001/checkout?publicKey=fixture";
  assert.equal(
    checkedCheckoutUrl(local, "test", "http://127.0.0.1:3000"),
    local,
  );
  assert.throws(() =>
    checkedCheckoutUrl(local, "live", "http://127.0.0.1:3000"),
  );
  assert.throws(() => checkedCheckoutUrl(local, "test", "https://sat.example"));
  assert.throws(() =>
    checkedCheckoutUrl(local, "test", "http://localhost:3000"),
  );
  assert.throws(() =>
    checkedCheckoutUrl(
      "http://127.0.0.1:9001/not-checkout",
      "test",
      "http://127.0.0.1:3000",
    ),
  );
});
