import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import {
  downloadClassroomFile,
  deleteClassroomFile,
  changeClassroomFileAccess,
} from "@/lib/server/classroom-files";
import { ApplicationError } from "@/lib/server/errors";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type RouteContext = { params: Promise<{ id: string; fileId: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to continue.", 401);
    const { id, fileId } = await params;
    const paramsUrl=new URL(request.url).searchParams;
    const { metadata, bytes } = await downloadClassroomFile(id, fileId, user,
      paramsUrl.get("revision"),paramsUrl.has("cover")?{id:paramsUrl.get("cover")!,center:paramsUrl.get("center")??""}:undefined);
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

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  if (!sameOrigin(request)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to continue.", 401);
    const conflict = accountContextConflict(request, user.id);
    if (conflict) return conflict;
    const { id, fileId } = await params;
    const file = await changeClassroomFileAccess(id, fileId, user, await body(request, 500));
    return json({file});
  } catch (error) {
    return error instanceof ApplicationError ? fail(error.message, error.status)
      : fail("Unable to update sharing.", 400);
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
