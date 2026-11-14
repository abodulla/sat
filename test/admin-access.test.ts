import test from "node:test";
import assert from "node:assert/strict";
import { isProvisionedAdminId,effectiveAccountRole,isAuthorizedAdminGrant,isPrimaryAdminId,adminGrantMatchesAccount } from "../lib/domain/admin-access.ts";
import { requestedRole,canCreateClassroom,canJoinClassroom } from "../lib/roles.ts";
const uid="123e4567-e89b-42d3-a456-426614174000";
const other="123e4567-e89b-42d3-a456-426614174001";

test("admin role cannot be chosen during public registration",()=>{
  assert.equal(requestedRole("admin"),null);
  assert.equal(requestedRole("teacher"),null);
  assert.equal(canCreateClassroom("admin"),false);
  assert.equal(canJoinClassroom("admin"),false);
});
test("admin allowlist uses exact authenticated account IDs, never email or partial matches",()=>{
  assert.equal(isProvisionedAdminId(uid,uid),true);
  assert.equal(isProvisionedAdminId(uid,"  "+other+", "+uid+"  "),true);
  assert.equal(isProvisionedAdminId(uid,other),false);
  assert.equal(isProvisionedAdminId(uid,undefined),false);
  assert.equal(isProvisionedAdminId(uid,"test@example.com"),false);
  assert.equal(isProvisionedAdminId("test@example.com",uid),false);
  assert.equal(isProvisionedAdminId(uid,uid.slice(0,-1)),false);
  assert.equal(isProvisionedAdminId(uid,{}),false);
});

test("authenticated admin role overrides persisted teacher/student permissions only when provisioned",()=>{
  assert.equal(effectiveAccountRole(uid,"student",uid),"admin");
  assert.equal(effectiveAccountRole(uid,"instructor",uid),"admin");
  assert.equal(effectiveAccountRole(uid,"admin",undefined),"student");
  assert.equal(effectiveAccountRole(uid,"admin",other),"student");
  assert.equal(effectiveAccountRole(uid,"instructor",other),"instructor");
  assert.equal(effectiveAccountRole(uid,"student",other),"student");
  assert.equal(canCreateClassroom(effectiveAccountRole(uid,"instructor",uid)),false);
  assert.equal(canJoinClassroom(effectiveAccountRole(uid,"student",uid)),false);
});

test("administrator-issued grants require complete server-created proof",()=>{
  const grant={role:"admin",grantedBy:uid,createdAt:"2026-11-12T12:00:00.000Z"};
  assert.equal(isAuthorizedAdminGrant(grant),true);
  assert.equal(effectiveAccountRole(other,"student",uid,grant),"admin");
  assert.equal(effectiveAccountRole(other,"student",uid,{role:"admin"}),"student");
  assert.equal(effectiveAccountRole(other,"admin",uid,{role:"admin"}),"student");
  assert.equal(isAuthorizedAdminGrant({role:"instructor",grantedBy:uid,createdAt:grant.createdAt}),false);
  assert.equal(isAuthorizedAdminGrant(null),false);
});

test("only the original bootstrap administrator can grant administrator privileges",()=>{
  assert.equal(isPrimaryAdminId(uid,uid,undefined),true);
  assert.equal(isPrimaryAdminId(uid.toUpperCase(),uid,undefined),true);
  assert.equal(isPrimaryAdminId(other,uid,undefined),false);
  assert.equal(isPrimaryAdminId(uid,uid+","+other,undefined),false);
  assert.equal(isPrimaryAdminId(uid,uid+","+other,uid),true);
  assert.equal(isPrimaryAdminId(other,uid+","+other,uid),false);
  assert.equal(isPrimaryAdminId(other,uid,other),false);
  assert.equal(isPrimaryAdminId(other,"",other),false);
  assert.equal(isPrimaryAdminId(uid,uid,"not-an-id"),false);
});

test("nonce-bound admin grants cannot be replayed after revocation or a stale promotion",()=>{
  const legacy={role:"admin",grantedBy:uid,createdAt:"2026-11-12T12:00:00.000Z"};
  const first={...legacy,grantNonce:"generation-a"};
  const second={...legacy,grantNonce:"generation-b"};
  assert.equal(adminGrantMatchesAccount(legacy,undefined),true);
  assert.equal(adminGrantMatchesAccount(first,undefined),false,
    "Uncommitted grant must not authorize the old account snapshot.");
  assert.equal(adminGrantMatchesAccount(first,"generation-a"),true);
  assert.equal(adminGrantMatchesAccount(first,"generation-b"),false);
  assert.equal(adminGrantMatchesAccount(legacy,"revoked-generation"),false,
    "Legacy grants must lose authority after a profile-bound revocation.");
  assert.equal(adminGrantMatchesAccount(second,"generation-b"),true);
  assert.equal(effectiveAccountRole(other,"student",uid,first,"generation-a"),"admin");
  assert.equal(effectiveAccountRole(other,"student",uid,first,"revoked-generation"),"student");
  assert.equal(effectiveAccountRole(other,"student",uid,legacy,"revoked-generation"),"student");
  assert.equal(effectiveAccountRole(other,"student",uid,second,"generation-b"),"admin");
  assert.equal(adminGrantMatchesAccount({...first,role:"student"},"generation-a"),false);
  assert.equal(adminGrantMatchesAccount({...first,grantNonce:""},"generation-a"),false);
});
