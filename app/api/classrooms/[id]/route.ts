import { loggedInAccount } from "@/lib/cloud";
import { getRoomForUser, safeRoom } from "@/lib/classrooms";
import { accountContextConflict, fail, json } from "@/lib/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to continue.", 401);
    const conflict = accountContextConflict(request, user.id);
    if (conflict) return conflict;
    const { id } = await params;
    const { room, role } = await getRoomForUser(id, user);
    return json({ room: safeRoom(room, role, user.id) });
  } catch (e) {
    return fail(
      e instanceof Error ? e.message : "Classroom is unavailable.",
      403,
    );
  }
}
