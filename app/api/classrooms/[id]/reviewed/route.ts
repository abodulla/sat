import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { getRoomForUser } from "@/lib/classrooms";
import { recordReview } from "@/lib/server/learning-analytics";
import { releasedWork } from "@/lib/domain/teaching-evidence";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  const actor = await loggedInAccount();
  if (
    !actor ||
    actor.role !== "student" ||
    req.headers.get("x-sat-account") !== actor.id
  )
    return fail("Open your own classroom.", 403);
  const { id } = await params;
  try {
    const { submission } = await body(req, 256);
    const { room, role } = await getRoomForUser(id, actor);
    if (
      role !== "student" ||
      typeof submission !== "string" ||
      !releasedWork(room).some(
        (s) => s.id === submission && s.studentId === actor.id,
      )
    )
      return fail("Result unavailable.", 403);
    await recordReview(room.id, submission);
    return json({ recorded: true });
  } catch {
    return fail("Result unavailable.", 403);
  }
}
