import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../public/sat-public-analytics.js", import.meta.url), "utf8");
const origin = "https://studio.example";
function visit(path: string, referrer = "", navigator = {}) {
  const location = { origin, href: origin + path };
  const scripts: { src: string }[] = [];
  const window = { vaq: [] as [string, (event: unknown) => unknown][] };
  const document = {
    referrer,
    createElement: () => ({}),
    head: { appendChild: (node: { src: string }) => scripts.push(node) },
  };
  runInNewContext(source, { location, window, document, navigator, URL });
  return { location, scripts, queue: window.vaq };
}

test("analytics stays off for private pages, parameters, sensitive referrers and opt outs", () => {
  for (const path of ["/", "/help", "/?invite=sample", "/about?reset=sample", "/families#private", "/api/auth/me"]) {
    assert.equal(visit(path).scripts.length, 0);
  }
  assert.equal(visit("/about", origin + "/?private").scripts.length, 0);
  assert.equal(visit("/students", "", { doNotTrack: "1" }).scripts.length, 0);
  assert.equal(visit("/students", "", { globalPrivacyControl: true }).scripts.length, 0);
});

test("the public analytics filter runs before sending and rechecks navigation", () => {
  const { location, scripts, queue } = visit("/resources");
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].src, "/_vercel/insights/script.js");
  const [command, filter] = queue[0];
  assert.equal(command, "beforeSend");
  const view = { type: "pageview", url: location.href };
  assert.equal(filter(view), view);
  for (const url of [origin + "/", origin + "/about?token=abc", "https://external.example/about", "invalid"]) {
    assert.equal(filter({ ...view, url }), null);
  }
  assert.equal(filter({ ...view, type: "event" }), null);
  location.href = origin + "/?workspace=student";
  assert.equal(filter(view), null);
});
