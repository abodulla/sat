import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import {
  getClassroomMessageThread,
  listClassroomMessageThreads,
  sendClassroomDirectMessage,
} from "@/lib/server/classroom-messages";
import { ApplicationError } from "@/lib/server/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorResponse(error: unknown) {
  return fail(
    error instanceof Error ? error.message : "Classroom messages are unavailable.",
    error instanceof ApplicationError ? error.status : 400,
  );
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to access messages.", 401);
    const conflict = accountContextConflict(request, user.id);
    if (conflict) return conflict;
    const { id } = await params;
    if (!/^[a-f\d-]{36}$/i.test(id)) return fail("Invalid classroom.", 400);
    const studentId = request.nextUrl.searchParams.get("studentId") ?? undefined;
    if (user.role === "instructor" && !studentId) {
      return json({ conversations: await listClassroomMessageThreads(id, user), viewerId: user.id });
    }
    const preview = request.nextUrl.searchParams.get("preview") === "1";
    const result = await getClassroomMessageThread(
      id, user, studentId, !preview && sameOrigin(request),
    );
    return json({ ...result, viewerId: user.id });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!sameOrigin(request)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to send messages.", 401);
    const conflict = accountContextConflict(request, user.id);
    if (conflict) return conflict;
    const input = await body(request, 8 * 1024);
    const { id } = await params;
    if (!/^[a-f\d-]{36}$/i.test(id)) return fail("Invalid classroom.", 400);
    const result = await sendClassroomDirectMessage(id, user, input);
    return json({ ok: true, message: result.message }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
