import {verifyPromotion} from "@/lib/server/admin-invitations";
import {ApplicationError} from "@/lib/server/errors";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { appendAdminAudit,makeAdminAuditEntry } from "@/lib/domain/admin-audit";
import { indexAccountForAdmin } from "@/lib/server/account-directory";
import {accountStaffRequest} from "@/lib/server/staff-requests";
import {canRequestStaffRole,decideStaffRequest,matchesReviewedStaffRequest,parseStaffRequestReview} from "@/lib/domain/staff-requests";
import { loggedInAccount, kvGet, kvSet, hashToken } from "@/lib/cloud";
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
    return json({user:{...publicAccount(target,await resolvedAccountRole(target)),extendedPracticeTime:target.extendedPracticeTime===true},audit:target.adminAudit??[],canManageAdmins:isPrimaryAdminId(actor.id,process.env.SAT_ADMIN_ACCOUNT_IDS,process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID)});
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
    const requestedFinalRole=changingRole
      ? input.role as "student"|"instructor"|"admin" : originalRole;
    const staffRequest=changingRole?await accountStaffRequest(target):null;
    if(input.staffReview!==undefined){
      const expected=parseStaffRequestReview(input.staffReview);
      if(!expected||expected.role!==requestedFinalRole||!changingRole)
        return fail("Refresh the queue and select the exact staff request.",428);
      if(input.targetAccountId!==target.id||!canRequestStaffRole(originalRole,expected.role)||
        !matchesReviewedStaffRequest(staffRequest,expected))
        return fail("This staff request changed since review. Refresh the approval queue.",409);
    }
    const next:Account={...target};
    if(input.name!==undefined)next.name=(input.name as string).trim();
    if(input.preferredExam!==undefined)next.preferredExam=parseExamTrack(input.preferredExam)!;
    if(changingRole && input.role!==originalRole)
      next.role=input.role==="instructor"?"instructor":"student";
    const changedAt=new Date().toISOString();
    if(staffRequest?.status==="pending"&&staffRequest.role===requestedFinalRole)
      next.staffRequest=decideStaffRequest(staffRequest,"approved",changedAt,actor.id);
    // Every primary-admin promotion or revocation advances the account's
    // privilege generation. Any old or delayed grant then fails validation.
    const promote=changingRole && requestedFinalRole==="admin" && originalRole!=="admin";
    const revoke=changingRole && requestedFinalRole!=="admin" && originalRole==="admin";
    if(promote){
      try{await verifyPromotion(target,actor.id,staffRequest,input.staffReview!==undefined);}
      catch(error){if(error instanceof ApplicationError)return fail(error.message,error.status);throw error;}
    }
    const grantNonce=promote ? randomUUID() : undefined;
    if(revoke&&target.adminInvitation)next.adminInvitation={...target.adminInvitation,withdrawn:true};
    if(promote || revoke)next.adminGrantNonce=grantNonce??randomUUID();
    const changedFields:("name"|"role"|"extended-time-approved"|"extended-time-revoked")[]=[];
    if(input.extendedPracticeTime!==undefined){
      if(req.headers.get("x-sat-account")!==actor.id || input.targetAccountId!==target.id ||
        input.previousExtendedTime!==(target.extendedPracticeTime===true))return fail("Reload the selected record before changing time approval.",409);
      if(originalRole!=="student"||changingRole||typeof input.extendedPracticeTime!=="boolean")
        return fail("Select a student and review time approval separately.",400);
      next.extendedPracticeTime=input.extendedPracticeTime;
    }
    if(requestedFinalRole!=="student")delete next.extendedPracticeTime;
    if((next.extendedPracticeTime===true)!==(target.extendedPracticeTime===true))
      changedFields.push(next.extendedPracticeTime?"extended-time-approved":"extended-time-revoked");
    if(next.name!==target.name)changedFields.push("name");
    if(requestedFinalRole!==originalRole)changedFields.push("role");
    if(changedFields.length)next.adminAudit=appendAdminAudit(target.adminAudit,
      makeAdminAuditEntry(randomUUID(),changedAt,actor.id,
        originalRole,requestedFinalRole,changedFields));
    // Write the new grant FIRST, while it cannot yet authorize the account:
    // the account record still lacks the matching nonce. A failed account CAS
    // leaves only an inert orphan grant, never a new admin session.
    if(promote)
      await kvSet("admin-grant:"+target.id+":"+grantNonce,{
        role:"admin",grantedBy:actor.id,createdAt:new Date().toISOString(),
        grantNonce,
      });
    if(JSON.stringify(next)!==JSON.stringify(target)) {
      if(!await kvCompareAndSet("user:"+target.id,target,next))
        return fail("Account changed elsewhere. Reload and verify its current role.",409);
    }
    // Revocation is effective at the account CAS above. The old grant may
    // remain in storage but no longer matches the account's nonce. Avoid a
    // delayed delete that could erase a newer, independently approved grant.
    const role=await resolvedAccountRole(next);
    try {await indexAccountForAdmin(next);}catch{}
    return json({user:{...publicAccount(next,role),extendedPracticeTime:next.extendedPracticeTime===true},audit:next.adminAudit??[],canManageAdmins:primary});
  } catch {
    return fail("Account update unavailable. Verify the saved role before retrying.",503);
  }
}
