import { NextRequest } from "next/server";
import { loggedInAccount, kvGet, kvSet, kvDel, hashToken } from "@/lib/cloud";
import { kvCompareAndSet } from "@/lib/server/storage";
import { publicAccount, resolvedAccountRole, type Account } from "@/lib/server/auth/accounts";
import { isProvisionedAdminId } from "@/lib/domain/admin-access";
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
    return json({user:publicAccount(target,await resolvedAccountRole(target))});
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
    const changingRole=input.role!==undefined;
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
      return fail("Choose SAT, EST I, or ACT.",400);
    const next:Account={...target};
    if(input.name!==undefined)next.name=(input.name as string).trim();
    if(input.preferredExam!==undefined)next.preferredExam=parseExamTrack(input.preferredExam)!;
    if(changingRole)next.role=input.role==="instructor"?"instructor":"student";
    if(JSON.stringify(next)!==JSON.stringify(target)) {
      if(!await kvCompareAndSet("user:"+target.id,target,next))
        return fail("Account was changed in another session. Reload and retry.",409);
    }
    // Grants live in a separate server-only key, not the public account role.
    if(changingRole && input.role==="admin" && originalRole!=="admin")
      await kvSet("admin-grant:"+target.id,{
        role:"admin",grantedBy:actor.id,createdAt:new Date().toISOString(),
      });
    else if(changingRole && input.role!=="admin" && originalRole==="admin")
      await kvDel("admin-grant:"+target.id);
    const role=await resolvedAccountRole(next);
    return json({user:publicAccount(next,role)});
  } catch {
    return fail("Account update unavailable. Verify the saved role before retrying.",503);
  }
}
