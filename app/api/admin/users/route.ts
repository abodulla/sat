import {indexDecisionAccount} from "@/lib/server/permission-history";
import {recordDeniedPromotion,sensitiveLifecycle} from "@/lib/server/admin-lifecycle";
import {verifyPromotion} from "@/lib/server/admin-invitations";
import {ApplicationError} from "@/lib/server/errors";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { appendAdminAudit,makeAdminAuditEntry } from "@/lib/domain/admin-audit";
import { indexAccountForAdmin } from "@/lib/server/account-directory";
import {accountStaffRequest} from "@/lib/server/staff-requests";
import {canRequestStaffRole,decideStaffRequest,matchesReviewedStaffRequest,parseStaffRequestReview} from "@/lib/domain/staff-requests";
import { loggedInAccount, kvSet } from "@/lib/cloud";
import { kvCompareAndSet } from "@/lib/server/storage";
import { accountForEmail as lookup, publicAccount, resolvedAccountRole, type Account } from "@/lib/server/auth/accounts";
import { isProvisionedAdminId,isPrimaryAdminId } from "@/lib/domain/admin-access";
import { parseExamTrack } from "@/lib/roles";
import { body, fail, json, sameOrigin } from "@/lib/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function stillAdmin(actor: Account) {
  const current = await loggedInAccount();
  return current?.id === actor.id && current.role === "admin" &&
    current.adminGrantNonce === actor.adminGrantNonce;
}
function visibleAudit(target:Account,primary:boolean){
  return (target.adminAudit??[]).filter(change=>primary||(change.beforeRole!=="admin"&&change.afterRole!=="admin"));
}
function normalizedEmail(input: unknown) {
  if (typeof input !== "string") return null;
  const email=input.trim().toLowerCase();
  return email.length<=180 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? email : null;
}
/** Exact-email lookup avoids exposing the complete private learner directory. */
export async function GET(req:NextRequest) {
  try {
    const actor=await loggedInAccount();
    if(!actor)return fail("Sign in required.",401);
    if(actor.role!=="admin")return fail("Administrator access required.",403);
    if(req.headers.has("x-sat-account")&&req.headers.get("x-sat-account")!==actor.id)return fail("Reopen your account.",409);
    const email=normalizedEmail(req.nextUrl.searchParams.get("email"));
    if(!email)return fail("Enter the account's exact email.",400);
    const target=await lookup(email);
    if(!target||target.deletedAt)return fail("No account found for this email.",404);
    // Exact-email lookup also helps index older accounts without altering their records.
    try {await indexAccountForAdmin(target);}catch{}
    const primary=isPrimaryAdminId(actor.id,process.env.SAT_ADMIN_ACCOUNT_IDS,process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID);
    const role=await resolvedAccountRole(target);
    if(!await stillAdmin(actor))return fail("Administrator access changed.",403);
    return json({user:{...publicAccount(target,role),extendedPracticeTime:target.extendedPracticeTime===true,suspended:!!target.suspended,staffExpiresAt:target.staffExpiresAt,revision:target.adminAudit?.[0]?.id??"initial"},audit:visibleAudit(target,primary),canManageAdmins:primary});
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
    if(actor.role!=="admin"){
      const attempt=await body(req,4096).catch(()=>null);
      if(attempt && (normalizedEmail(attempt.email)===actor.email || attempt.targetAccountId===actor.id))
        await recordDeniedPromotion(actor,attempt.role);
      return fail("Administrator access required.",403);
    }
    if(req.headers.has("x-sat-account")&&req.headers.get("x-sat-account")!==actor.id)return fail("Reopen your account.",409);
    const input=await body(req);
    const email=normalizedEmail(input.email);
    if(!email)return fail("Enter the account's exact email.",400);
    const target=await lookup(email);
    if(!target||target.deletedAt)return fail("No account found for this email.",404);
    const originalRole=await resolvedAccountRole(target);
    const primary=isPrimaryAdminId(actor.id,process.env.SAT_ADMIN_ACCOUNT_IDS,process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID);
    const changingRole=input.role!==undefined;
    if((originalRole==="admin" || (changingRole && input.role==="admin")) && !primary)
      return fail("Only the primary administrator can approve or edit administrator accounts.",403);
    if(input.reason!==undefined && (typeof input.reason!=="string" || input.reason.trim().length<5 || input.reason.length>240))
      return fail("Provide a reason of 5–240 characters.",400);
    if(input.lifecycle!==undefined){
      const action=input.lifecycle;
      if(action!=="delete"&&action!=="export"&&action!=="suspend"&&action!=="reinstate"&&action!=="signout"&&action!=="recovery")
        return fail("Choose an account action.",400);
      if(actor.id===target.id || isProvisionedAdminId(target.id,process.env.SAT_ADMIN_ACCOUNT_IDS))
        return fail("You cannot change this account.",403);
      if(req.headers.get("x-sat-account")!==actor.id || input.targetAccountId!==target.id ||
        input.revision!==(target.adminAudit?.[0]?.id??"initial") || changingRole)
        return fail("Reload the account and review the action.",409);
      await indexDecisionAccount(target.id);
      if(action==="delete"||action==="export"||action==="recovery"){
        if(action==="recovery"&&target.suspended)return fail("Reinstate the account before recovery.",409);
        return await sensitiveLifecycle(req,actor,target,originalRole,action,input,primary);
      }
      if((action==="suspend"||action==="reinstate") && originalRole==="center")
        return fail("Use the learning center review to manage suspension.",409);
      if((action==="reinstate")!==Boolean(target.suspended))
        return fail("Review the current suspension status.",409);
      const entry=makeAdminAuditEntry(randomUUID(),new Date().toISOString(),actor.id,originalRole,originalRole,[action]);
      if(typeof input.reason==="string") entry.reason=input.reason.trim();
      const updated={...target,adminAudit:appendAdminAudit(target.adminAudit,entry)};
      updated.sessionVersion=(target.sessionVersion??0)+1;
      if(action==="suspend"||action==="reinstate")updated.suspended=action==="suspend";
      if(!await stillAdmin(actor))return fail("Administrator access changed.",403);
      if(!await kvCompareAndSet("user:"+target.id,target,updated))return fail("Account changed. Reload.",409);
      return json({ok:true});
    }
    if(target.suspended)return fail("Reinstate the account before editing it.",409);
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
    if(changingRole && requestedFinalRole==="instructor" && originalRole==="student"){
      if(target.emailVerificationRequired)return fail("Email verification required.",403);
      if(staffRequest?.disputedReviewer===actor.id)return fail("An independent administrator must review this dispute.",403);
      if(staffRequest?.correction || (staffRequest?.response && staffRequest.status!=="approved" && !input.staffReview))
        return fail("Wait for resubmission and review the application in Staff Approvals.",409);
    }
    if(input.staffReview!==undefined){
      const expected=parseStaffRequestReview(input.staffReview);
      if(!expected||expected.role!==requestedFinalRole||!changingRole)
        return fail("Refresh the queue and select the exact staff request.",428);
      if(input.targetAccountId!==target.id||!canRequestStaffRole(originalRole,expected.role)||
        !matchesReviewedStaffRequest(staffRequest,expected))
        return fail("This staff request changed since review. Refresh the approval queue.",409);
    }
    const next:Account={...target};
    if(input.revision!==undefined && (input.targetAccountId!==target.id||input.revision!==(target.adminAudit?.[0]?.id??"initial")))
      return fail("Reload this account before changing access.",409);
    if(input.staffExpiresAt!==undefined && (!changingRole || requestedFinalRole==="student" || requestedFinalRole===originalRole ||
       typeof input.staffExpiresAt!=="number" || !Number.isSafeInteger(input.staffExpiresAt) ||
       input.staffExpiresAt<=Date.now() || input.staffExpiresAt>8640000000000000))
      return fail("Choose a future expiry for this approval.",400);
    if(changingRole && requestedFinalRole!==originalRole){
      // Retire a dormant administrator grant before clearing its expiry.
      if(target.staffExpiresAt!==undefined && target.staffExpiresAt<=Date.now())next.adminGrantNonce=randomUUID();
      delete next.staffExpiresAt;
      if(typeof input.staffExpiresAt==="number") next.staffExpiresAt=input.staffExpiresAt;
    }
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
    if(changedFields.length&&next.adminAudit?.[0]){
      await indexDecisionAccount(target.id);
      next.adminAudit[0].reason=typeof input.reason==="string"?input.reason.trim():input.staffReview?"Staff application approved":undefined;
      if(changedFields.includes("role"))next.adminAudit[0].expiresAt=next.staffExpiresAt;
    }
    // Write the new grant FIRST, while it cannot yet authorize the account:
    // the account record still lacks the matching nonce. A failed account CAS
    // leaves only an inert orphan grant, never a new admin session.
    if(promote)
      await kvSet("admin-grant:"+target.id+":"+grantNonce,{
        role:"admin",grantedBy:actor.id,createdAt:new Date().toISOString(),
        grantNonce,
      });
    if(JSON.stringify(next)!==JSON.stringify(target)) {
      if(!await stillAdmin(actor))return fail("Administrator access changed.",403);
      if(!await kvCompareAndSet("user:"+target.id,target,next))
        return fail("Account changed elsewhere. Reload and verify its current role.",409);
    }
    // Revocation is effective at the account CAS above. The old grant may
    // remain in storage but no longer matches the account's nonce. Avoid a
    // delayed delete that could erase a newer, independently approved grant.
    const role=await resolvedAccountRole(next);
    try {await indexAccountForAdmin(next);}catch{}
    return json({user:{...publicAccount(next,role),extendedPracticeTime:next.extendedPracticeTime===true,suspended:!!next.suspended,staffExpiresAt:next.staffExpiresAt,revision:next.adminAudit?.[0]?.id??"initial"},audit:visibleAudit(next,primary),canManageAdmins:primary});
  } catch {
    return fail("Account update unavailable. Verify the saved role before retrying.",503);
  }
}
