import type { NextRequest } from "next/server";
import { entitlements } from "@/lib/server/entitlements";
import { commercialRequest } from "@/lib/server/entitlements/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return commercialRequest(request, {}, (actor) =>
    entitlements.snapshot(actor),
  );
}
