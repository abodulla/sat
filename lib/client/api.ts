/** Preserve status codes so 409 conflicts never look like transient network errors. */
export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}
/** Shared browser HTTP adapter. Keeps request verification and error handling consistent. */
export async function request<T>(
  url: string,
  method = "GET",
  payload?: unknown,
  options: { fallbackError?: string; fetcher?: typeof fetch; timeoutMs?: number; accountId?: string } = {},
): Promise<T> {
  const response = await (options.fetcher ?? fetch)(url, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    ...(options.timeoutMs && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? {signal: AbortSignal.timeout(options.timeoutMs)} : {}),
    headers: {
      "X-SAT-Request": "1",
      ...(options.accountId ? { "X-SAT-Account": options.accountId } : {}),
      ...(payload === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401 && typeof window !== "undefined" && (options.accountId || url === "/api/workspace"))
    window.dispatchEvent(new Event("sat-session-expired"));
  if (!response.ok)
    throw new ApiError(result.error ?? options.fallbackError ?? `Request failed (${response.status}).`, response.status);
  return result as T;
}
