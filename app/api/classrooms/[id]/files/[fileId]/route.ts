import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { fail, json, sameOrigin } from "@/lib/http";
import {
  downloadClassroomFile,
  deleteClassroomFile,
} from "@/lib/server/classroom-files";
import { ApplicationError } from "@/lib/server/errors";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type RouteContext = { params: Promise<{ id: string; fileId: string }> };

export async function GET(_: Request, { params }: RouteContext) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to continue.", 401);
    const { id, fileId } = await params;
    const { metadata, bytes } = await downloadClassroomFile(id, fileId, user);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": metadata.contentType,
        "Content-Length": String(metadata.size),
        "Content-Disposition": `attachment; filename="${metadata.name}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : "File is unavailable.",
      error instanceof ApplicationError ? error.status : 400,
    );
  }
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  if (!sameOrigin(request)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to continue.", 401);
    const { id, fileId } = await params;
    await deleteClassroomFile(id, fileId, user);
    return json({ ok: true });
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : "Unable to remove file.",
      error instanceof ApplicationError ? error.status : 400,
    );
  }
}
