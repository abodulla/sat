import { usableModelText, type ChatCompletionProvider } from "./ai-provider.ts";
import type {
  AgentModelCall,
  AgentModelResponse,
  AgentToolCall,
} from "./study-agent.ts";

/**
 * OpenAI-compatible model transport. The actual model request is HTTP,
 * and tests can inject a local fake transport without model credits.
 * This adapter does not access or mutate the student's workspace.
 */
export function createAgentModelCall(
  provider: ChatCompletionProvider,
  tools: readonly unknown[],
  fetcher: typeof fetch = fetch,
  observe?: (payload: unknown) => Promise<void>,
): AgentModelCall {
  return async (messages, toolChoice): Promise<AgentModelResponse> => {
    const response = await fetcher(provider.endpoint, {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + provider.token,
      },
      body: JSON.stringify({
        model: provider.model,
        messages,
        tools,
        tool_choice: toolChoice,
        max_completion_tokens: 1300,
        parallel_tool_calls: true,
      }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!response.ok)
      throw Error("The AI model service is unavailable or out of credits.");
    const payload = await response.json() as {
      choices?: {
        message?: {
          content?: string | null;
          tool_calls?: AgentToolCall[];
        };
      }[];
    };
    const message = payload.choices?.[0]?.message;
    const calls = message?.tool_calls;
    if (!message || (calls !== undefined && !Array.isArray(calls)) ||
        (calls?.length
          ? toolChoice === "none" || calls.length > 4 || calls.some(call =>
            !call?.id || call.type !== "function" || !call.function?.name ||
            typeof call.function.arguments !== "string")
          : toolChoice === "required" || !usableModelText(message.content)))
      throw Error("The AI model returned no usable response.");
    await observe?.(payload);
    return {
      content: typeof message.content === "string" ? message.content : null,
      ...(Array.isArray(message.tool_calls) ? {
        tool_calls: message.tool_calls,
      } : {}),
    };
  };
}
