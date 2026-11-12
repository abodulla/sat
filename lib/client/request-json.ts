import { request } from "./api.ts";

/**
 * An exam-specific convenience wrapper over the single shared HTTP transport.
 * All requests retain the same-origin request header and consistent API errors.
 */
export function createJsonApi(
  fallbackError: string,
  fetcher?: typeof fetch,
) {
  return <T>(url: string, payload?: unknown): Promise<T> =>
    request<T>(url, payload === undefined ? "GET" : "POST", payload, {
      fallbackError,
      fetcher,
    });
}
