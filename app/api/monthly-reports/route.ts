import type { NextRequest } from "next/server";
import { familyRequest } from "@/lib/server/monthly-reports";
export const dynamic = "force-dynamic";
export const GET = (request: NextRequest) => familyRequest(request, true);
export const POST = GET;
