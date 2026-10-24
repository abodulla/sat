import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import {
  createClassroom,
  joinClassroom,
  userClassrooms,
} from "@/lib/classrooms";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { canCreateClassroom, canJoinClassroom } from "@/lib/roles";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to access classrooms.", 401);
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
    const input = await body(req);
    if (input.action === "create") {
      if (!canCreateClassroom(user.role))
        return fail("Only instructors can create classrooms.", 403);
      const room = await createClassroom(
        user,
        String(input.name ?? "").trim(),
        String(input.description ?? "").trim(),
      );
      return json({ id: room.id, code: room.code }, 201);
    }
    if (input.action === "join") {
      if (!canJoinClassroom(user.role))
        return fail("Only students can join classrooms.", 403);
      const room = await joinClassroom(user, String(input.code ?? ""));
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
      400,
    );
  }
}
