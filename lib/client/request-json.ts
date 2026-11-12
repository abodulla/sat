/**
 * Shared same-origin JSON transport for exam workspaces.
 * Keep the custom request header: the server requires it on state-changing requests.
 */
export function createJsonApi(
  fallbackError: string,
  fetcher: typeof fetch = fetch,
) {
  return async function requestJson<T>(
    url: string,
    payload?: unknown,
  ): Promise<T> {
    const hasPayload = payload !== undefined;
    const response = await fetcher(url, {
      method: hasPayload ? "POST" : "GET",
      cache: "no-store",
      headers: {
        "X-SAT-Request": "1",
        ...(hasPayload ? { "Content-Type": "application/json" } : {}),
      },
      ...(hasPayload ? { body: JSON.stringify(payload) } : {}),
    });
    const data = (await response.json()) as T & { error?: string };
    if (!response.ok) throw new Error(data.error ?? fallbackError);
    return data;
  };
}
