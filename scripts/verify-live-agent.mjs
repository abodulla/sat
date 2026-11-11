/**
 * Explicit, opt-in SAT Studio release check against a real AI provider.
 *
 * No student data, account credentials, or classroom material is sent. The
 * test intentionally requests ONE short tool call with synthetic inputs.
 *
 * Usage:
 *   AI_GATEWAY_API_KEY=... npm run verify:agent-live
 *   OPENAI_API_KEY=... npm run verify:agent-live
 *
 * Never enable in CI with unknown credentials or print provider responses.
 */
const gatewayKey = process.env.AI_GATEWAY_API_KEY?.trim();
const openaiKey = process.env.OPENAI_API_KEY?.trim();
const gateway = Boolean(gatewayKey);
const key = gatewayKey || openaiKey;
if (!key) {
  console.error(
    "NOT VERIFIED: Set AI_GATEWAY_API_KEY or OPENAI_API_KEY to test the real model provider. " +
    "No network request was sent.",
  );
  process.exitCode = 2;
} else {
  const endpoint = gateway
    ? "https://ai-gateway.vercel.sh/v1/chat/completions"
    : "https://api.openai.com/v1/chat/completions";
  const model = process.env.SAT_AGENT_MODEL?.trim() ||
    (gateway ? "openai/gpt-5.4-mini" : "gpt-5.4-mini");
  const start = Date.now();
  const payload = {
    model,
    messages: [
      { role: "system", content: "This is a test using fictional data. Call the requested tool only. Do not infer actual grades." },
      { role: "user", content: "Call get_progress_snapshot to request a fictional SAT score summary. This is a connectivity test." },
    ],
    tools: [{
      type: "function",
      function: {
        name: "get_progress_snapshot",
        description: "Retrieve a synthetic, non-personal SAT score summary.",
        parameters: { type: "object", properties: {}, additionalProperties: false },
      },
    }],
    tool_choice: "required",
    max_completion_tokens: 400,
    parallel_tool_calls: false,
  };
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    });
    if (!response.ok)
      throw Error("Provider returned HTTP " + response.status +
        ". Check model access, credits, credentials, and provider configuration.");
    const data = await response.json();
    const calls = data?.choices?.[0]?.message?.tool_calls;
    if (!Array.isArray(calls) || !calls.some(call =>
      call?.type === "function" &&
      call?.function?.name === "get_progress_snapshot" &&
      (() => {
        try {
          const args = JSON.parse(call.function.arguments);
          return args !== null && typeof args === "object" &&
            !Array.isArray(args);
        } catch { return false; }
      })(),
    )) throw Error("The model responded, but did not perform the required tool call.");
    console.log(
      "PASS: Authenticated live SAT Agent model tool call confirmed (" +
      (gateway ? "Vercel AI Gateway" : "OpenAI") +
      ", " + model + ", " + (Date.now() - start) + " ms).",
    );
    console.log("No real student progress was sent. The tool itself was not executed.");
  } catch (error) {
    console.error("NOT VERIFIED: " +
      (error instanceof Error ? error.message : "Provider request failed."));
    process.exitCode = 1;
  }
}
