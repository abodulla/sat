import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/server/auth/sessions";
import { watchFamily } from "@/lib/server/family-updates";
import { fail, sameOrigin } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Authenticated, account-bound invalidations. Never put an identity, grant or
 * learner record in a URL, event or browser cache. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  const account = await loggedInAccount().catch(() => null);
  if (!account) return fail("Sign in required.", 401);
  if (account.role !== "parent") return fail("Guardian access required.", 403);
  if (req.headers.get("x-sat-account") !== account.id)
    return fail("Reopen your account.", 409);
  const lifetime = new AbortController();
  const stop = () => lifetime.abort();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder();
      const signal = AbortSignal.any([
        req.signal,
        lifetime.signal,
        AbortSignal.timeout(54_000),
      ]);
      let ready = false;
      let checking = false;
      function send(event: "ready" | "changed" | "pulse") {
        if (signal.aborted) return;
        if (event === "ready") ready = true;
        if (ready)
          controller.enqueue(encoder.encode("data: " + event + "\n\n"));
      }
      const handshake = setTimeout(() => {
        if (!ready) stop();
      }, 8000);
      const heartbeat = setInterval(async () => {
        if (checking || !ready) return;
        checking = true;
        try {
          const current = await loggedInAccount();
          if (current?.id !== account.id || current.role !== "parent")
            return stop();
          send("pulse");
        } catch {
          stop();
        } finally {
          checking = false;
        }
      }, 5000);
      const close = () => {
        clearInterval(heartbeat);
        clearTimeout(handshake);
        try {
          controller.close();
        } catch {
          /* Already cancelled by the browser. */
        }
      };
      if (signal.aborted) return close();
      signal.addEventListener("abort", close, { once: true });
      void watchFamily(account.id, signal, send).then(stop, stop);
    },
    cancel: stop,
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
      "Content-Encoding": "identity",
    },
  });
}
