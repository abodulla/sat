import type { NextRequest } from "next/server";
import {
  commercialBody,
  commercialRequest,
} from "@/lib/server/entitlements/http";
import { licensePlanning } from "@/lib/server/entitlements/licensing";
import { loggedInAccount } from "@/lib/server/auth/sessions";
import { storage } from "@/lib/server/storage";
import { resolvedAccountRole, type Account } from "@/lib/server/auth/accounts";
import { centerRestricted } from "@/lib/domain/center-review";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function currentAdmin(id: string) {
  const actor = await loggedInAccount();
  return actor?.id === id && actor.role === "admin";
}

async function validCenter(id: string) {
  const center = await storage.get<Account>("user:" + id);
  return (
    !!center &&
    center.id === id &&
    !center.deletedAt &&
    !center.suspended &&
    !centerRestricted(center) &&
    (await resolvedAccountRole(center)) === "center"
  );
}

export function GET(request: NextRequest) {
  return commercialRequest(request, { admin: true }, (actor) =>
    licensePlanning(storage, actor, validCenter, currentAdmin),
  );
}

export function PUT(request: NextRequest) {
  return commercialRequest(
    request,
    { admin: true, write: true },
    async (actor) =>
      licensePlanning(
        storage,
        actor,
        validCenter,
        currentAdmin,
        await commercialBody(request),
      ),
  );
}
