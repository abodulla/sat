// The offline entry point may reopen an existing student tab. It never signs
// anyone in or authorizes a request. Private records are outside Cache Storage.
const tab = "sat-practice-tab-v1";
const shell = "/offline-practice";

export function setOfflineOwner(owner: string | null) {
  try {
    if (owner) sessionStorage.setItem(tab, owner);
    else sessionStorage.removeItem(tab);
  } catch {
    /* Online practice remains usable with storage restricted. */
  }
}

export function offlineOwner() {
  try {
    return sessionStorage.getItem(tab);
  } catch {
    return null;
  }
}

export async function prepareOfflineShell() {
  if (!offlineOwner())
    throw Error("Allow storage in this tab to download practice.");
  if (!("serviceWorker" in navigator) || !window.isSecureContext)
    throw Error(
      "Offline downloads need a secure connection and service worker support.",
    );
  const root = document.querySelector(".role-layout");
  sessionStorage.setItem(
    "sat-practice-theme",
    root?.getAttribute("data-workspace-theme") ?? "light",
  );
  sessionStorage.setItem(
    "sat-practice-mode",
    root?.getAttribute("data-workspace-variant") ?? "ai",
  );
  await navigator.serviceWorker.register("/sat-practice-worker.js");
  await navigator.serviceWorker.ready;
  const response = await fetch(shell, {
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok)
    throw Error("Could not prepare offline practice. Try again online.");
  const page = new DOMParser().parseFromString(
    await response.clone().text(),
    "text/html",
  );
  const files = new Set<string>();
  for (const node of page.querySelectorAll(
    "script[src],link[rel=stylesheet]",
  )) {
    const path = node.getAttribute("src") ?? node.getAttribute("href");
    if (path?.startsWith("/_next/static/")) files.add(path);
  }
  if (!files.size || !page.querySelector("[data-offline-shell]"))
    throw Error("The offline page is unavailable. Try again after reloading.");
  const cache = await caches.open("sat-practice-shell-v1");
  // Publish the entry document last, after every required file is available.
  await cache.addAll(
    [...files].map((url) => new Request(url, { credentials: "omit" })),
  );
  await cache.put(shell, response);
}
