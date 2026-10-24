import "server-only";
import type { ReviewItem } from "../domain/types";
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
  if (!process.env.OPENAI_API_KEY) {
    return {
      mode: "guided",
      reason: "not-configured",
      message: guidedTutorReply(input, question, review),
    };
  }
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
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
      if (typeof content === "string" && content.trim())
        return { mode: "ai", message: content.trim().slice(0, 6000) };
    }
  } catch {
    // Network/provider details and credentials never appear in a learner response.
  }
  return {
    mode: "guided",
    reason: "provider-unavailable",
    message: guidedTutorReply(input, question, review),
  };
}
