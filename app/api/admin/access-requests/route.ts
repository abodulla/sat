import {NextRequest} from "next/server";
import {loggedInAccount} from "@/lib/cloud";
import {isPrimaryAdminId} from "@/lib/domain/admin-access";
import {readStaffRequest,markStaffRequest,listPendingStaffRequests} from "@/lib/server/staff-requests";
import {body,fail,json,sameOrigin} from "@/lib/http";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const primary=(id:string)=>isPrimaryAdminId(id,process.env.SAT_ADMIN_ACCOUNT_IDS,process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID);
export async function GET(){
  try{
    const actor=await loggedInAccount();
    if(!actor)return fail("Sign in required.",401);
    if(actor.role!=="admin")return fail("Administrator access required.",403);
    return json(await listPendingStaffRequests(primary(actor.id)));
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
    return json({request:await markStaffRequest(id,"declined",actor.id)});
  }catch{return fail("Could not review staff request.",503);}
}
