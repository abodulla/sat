import assert from "node:assert/strict";
import test from "node:test";
import { requestAddress } from "../lib/server/request-address.ts";

test("rate-limit addresses use only headers from the expected ingress", () => {
  const request = new Request("https://example.test", {
    headers: {
      "x-real-ip": "198.51.100.17",
      "x-forwarded-for": "198.51.100.18",
      "x-vercel-forwarded-for": "2001:db8::1",
    },
  });
  assert.equal(requestAddress(request, true, true), "2001:db8::1");
  assert.equal(requestAddress(request, false, true), "198.51.100.17");
  assert.equal(requestAddress(request, false, false), "unknown");

  const forwarded = new Request("https://example.test", {
    headers: {
      "x-real-ip": "invalid",
      "x-forwarded-for": "198.51.100.18, 198.51.100.19",
    },
  });
  assert.equal(requestAddress(forwarded, false, true), "198.51.100.18");
  assert.equal(requestAddress(forwarded, true, true), "unknown");
});
