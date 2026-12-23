// Public application code only. Never intercept an API call, account page,
// verification link, payment return or authentication request.
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || request.method !== "GET") return;
  const practice =
    request.mode === "navigate" &&
    ((url.pathname === "/" && url.search === "?view=practice") ||
      (url.pathname === "/offline-practice" && !url.search));
  if (!practice && !url.pathname.startsWith("/_next/static/")) return;
  event.respondWith(
    (async () => {
      if (practice && self.navigator.onLine) {
        try {
          return await fetch(request, { cache: "no-store" });
        } catch {
          /* Connection interrupted before the browser went offline. */
        }
      }
      const cache = await caches.open("sat-practice-shell-v1");
      const fallback = await cache.match(
        practice ? "/offline-practice" : request,
      );
      if (fallback) return fallback;
      return fetch(request);
    })(),
  );
});
