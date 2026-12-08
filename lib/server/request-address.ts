import { isIP } from "node:net";

export function requestAddress(
  request: Request,
  onVercel = process.env.VERCEL === "1",
  trustProxy = process.env.SAT_TRUST_PROXY_HEADERS === "1",
) {
  // Vercel sets its own forwarding header. Self-hosted deployments opt in
  // only when ingress replaces forwarding headers and Next.js is private.
  const headers = request.headers;
  const candidates = onVercel
    ? [headers.get("x-vercel-forwarded-for")]
    : trustProxy
      ? [headers.get("x-real-ip"), headers.get("x-forwarded-for")]
      : [];
  for (const header of candidates) {
    const address = header?.split(",")[0]?.trim();
    if (address && isIP(address)) return address;
  }
  return "unknown";
}
