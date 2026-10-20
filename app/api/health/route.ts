import { NextResponse } from "next/server";
import { cloudEnabled, cloudProvider, checkStorage } from "@/lib/cloud";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  let storageConnected = false;
  try {
    storageConnected = await checkStorage();
  } catch {
    /* Do not expose provider secrets or internal errors. */
  }
  return NextResponse.json(
    {
      status: storageConnected || !cloudEnabled ? "ok" : "degraded",
      service: "SAT Studio Next",
      accountsEnabled: cloudEnabled,
      storageConnected,
      storageProvider: cloudProvider,
    },
    {
      status: storageConnected || !cloudEnabled ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
