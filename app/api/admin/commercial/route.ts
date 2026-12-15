import type { NextRequest } from "next/server";
import { entitlements } from "@/lib/server/entitlements";
import {
  commercialBody,
  commercialRequest,
} from "@/lib/server/entitlements/http";
import {
  METERED_FEATURES,
  STANDARD_FEATURES,
} from "@/lib/server/entitlements/policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return commercialRequest(request, { admin: true }, async (actor) => ({
    ...(await entitlements.adminCatalog(actor)),
    meteredFeatures: METERED_FEATURES,
    standardFeatures: STANDARD_FEATURES,
  }));
}

export function PUT(request: NextRequest) {
  return commercialRequest(
    request,
    { write: true, admin: true },
    async (actor) =>
      entitlements.saveCatalog(actor, await commercialBody(request)),
  );
}
