import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../lib/domain/workspace.ts";
import { recoveryKey, recoveryPayload, readRecoveryPayload } from "../lib/client/cloud-recovery.ts";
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
