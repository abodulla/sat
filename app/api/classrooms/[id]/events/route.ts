import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { mutateClassroomEvent } from "@/lib/classrooms";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";

export const runtime="nodejs";
export const dynamic="force-dynamic";

export async function POST(
  request: NextRequest,
  {params}:{params:Promise<{id:string}>},
) {
  if (!sameOrigin(request)) return fail("Request verification failed.",403);
  try {
    const user=await loggedInAccount();
    if (!user) return fail("Sign in to manage the calendar.",401);
    const {id}=await params;
    if (!/^[a-f\d-]{36}$/i.test(id)) return fail("Invalid classroom.",400);
    const input=await body(request,4096);
    const event=await mutateClassroomEvent(id,user,input);
    return json({ok:true,event});
  } catch(error) {
    return fail(error instanceof Error?error.message:"Calendar update failed.",
      error instanceof ApplicationError?error.status:400);
  }
}
