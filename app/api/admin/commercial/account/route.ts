import type { NextRequest } from "next/server";
import { entitlements } from "@/lib/server/entitlements";
import {
  commercialBody,
  commercialRequest,
} from "@/lib/server/entitlements/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return commercialRequest(request, { admin: true }, (actor) =>
    entitlements.adminAccount(actor, request.nextUrl.searchParams.get("id")),
  );
}

export function PUT(request: NextRequest) {
  return commercialRequest(
    request,
    { write: true, admin: true },
    async (actor) =>
      entitlements.updateAccount(actor, await commercialBody(request)),
  );
}
