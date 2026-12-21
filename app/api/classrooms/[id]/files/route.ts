import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { getRoomForUser } from "@/lib/classrooms";
import { fail, json, sameOrigin } from "@/lib/http";
import { requireClassroomOwner } from "@/lib/server/classroom-access";
import {
  readLessonUpload,
  uploadClassroomFile,
} from "@/lib/server/classroom-files";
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
    const { id } = await params;
    const { room } = await getRoomForUser(id, user);
    requireClassroomOwner(room, user);
    const { file, material } = await readLessonUpload(request);
    return json({ file: await uploadClassroomFile(id, user, file, material) }, 201);
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : "Unable to upload file.",
      error instanceof ApplicationError ? error.status : 400,
    );
  }
}
