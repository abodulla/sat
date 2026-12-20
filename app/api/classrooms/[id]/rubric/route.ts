import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { saveSubmissionRubric } from "@/lib/classrooms";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}) {
  if(!sameOrigin(request))return fail("Request verification failed.",403);
  try{
    const user=await loggedInAccount();
    if(!user)return fail("Sign in to assess a submission.",401);
    const conflict=accountContextConflict(request,user.id);
  if(conflict)return conflict;
  const {id}=await params;
    if(!/^[a-f\d-]{36}$/i.test(id))return fail("Invalid classroom.",400);
    const input=await body(request,4096);
    const assessment=await saveSubmissionRubric(id,user,input.submissionId,{
      scores:input.scores,comment:input.comment,
      expectedRubricRevision:input.expectedRubricRevision,
    });
    return json({ok:true,assessment});
  }catch(error){
    return fail(error instanceof Error?error.message:"Could not grade submission.",
      error instanceof ApplicationError?error.status:400);
  }
}
