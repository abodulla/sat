import { loggedInAccount } from "@/lib/cloud";
import { getRoomForUser, userClassrooms } from "@/lib/classrooms";
import { projectStudentAssignments, type StudentAssignmentDirectory } from "@/lib/domain/student-assignments";
import { accountContextConflict, fail, json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** All approved classes, with only the learner's own submission metadata.
 * Authorization is rechecked after enumeration, even if membership changed.
 */
export async function GET(request: Request) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in required.", 401);
    const conflict = accountContextConflict(request, user.id);
    if (conflict) return conflict;
    if (user.role !== "student") return fail("Student access required.", 403);
    const summaries = await userClassrooms(user);
    const approved = summaries.filter(summary => summary.role === "student" && summary.status === "approved");
    const results = await Promise.allSettled(approved.map(async summary => {
      const { room, role } = await getRoomForUser(summary.id, user);
      if (role !== "student" || room.id !== summary.id) throw Error("Classroom access changed.");
      return room;
    }));
    const rooms = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
    const unavailableCount = approved.length - rooms.length;
    if (unavailableCount && !rooms.length) return fail("Your classroom assignments are temporarily unavailable. Refresh to try again.", 503);
    const result: StudentAssignmentDirectory = {
      assignments: projectStudentAssignments(rooms, user.id),
      classrooms: rooms.map(room => ({ id: room.id, name: room.name })).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
      pendingEnrollmentCount: summaries.filter(summary => summary.role === "student" && summary.status === "pending").length,
      unavailableCount,
      asOf: new Date().toISOString(),
    };
    return json(result);
  } catch {
    return fail("Could not load your classroom assignments.", 503);
  }
}
