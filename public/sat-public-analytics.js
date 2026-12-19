// Load Vercel Web Analytics only on public information pages. The root route
// shares its URL with sign-in, invitation handling and the private workspaces.
(() => {
  const publicPaths = new Set([
    "/about", "/digital-sat", "/families", "/resources", "/students", "/teachers",
  ]);
  function allowed(value) {
    try {
      const url = new URL(value);
      return url.origin === location.origin && publicPaths.has(url.pathname)
        && !url.search && !url.hash;
    } catch {
      return false;
    }
  }
  // A referrer may itself contain a login or invitation URL.
  if (!allowed(location.href) || (document.referrer && !allowed(document.referrer))) return;
  if (window.va || navigator.doNotTrack === "1" || navigator.globalPrivacyControl) return;
  window.va = function () { (window.vaq = window.vaq || []).push(arguments); };
  window.va("beforeSend", (event) => {
    // Validate again after client-side navigation, including back/forward.
    if (event.type !== "pageview" || !allowed(location.href) || !allowed(event.url)) return null;
    return event;
  });
  const script = document.createElement("script");
  script.src = "/_vercel/insights/script.js";
  script.defer = true;
  script.referrerPolicy = "no-referrer";
  document.head.appendChild(script);
})();
