import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { saveSubmissionFeedback } from "@/lib/classrooms";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(
 req: NextRequest,
 { params }: { params: Promise<{id:string}> }
) {
 if (!sameOrigin(req)) return fail("Request verification failed.",403);
 try {
  const user=await loggedInAccount();
  if(!user)return fail("Sign in to continue.",401);
  const conflict=accountContextConflict(req,user.id);
  if(conflict)return conflict;
  const {id}=await params;
  const input=await body(req);
  const feedback=await saveSubmissionFeedback(
   id,user,String(input.submissionId ?? ""),input.feedback,input.expectedFeedbackRevision,
  );
  return json({feedback});
 } catch(error) {
  return fail(error instanceof Error ? error.message : "Could not save feedback.",
    error instanceof ApplicationError ? error.status :
    error instanceof TypeError || error instanceof Error ? 400 : 500);
 }
}
