import { entitlementFailure, requireFeature, verifyMeteredRead } from "@/lib/server/entitlements/http";
import { loggedInAccount } from "@/lib/cloud";
import { getRoomForUser } from "@/lib/classrooms";
import { ApplicationError } from "@/lib/server/errors";
import { buildGradebook, gradebookCsv, type GradebookStatus, type GradebookFeedbackFilter } from "@/lib/domain/gradebook";
import { accountContextConflict, fail } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  {params}:{params:Promise<{id:string}>},
) {
  try {
    const account = await loggedInAccount();
    if (!account) return fail("Sign in to export reports.",401);
    const conflict = accountContextConflict(request, account.id);
    if (conflict) return conflict;
    const {id} = await params;
    if (!/^[a-f\d-]{36}$/i.test(id)) return fail("Invalid classroom.",400);
    const {room,role} = await getRoomForUser(id,account);
    if (role !== "teacher")
      throw new ApplicationError("Only the classroom instructor can export reports.",403);
    const url = new URL(request.url);
    const studentId = url.searchParams.get("studentId") ?? "";
    const assignmentId = url.searchParams.get("assignmentId") ?? "";
    const status = url.searchParams.get("status") ?? "";
    const feedbackStatus = url.searchParams.get("feedbackStatus") ?? "";
    if (studentId.length > 128 || assignmentId.length > 128 ||
        (status && !["submitted","overdue","pending","late","missing","excused","incomplete","ungraded","saved"].includes(status)) ||
        (feedbackStatus && !["missing","provided"].includes(feedbackStatus)) ||
        (studentId && !room.members.some(member=>member.id===studentId)) ||
        (assignmentId && !room.assignments.some(item=>item.id===assignmentId)))
      return fail("Invalid report filters.",400);
    verifyMeteredRead(request);
    await requireFeature(account, "reports.detailed", true);
    const rows = buildGradebook(room,{
      ...(studentId ? {studentId} : {}),
      ...(assignmentId ? {assignmentId} : {}),
      ...(status ? {status:status as GradebookStatus} : {}),
      ...(feedbackStatus ? {feedbackStatus:feedbackStatus as GradebookFeedbackFilter} : {}),
    });
    return new Response(gradebookCsv(rows),{
      status:200,
      headers:{
        "Content-Type":"text/csv; charset=utf-8",
        "Content-Disposition":'attachment; filename="sat-studio-classroom-gradebook.csv"',
        "Cache-Control":"private, no-store, max-age=0",
        "X-Content-Type-Options":"nosniff",
      },
    });
  } catch(error) {
    return entitlementFailure(error) ?? fail(
      error instanceof Error ? error.message : "Classroom report unavailable.",
      error instanceof ApplicationError ? error.status : 403,
    );
  }
}
