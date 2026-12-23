import { ApplicationError } from "@/lib/server/errors";
import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { getRoomForUser, startAttempt, saveAttemptResponse, submitAttempt } from "@/lib/classrooms";
import { accountContextConflict, fail, json, body, sameOrigin } from "@/lib/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to continue.", 401);
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    const { id } = await params;
    const { room, role } = await getRoomForUser(id, user);
    if (user.role !== "student" || role !== "student")
      return fail("Student access only.", 403);
    const input = await body(req);
    const assignmentId = String(input.assignmentId ?? "");
    if (input.action === "start")
      return json(await startAttempt(room, user, assignmentId));
    if (input.action === "save")
      return json({ saved: await saveAttemptResponse(
        room,user,assignmentId,input.questionId,input.answer,input.round,
      ) });
    if (input.action === "submit")
      return json({
        submission: await submitAttempt(
          room,
          user,
          assignmentId,
          input.answers as { id: string; answer: number | string }[],
          input.optInLeaderboard === true,
          String(input.alias ?? ""),input.round,
        ),
      });
    return fail("Unknown attempt action.");
  } catch (e) {
    return fail(
      e instanceof Error ? e.message : "Unable to process attempt.",
      e instanceof ApplicationError ? e.status : 400,
    );
  }
}
