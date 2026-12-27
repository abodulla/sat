import type { NextRequest } from "next/server";
import { studyAccess } from "@/lib/server/student-entitlements";
import { storage } from "@/lib/server/storage";
import { resolvedAccountRole, type Account } from "@/lib/server/auth/accounts";
import { conflict } from "@/lib/server/entitlements/policy";
import { entitlements } from "@/lib/server/entitlements";
import {
  commercialBody,
  commercialRequest,
} from "@/lib/server/entitlements/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function withCoverage(
  view: Awaited<ReturnType<typeof entitlements.adminAccount>>,
) {
  if (view.access.role !== "student") return view;
  const target = await storage.get<Account>("user:" + view.accountId);
  if (
    !target ||
    target.id !== view.accountId ||
    target.deletedAt ||
    (await resolvedAccountRole(target)) !== "student"
  )
    return conflict("The account changed. Open it again.");
  return { ...view, study: await studyAccess({ ...target, role: "student" }) };
}

export function GET(request: NextRequest) {
  return commercialRequest(request, { admin: true }, (actor) =>
    entitlements
      .adminAccount(actor, request.nextUrl.searchParams.get("id"))
      .then(withCoverage),
  );
}

export function PUT(request: NextRequest) {
  return commercialRequest(
    request,
    { write: true, admin: true },
    async (actor) =>
      entitlements
        .updateAccount(actor, await commercialBody(request))
        .then(withCoverage),
  );
}
