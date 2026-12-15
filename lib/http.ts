import { NextRequest, NextResponse } from "next/server";
export function fail(error: string, status = 400) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
export function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
export function sameOrigin(req: NextRequest) {
  if (req.headers.get("x-sat-request") !== "1") return false;
  const origin = req.headers.get("origin");
  if (origin === null) return true;
  const host = req.headers.get("host");
  if (!host) return false;
  try {
    // Next can replace the request URL's hostname with its listening
    // hostname. Use the HTTP authority and Next's request protocol.
    return origin === new URL(req.nextUrl.protocol + "//" + host).origin;
  } catch {
    return false;
  }
}
/** A stale tab can share a new session cookie with the tab that signed in. */
export function accountContextConflict(req: Request, accountId: string) {
  const expectedAccountId = req.headers.get("x-sat-account");
  return expectedAccountId !== null && expectedAccountId !== accountId
    ? fail(
        "The signed-in account changed. Reopen the workspace for the correct account.",
        409,
      )
    : null;
}
export async function body(
  req: NextRequest,
  maxBytes = 250000,
): Promise<Record<string, unknown>> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes)
    throw new Error("Request too large.");
  const reader = req.body?.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        throw new Error("Request too large.");
      }
      chunks.push(value);
    }
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes) || "{}");
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    throw new Error("Request body must be a JSON object.");
  return parsed as Record<string, unknown>;
}
