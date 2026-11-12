import test from "node:test";
import assert from "node:assert/strict";
import {accountBucket,includeAccountRef,paginateAccountRefs,MAX_ACCOUNTS_PER_BUCKET} from "../lib/domain/account-directory.ts";
import {appendAdminAudit,makeAdminAuditEntry} from "../lib/domain/admin-audit.ts";
const a={id:"123e4567-e89b-42d3-a456-426614174000",createdAt:"2026-11-12T10:00:00.000Z"};
const b={id:"223e4567-e89b-42d3-a456-426614174000",createdAt:"2026-11-12T11:00:00.000Z"};
test("directory shards are deterministic; duplicates are ignored",()=>{
  assert.equal(accountBucket(a.id),"1");
  assert.equal(accountBucket(b.id),"2");
  assert.deepEqual(includeAccountRef(null,a),{result:true,next:[a]});
  assert.deepEqual(includeAccountRef([a],a),{result:false});
  assert.throws(()=>accountBucket("fake"),/Invalid/);
  assert.throws(()=>includeAccountRef(Array.from({length:MAX_ACCOUNTS_PER_BUCKET},()=>a),b),/full/);
});
test("account pages sort by creation and do not mutate the storage snapshot",()=>{
  const list=[a,b];
  assert.deepEqual(paginateAccountRefs(list,0,1),{page:0,refs:[b],totalIndexed:2,hasMore:true});
  assert.deepEqual(paginateAccountRefs(list,1,1).refs,[a]);
  assert.deepEqual(list,[a,b]);
  assert.throws(()=>paginateAccountRefs(list,-1),/Invalid/);
});
test("admin audit entries preserve actor/role/changed fields; history is bounded",()=>{
  const e=makeAdminAuditEntry("event-1","2026-11-12T12:00:00.000Z",a.id,"student","instructor",["role"]);
  assert.equal(e.actorId,a.id);
  assert.equal(e.beforeRole,"student");
  assert.equal(e.afterRole,"instructor");
  assert.deepEqual(appendAdminAudit(undefined,e),[e]);
  assert.equal(appendAdminAudit(Array.from({length:50},()=>e),e).length,40);
  assert.throws(()=>makeAdminAuditEntry("","","","student","admin",[]),/Invalid/);
});
