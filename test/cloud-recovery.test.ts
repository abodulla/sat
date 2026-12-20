import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../lib/domain/workspace.ts";
import { recoveryStore, recoveryKey, recoveryPayload, readRecoveryPayload } from "../lib/client/cloud-recovery.ts";
import { ApiError, request } from "../lib/client/api.ts";

test("recovery draft keys are account-scoped and reject invalid identifiers", () => {
  assert.equal(recoveryKey("account-123456"), "sat-studio-cloud-recovery-v1:account-123456");
  assert.notEqual(recoveryKey("account-123456"), recoveryKey("account-654321"));
  assert.throws(() => recoveryKey("../bad"), /Invalid/);
});

test("recovery drafts survive JSON round-trip and drop invalid, stale, or oversized copies", () => {
  const time = Date.parse("2026-10-28T19:00:00.000Z");
  const data = {...emptyData(),name:"Learner",target:1500};
  const payload = recoveryPayload(data,new Date(time).toISOString());
  assert.deepEqual(readRecoveryPayload(payload,time),data);
  assert.equal(readRecoveryPayload(payload,time+8*24*60*60*1000),null);
  assert.equal(readRecoveryPayload(payload,time-24*60*60*1000),null);
  assert.equal(readRecoveryPayload("not json",time),null);
  assert.equal(readRecoveryPayload(JSON.stringify({updatedAt:new Date(time).toISOString(),data:{}}),time),null);
  assert.equal(readRecoveryPayload("x".repeat(2*1024*1024+1),time),null);
});

test("browser request exposes HTTP 409 as a typed conflict, not a generic failure", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({error:"Workspace revision has changed."}), {
      status:409,headers:{"content-type":"application/json"}
    });
    await assert.rejects(request("/api/workspace","PUT",{data:emptyData()}), error =>
      error instanceof ApiError && error.status === 409 &&
      error.message.includes("revision"));
  } finally {
    globalThis.fetch = original;
  }
});

test("a concurrent save cannot erase a different tab's offline draft or expose it to a new role", () => {
  function storage(): Storage {
    const map = new Map<string,string>();
    return {
      get length(){return map.size;},
      key:i=>Array.from(map.keys())[i] ?? null,
      clear:()=>map.clear(),
      getItem:k=>map.get(k) ?? null,
      setItem:(k,v)=>map.set(k,v),
      removeItem:k=>map.delete(k),
    };
  }
  const browser=storage(), a=storage(), b=storage();
  const open=(tab:Storage,role="student")=>recoveryStore("account-123456",role,tab,browser);
  const first=open(a), second=open(b);
  first.write("first");
  second.write("second");
  assert.equal(open(a).read(),"first");
  assert.equal(open(b).read(),"second");
  assert.equal(open(a,"parent").read(),null);
  first.clear();
  assert.equal(open(storage()).read(),"second");
  second.clear();
  assert.equal(open(a).read(),null);
});
