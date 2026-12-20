import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import {
  createClassroom,
  joinClassroom,
  userClassrooms,
  previewClassroomJoin,
} from "@/lib/classrooms";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import { canCreateClassroom, canJoinClassroom } from "@/lib/roles";
import { ApplicationError } from "@/lib/server/errors";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to access classrooms.", 401);
    const conflict = accountContextConflict(request, user.id);
    if (conflict) return conflict;
    return json({ classrooms: await userClassrooms(user) });
  } catch {
    return fail("Classrooms are unavailable.", 503);
  }
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to use classrooms.", 401);
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    const input = await body(req);
    if (input.action === "create") {
      if (!canCreateClassroom(user.role))
        return fail("Only instructors can create classrooms.", 403);
      const room = await createClassroom(
        user,
        String(input.name ?? "").trim(),
        String(input.description ?? "").trim(),
        undefined, input.individual === true, input.operation,
      );
      return json({ id: room.id, code: room.code }, 201);
    }
    if (input.action === "join-preview") {
      if (!canJoinClassroom(user.role))
        return fail("Only students can preview classroom enrollment.", 403);
      return json({
        preview: await previewClassroomJoin(user, String(input.code ?? "")),
      });
    }
    if (input.action === "join") {
      if (!canJoinClassroom(user.role))
        return fail("Only students can join classrooms.", 403);
      const room = await joinClassroom(
        user,
        String(input.code ?? ""),
        input.centerConsent,
      );
      return json(
        {
          id: room.id,
          status: room.members.some((member) => member.id === user.id)
            ? "approved"
            : "pending",
        },
        200,
      );
    }
    return fail("Unknown action.");
  } catch (e) {
    return fail(
      e instanceof Error ? e.message : "Unable to save classroom.",
      e instanceof ApplicationError ? e.status : 400,
    );
  }
}
