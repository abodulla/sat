import {NextRequest} from "next/server";
import {loggedInAccount} from "@/lib/cloud";
import {isPrimaryAdminId} from "@/lib/domain/admin-access";
import {readStaffRequest,markStaffRequest,listPendingStaffRequests} from "@/lib/server/staff-requests";
import {matchesReviewedStaffRequest,type StaffRequestReview} from "@/lib/domain/staff-requests";
import {ApplicationError} from "@/lib/server/errors";
import {body,fail,json,sameOrigin} from "@/lib/http";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const primary=(id:string)=>isPrimaryAdminId(id,process.env.SAT_ADMIN_ACCOUNT_IDS,process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID);
export async function GET(req: NextRequest){
  try{
    const actor=await loggedInAccount();
    if(!actor)return fail("Sign in required.",401);
    if(actor.role!=="admin")return fail("Administrator access required.",403);
    const offsetParam = req.nextUrl.searchParams.get("offset") ?? "0";
    if (!/^\d{1,5}$/.test(offsetParam))
      return fail("Invalid staff queue position.", 400);
    return json(await listPendingStaffRequests(primary(actor.id), Number(offsetParam)));
  }catch{return fail("Staff requests temporarily unavailable.",503);}
}
export async function POST(req:NextRequest){
  if(!sameOrigin(req))return fail("Request verification failed.",403);
  try{
    const actor=await loggedInAccount();
    if(!actor)return fail("Sign in required.",401);
    if(actor.role!=="admin")return fail("Administrator access required.",403);
    const payload=await body(req,2048),id=payload.id;
    if(payload.action!=="decline"||typeof id!=="string"||
      !/^[0-9a-f]{8}-[0-9a-f-]{27,36}$/i.test(id))
      return fail("Invalid staff access review.",400);
    const current=await readStaffRequest(id);
    if(!current||current.status!=="pending")return fail("Request is no longer pending.",409);
    if(current.role==="admin"&&!primary(actor.id))
      return fail("Only the primary administrator may review administrator requests.",403);
    if((payload.expectedRole!=="admin"&&payload.expectedRole!=="instructor")||
      typeof payload.expectedRequestedAt!=="string" ||
      !Number.isFinite(Date.parse(payload.expectedRequestedAt))||
      (payload.expectedRequestId!==undefined&&
        (typeof payload.expectedRequestId!=="string"||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
          .test(payload.expectedRequestId))))
      return fail("Refresh the queue and select the exact staff request.",428);
    const expected:StaffRequestReview={
      role:payload.expectedRole,
      requestedAt:payload.expectedRequestedAt,
      requestId:payload.expectedRequestId as string|undefined,
    };
    if(!matchesReviewedStaffRequest(current,expected))
      return fail("This staff request changed since review. Refresh the approval queue.",409);
    return json({request:await markStaffRequest(id,"declined",actor.id,expected)});
  }catch(error){
    return fail(error instanceof ApplicationError?error.message:
      "Could not review staff request.",
      error instanceof ApplicationError?error.status:503);
  }
}
