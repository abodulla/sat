export const englishInstruction =
  "Respond only in English, even if the user, history or reference material uses or requests another language. Write all explanations, hints, summaries, recommendations and proposed task titles in English. Use Western digits and preserve mathematical notation.";

// Check generated prose only. User input, names, records and tool data stay intact.
export function usableModelText(value: unknown): value is string {
  return typeof value === "string" && !!value.trim() &&
    !/\p{Script=Arabic}|(?![\p{Script=Latin}\p{Script=Greek}\p{Script=Common}])\p{Letter}|(?![0-9])\p{Decimal_Number}/u.test(value);
}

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
  if (!env.VERCEL && env.SAT_TUTOR_TEST_MODE==="isolated-http-fixture" &&
      env.SAT_AGENT_TEST_MODE==="isolated-http-fixture") {
    const endpoint=env.SAT_AGENT_FIXTURE_URL;
    if(!endpoint || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/v1\/chat\/completions$/.test(endpoint))return null;
    return {endpoint,token:"isolated-fixture-only",model:"sat-fixture-tutor"};
  }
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
