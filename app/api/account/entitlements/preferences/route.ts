import type { NextRequest } from "next/server";
import { entitlements } from "@/lib/server/entitlements";
import {
  commercialBody,
  commercialRequest,
} from "@/lib/server/entitlements/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function PUT(request: NextRequest) {
  return commercialRequest(request, { write: true }, async (actor) =>
    entitlements.savePreferences(actor, await commercialBody(request)),
  );
}
