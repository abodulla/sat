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
  const origin = req.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== req.headers.get("host")) return false;
    } catch {
      return false;
    }
  }
  return req.headers.get("x-sat-request") === "1";
}
export async function body(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > 250000) throw new Error("Request too large.");
  return JSON.parse(raw || "{}") as Record<string, unknown>;
}
