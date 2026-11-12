import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { appendAdminAudit,makeAdminAuditEntry } from "@/lib/domain/admin-audit";
import { indexAccountForAdmin } from "@/lib/server/account-directory";
import {readStaffRequest,markStaffRequest} from "@/lib/server/staff-requests";
import { loggedInAccount, kvGet, kvSet, kvDel, hashToken } from "@/lib/cloud";
import { kvCompareAndSet } from "@/lib/server/storage";
import { publicAccount, resolvedAccountRole, type Account } from "@/lib/server/auth/accounts";
import { isProvisionedAdminId,isPrimaryAdminId } from "@/lib/domain/admin-access";
import { parseExamTrack } from "@/lib/roles";
import { body, fail, json, sameOrigin } from "@/lib/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalizedEmail(input: unknown) {
  if (typeof input !== "string") return null;
  const email=input.trim().toLowerCase();
  return email.length<=180 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? email : null;
}
async function lookup(email: string) {
  const id=await kvGet<string>("email:"+hashToken(email));
  return id ? await kvGet<Account>("user:"+id) : null;
}
/** Exact-email lookup avoids exposing the complete private learner directory. */
export async function GET(req:NextRequest) {
  try {
    const actor=await loggedInAccount();
    if(!actor)return fail("Sign in required.",401);
    if(actor.role!=="admin")return fail("Administrator access required.",403);
    const email=normalizedEmail(req.nextUrl.searchParams.get("email"));
    if(!email)return fail("Enter the account's exact email.",400);
    const target=await lookup(email);
    if(!target)return fail("No account found for this email.",404);
    // Exact-email lookup also helps index older accounts without altering their records.
    try {await indexAccountForAdmin(target);}catch{}
    return json({user:publicAccount(target,await resolvedAccountRole(target)),audit:target.adminAudit??[],canManageAdmins:isPrimaryAdminId(actor.id,process.env.SAT_ADMIN_ACCOUNT_IDS,process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID)});
  }catch {
    return fail("Could not retrieve account.",503);
  }
}
/** Privileged, audited role changes; never accept a client-provided admin flag. */
export async function POST(req:NextRequest) {
  if(!sameOrigin(req))return fail("Request verification failed.",403);
  try {
    const actor=await loggedInAccount();
    if(!actor)return fail("Sign in required.",401);
    if(actor.role!=="admin")return fail("Administrator access required.",403);
    const input=await body(req);
    const email=normalizedEmail(input.email);
    if(!email)return fail("Enter the account's exact email.",400);
    const target=await lookup(email);
    if(!target)return fail("No account found for this email.",404);
    const originalRole=await resolvedAccountRole(target);
    const primary=isPrimaryAdminId(actor.id,process.env.SAT_ADMIN_ACCOUNT_IDS,process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID);
    const changingRole=input.role!==undefined;
    if((originalRole==="admin" || (changingRole && input.role==="admin")) && !primary)
      return fail("Only the primary administrator can approve or edit administrator accounts.",403);
    if(changingRole && !["student","instructor","admin"].includes(String(input.role)))
      return fail("Choose a supported account role.",400);
    if(changingRole && target.id===actor.id)
      return fail("Administrators cannot change their own access level.",403);
    if(changingRole && isProvisionedAdminId(target.id,process.env.SAT_ADMIN_ACCOUNT_IDS) && input.role!=="admin")
      return fail("A bootstrap administrator can only be changed in server configuration.",403);
    if(input.name!==undefined && (typeof input.name!=="string" ||
      input.name.trim().length<2 || input.name.trim().length>60))
      return fail("Name must contain 2–60 characters.",400);
    if(input.preferredExam!==undefined && !parseExamTrack(input.preferredExam))
      return fail("Only SAT workspaces are currently available.",400);
    const next:Account={...target};
    if(input.name!==undefined)next.name=(input.name as string).trim();
    if(input.preferredExam!==undefined)next.preferredExam=parseExamTrack(input.preferredExam)!;
    if(changingRole && input.role!==originalRole)
      next.role=input.role==="instructor"?"instructor":"student";
    const requestedFinalRole=changingRole ? input.role as "student"|"instructor"|"admin" : originalRole;
    const changedFields:("name"|"role")[]=[];
    if(next.name!==target.name)changedFields.push("name");
    if(requestedFinalRole!==originalRole)changedFields.push("role");
    if(changedFields.length)next.adminAudit=appendAdminAudit(target.adminAudit,
      makeAdminAuditEntry(randomUUID(),new Date().toISOString(),actor.id,
        originalRole,requestedFinalRole,changedFields));
    // Revoke an existing admin grant BEFORE editing the profile: a failed
    // follow-on write must never leave an unwanted privileged session.
    if(changingRole && requestedFinalRole!=="admin" && originalRole==="admin")
      await kvDel("admin-grant:"+target.id);
    if(JSON.stringify(next)!==JSON.stringify(target)) {
      if(!await kvCompareAndSet("user:"+target.id,target,next))
        return fail("Account changed elsewhere. Reload and verify its current role.",409);
    }
    // A promotion is activated only by a separate, admin-issued server grant.
    if(changingRole && requestedFinalRole==="admin" && originalRole!=="admin")
      await kvSet("admin-grant:"+target.id,{
        role:"admin",grantedBy:actor.id,createdAt:new Date().toISOString(),
      });
    const role=await resolvedAccountRole(next);
    const staffRequest=await readStaffRequest(next.id);
    if(staffRequest?.status==="pending"&&staffRequest.role===role){
      try{await markStaffRequest(next.id,"approved",actor.id);}
      catch{console.warn("Role granted, but request history could not be updated.");}
    }
    try {await indexAccountForAdmin(next);}catch{}
    return json({user:publicAccount(next,role),audit:next.adminAudit??[],canManageAdmins:primary});
  } catch {
    return fail("Account update unavailable. Verify the saved role before retrying.",503);
  }
}
