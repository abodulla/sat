/** Preserve status codes so 409 conflicts never look like transient network errors. */
export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}
// Bind requests from the mounted workspace to the identity that rendered it.
// Sign-in and session probes must observe the actual cookie after a tab switch.
export function workspaceOwner() {
  return typeof document==="undefined" ? undefined :
    document.querySelector<HTMLElement>("[data-session-owner]")?.dataset.sessionOwner;
}
/** Shared browser HTTP adapter. Keeps request verification and error handling consistent. */
export async function request<T>(
  url: string,
  method = "GET",
  payload?: unknown,
  options: { fallbackError?: string; fetcher?: typeof fetch; timeoutMs?: number; accountId?: string } = {},
): Promise<T> {
  const owner = url.startsWith("/api/") && !url.startsWith("/api/auth/") ? workspaceOwner() : undefined;
  const response = await (options.fetcher ?? fetch)(url, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    ...(options.timeoutMs && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? {signal: AbortSignal.timeout(options.timeoutMs)} : {}),
    headers: {
      "X-SAT-Request": "1",
      ...(owner ? {"X-SAT-Owner": owner} : {}),
      ...(options.accountId ? { "X-SAT-Account": options.accountId } : {}),
      ...(payload === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });
  const result = await response.json().catch(() => ({}));
  if (owner && owner !== workspaceOwner()) throw new ApiError("Workspace changed.",409);
  if (response.status === 401 && typeof window !== "undefined" && (owner || options.accountId || url === "/api/workspace"))
    window.dispatchEvent(new Event("sat-session-expired"));
  if (!response.ok)
    throw new ApiError(result.error ?? options.fallbackError ?? `Request failed (${response.status}).`, response.status);
  return result as T;
}
