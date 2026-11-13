import test from "node:test";
import assert from "node:assert/strict";
import { retryAtomicUpdate } from "../lib/domain/atomic-update.ts";
import { upgradeLegacyAccountRole } from "../lib/domain/account-legacy.ts";

type Account = {
  name:string;
  role?: "student" | "instructor" | "admin";
  adminAudit?: string[];
};

test("legacy account migration preserves a newer administrator change during sign-in",async()=>{
  let persisted:Account={name:"Original"};
  let raced=false;
  const read=async()=>structuredClone(persisted);
  const write=async(previous:Account|null,next:Account)=>{
    if(!raced){
      raced=true;
      persisted={name:"Renamed by admin",role:"instructor",adminAudit:["approved"]};
    }
    if(JSON.stringify(previous)!==JSON.stringify(persisted))return false;
    persisted=structuredClone(next);
    return true;
  };
  const upgraded=await retryAtomicUpdate<Account,Account>(
    read,current=>upgradeLegacyAccountRole(current,"student"),write,
  );
  assert.deepEqual(upgraded,{
    name:"Renamed by admin",role:"instructor",adminAudit:["approved"],
  });
  assert.deepEqual(persisted,upgraded);
});

test("legacy account upgrade edits only missing or untrusted legacy roles",()=>{
  const old:Account={name:"Existing learner"};
  const student=upgradeLegacyAccountRole(old,"student");
  assert.deepEqual(student.result,{name:"Existing learner",role:"student"});
  assert.deepEqual(old,{name:"Existing learner"});
  const legacyAdmin=upgradeLegacyAccountRole(
    {name:"Old admin flag",role:"admin" as const},"instructor");
  assert.equal(legacyAdmin.result.role,"instructor");
  const authoritative:Account={name:"Approved teacher",role:"instructor",adminAudit:["ok"]};
  const noOp=upgradeLegacyAccountRole(authoritative,"student");
  assert.deepEqual(noOp,{result:authoritative});
  assert.equal(noOp.next,undefined);
  assert.throws(()=>upgradeLegacyAccountRole(null,"student"),/no longer exists/);
});

test("two concurrent legacy sign-ins do not overwrite one another",async()=>{
  let persisted:Account={name:"Legacy classroom owner"};
  const read=async()=>structuredClone(persisted);
  const write=async(previous:Account|null,next:Account)=>{
    await Promise.resolve();
    if(JSON.stringify(previous)!==JSON.stringify(persisted))return false;
    persisted=structuredClone(next);
    return true;
  };
  await Promise.all([
    retryAtomicUpdate<Account,Account>(read,a=>upgradeLegacyAccountRole(a,"instructor"),write),
    retryAtomicUpdate<Account,Account>(read,a=>upgradeLegacyAccountRole(a,"instructor"),write),
  ]);
  assert.equal(persisted.role,"instructor");
  assert.equal(persisted.name,"Legacy classroom owner");
});
