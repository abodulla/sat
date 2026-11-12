import assert from "node:assert/strict";
import test from "node:test";
import { createJsonApi } from "../lib/client/request-json.ts";

test("shared exam client keeps required headers on GET requests", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const api = createJsonApi("Unavailable", async (url, init) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  });
  assert.deepEqual(await api<{ ok: boolean }>("/api/exam-tracks"), { ok: true });
  assert.equal(calls[0].url, "/api/exam-tracks");
  assert.equal(calls[0].init.method, "GET");
  assert.equal((calls[0].init.headers as Record<string, string>)["X-SAT-Request"], "1");
  assert.equal(calls[0].init.body, undefined);
});

test("shared exam client posts JSON and passes through server error messages", async () => {
  const calls: RequestInit[] = [];
  const api = createJsonApi("Fallback", async (_url, init) => {
    calls.push(init ?? {});
    return new Response(JSON.stringify({ error: "Not allowed" }), { status: 403 });
  });
  await assert.rejects(() => api("/api/exam-tracks", { action: "start" }), /Not allowed/);
  assert.equal(calls[0].method, "POST");
  assert.equal((calls[0].headers as Record<string, string>)["Content-Type"], "application/json");
  assert.equal(calls[0].body, JSON.stringify({ action: "start" }));
});

test("shared exam client uses the caller-specific fallback for non-OK errors", async () => {
  const api = createJsonApi("Exam temporarily unavailable", async () =>
    new Response(JSON.stringify({}), { status: 503 }),
  );
  await assert.rejects(() => api("/api/exam-tracks"), /Exam temporarily unavailable/);
});
