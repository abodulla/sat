import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { markClassroomAttendance } from "@/lib/classrooms";
import { body, fail, json, sameOrigin,accountContextConflict } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}) {
  if(!sameOrigin(request)) return fail("Request verification failed.",403);
  try {
    const user=await loggedInAccount();
    if(!user)return fail("Sign in to record attendance.",401);
    const conflict=accountContextConflict(request,user.id);if(conflict)return conflict;
    const {id}=await params;
    if(!/^[a-f\d-]{36}$/i.test(id))return fail("Invalid classroom.",400);
    const input=await body(request,2048);
    const mark=await markClassroomAttendance(id,user,input);
    return json({ok:true,mark});
  }catch(error){
    return fail(error instanceof Error?error.message:"Attendance update failed.",
      error instanceof ApplicationError?error.status:400);
  }
}
