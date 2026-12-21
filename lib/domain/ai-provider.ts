type ProviderEnvironment = Record<string, string | undefined>;

export type ChatCompletionProvider = {
  endpoint: string;
  token: string;
  model: string;
};

export function gatewayChatProvider(
  env: ProviderEnvironment,
  model: string,
): ChatCompletionProvider | null {
  const token = env.AI_GATEWAY_API_KEY || env.VERCEL_OIDC_TOKEN;
  if (!token) return null;
  return {
    endpoint: "https://ai-gateway.vercel.sh/v1/chat/completions",
    token,
    model,
  };
}

export function tutorChatProvider(
  env: ProviderEnvironment,
): ChatCompletionProvider | null {
  const gatewayModel = env.AI_TUTOR_GATEWAY_MODEL?.trim();
  if (gatewayModel) return gatewayChatProvider(env, gatewayModel);

  const token = env.OPENAI_API_KEY;
  if (!token) return null;
  return {
    endpoint: "https://api.openai.com/v1/chat/completions",
    token,
    model: env.OPENAI_MODEL || "gpt-4.1-mini",
  };
}
