import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { reviewMembership } from "@/lib/classrooms";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!sameOrigin(request)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to continue.", 401);
    const conflict = accountContextConflict(request, user.id);
    if (conflict) return conflict;
    const input = await body(request);
    if (
      typeof input.studentId !== "string" ||
      typeof input.action !== "string" || !["approve", "reject", "remove"].includes(input.action)
    ) {
      return fail("Choose a student request and approve or reject it.", 400);
    }
    const { id } = await params;
    await reviewMembership(
      id,
      user,
      input.studentId,
      input.action as "approve" | "reject" | "remove",
      input.joinedAt,
    );
    return json({ ok: true });
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : "Unable to review this request.",
      error instanceof ApplicationError ? error.status : 400,
    );
  }
}
