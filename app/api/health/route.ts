import { NextResponse } from "next/server";
import { cloudEnabled, cloudProvider, checkStorage } from "@/lib/cloud";
import { logServiceWarning } from "@/lib/server/service-monitoring";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  let storageConnected = false;
  try {
    storageConnected = await checkStorage();
  } catch {
    /* Do not expose provider secrets or internal errors. */
  }
  if (!storageConnected) logServiceWarning("account-storage-unavailable");
  return NextResponse.json(
    {
      status: storageConnected ? "ok" : "degraded",
      service: "SAT Studio Next",
      accountsEnabled: cloudEnabled,
      storageConnected,
      storageProvider: cloudProvider,
    },
    {
      status: storageConnected ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
