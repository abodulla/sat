import test from "node:test";
import assert from "node:assert/strict";
import { request } from "../lib/client/api.ts";

test("browser HTTP adapter supplies same-origin verification and preserves JSON payloads", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/practice/grade");
    assert.equal(init.method, "POST");
    assert.equal(init.credentials, "same-origin");
    assert.equal(init.cache, "no-store");
    assert.equal(new Headers(init.headers).get("X-SAT-Request"), "1");
    assert.equal(
      new Headers(init.headers).get("Content-Type"),
      "application/json",
    );
    assert.deepEqual(JSON.parse(String(init.body)), {
      answers: [{ id: "q1", answer: 2 }],
    });
    return Response.json({ correct: 1, total: 1 });
  });
  assert.deepEqual(
    await request("/api/practice/grade", "POST", {
      answers: [{ id: "q1", answer: 2 }],
    }),
    { correct: 1, total: 1 },
  );
});

test("browser HTTP adapter retains API errors and handles non-JSON failures", async (t) => {
  const mocked = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "Not signed in." }, { status: 401 }),
  );
  await assert.rejects(() => request("/api/workspace"), /Not signed in\./);
  mocked.mock.mockImplementation(
    async () => new Response("Bad gateway", { status: 502 }),
  );
  await assert.rejects(
    () => request("/api/workspace"),
    /Request failed \(502\)/,
  );
});

test("browser HTTP adapter optionally bounds requests without changing unrelated calls",async()=>{
  let attempts=0;
  const fakeFetch:typeof fetch=async(_url,init)=>{
    attempts++;
    if(attempts===1){
      assert.equal(init?.signal,undefined,
        "Other API requests must not acquire an accidental deadline.");
    }else{
      assert.ok(init?.signal instanceof AbortSignal);
      assert.equal(init.signal.aborted,false);
    }
    return Response.json({ok:true});
  };
  await request("/api/workspace","GET",undefined,{fetcher:fakeFetch});
  await request("/api/classrooms/room/attempt","POST",{action:"save"},
    {fetcher:fakeFetch,timeoutMs:10_000});
  assert.equal(attempts,2);
});

