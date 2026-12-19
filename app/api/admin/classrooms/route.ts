import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import {ApplicationError} from "@/lib/server/errors";
import { listAdminClassrooms,resolveClassroomRelationship } from "@/lib/classrooms";
import { fail, json, sameOrigin, body } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin") return fail("Administrator access required.", 403);

    const raw = req.nextUrl.searchParams.get("page") ?? "0";
    if (!/^(0|[1-9]\d{0,3})$/.test(raw))
      return fail("Invalid directory page.", 400);

    return json(await listAdminClassrooms(Number(raw), 10));
  } catch {
    return fail("Classroom directory temporarily unavailable.", 503);
  }
}

export async function POST(req:NextRequest) {
  if(!sameOrigin(req))return fail("Request verification failed.",403);
  try{
    const actor=await loggedInAccount();
    if(!actor)return fail("Sign in required.",401);
    if(actor.role!=="admin")return fail("Administrator access required.",403);
    if(req.headers.get("x-sat-account")!==actor.id)return fail("Reopen your account.",409);
    return json(await resolveClassroomRelationship(actor,await body(req,2048)));
  }catch(error){
    return error instanceof ApplicationError?fail(error.message,error.status):fail("Resolution unavailable. Reload to check the decision.",503);
  }
}
