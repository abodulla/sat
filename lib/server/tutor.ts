import { recordUsage } from "./provider-cost.ts";
import "server-only";
import { tutorChatProvider, usableModelText } from "../domain/ai-provider";
import type { ReviewItem } from "../domain/types";
import { logServiceWarning } from "./service-monitoring";
import {
  guidedTutorReply,
  tutorMessages,
  type TutorInput,
  type TutorQuestion,
  type TutorReply,
} from "./tutor-guidance";

/** The model is optional. Provider errors fall back to explicitly labeled guided support. */
export async function createTutorReply(
  input: TutorInput,
  question?: TutorQuestion,
  review?: ReviewItem,
): Promise<TutorReply> {
  const provider = tutorChatProvider(process.env);
  if (!provider) {
    return {
      mode: "guided",
      reason: "not-configured",
      message: guidedTutorReply(input, question, review),
    };
  }
  try {
    const response = await fetch(provider.endpoint, {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.token}`,
      },
      body: JSON.stringify({
        model: provider.model,
        temperature: 0.4,
        max_tokens: 450,
        messages: tutorMessages(input, question, review),
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (response.ok) {
      const payload = (await response.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const content = payload.choices?.[0]?.message?.content;
      if (usableModelText(content)) {
        await recordUsage("tutor",provider.model,payload);
        return { mode: "ai", message: content.trim().slice(0, 6000) };
      }
    }
  } catch {
    // Network/provider details and credentials never appear in a learner response.
  }
  logServiceWarning("tutor-provider-unavailable");
  return {
    mode: "guided",
    reason: "provider-unavailable",
    message: guidedTutorReply(input, question, review),
  };
}
