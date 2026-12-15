import { ApplicationError } from "@/lib/server/errors";
import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { addAssignment, getRoomForUser } from "@/lib/classrooms";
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
    if (user.role !== "instructor" || role !== "teacher")
      return fail("Instructor access only.", 403);
    const input = await body(req);
    const assignment = await addAssignment(room, user, input);
    return json({ id: assignment.id }, 201);
  } catch (e) {
    return fail(
      e instanceof Error ? e.message : "Unable to create assignment.",
      e instanceof ApplicationError ? e.status : 400,
    );
  }
}
