import { loggedInAccount } from "@/lib/cloud";
import { getRoomForUser, safeRoom } from "@/lib/classrooms";
import { fail, json } from "@/lib/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to continue.", 401);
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
