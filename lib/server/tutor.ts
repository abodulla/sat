import "server-only";
import type { Question } from "../core";
export async function createTutorReply(
  q: Question,
  query: string,
  userHasAttempted: boolean,
) {
  if (process.env.OPENAI_API_KEY) {
    const messages = [
      {
        role: "system",
        content:
          "You are a patient SAT tutor. Focus on teaching strategy and checking reasoning. Do not reveal correct choice unless student has attempted. Keep under 150 words. Never claim official SAT affiliation.",
      },
      {
        role: "user",
        content: `SAT question: ${q.passage} ${q.prompt}\nChoices: ${q.options.map((x, i) => `${i + 1}. ${x}`).join(" / ")}\nAttempted: ${userHasAttempted}. ${userHasAttempted ? `Answer: ${q.correct + 1}. Explanation: ${q.explanation}` : ""}\nStudent: ${query}`,
      },
    ];
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        temperature: 0.4,
        max_tokens: 250,
        messages,
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const message = data.choices?.[0]?.message?.content;
      if (message) return { mode: "ai", message };
    }
  }
  // Deterministic guidance is visibly labeled; not misrepresented as AI.
  return {
    mode: "guided",
    message: userHasAttempted
      ? `Focus on ${q.category}. ${q.explanation} Try explaining in your own words why the other options are less accurate.`
      : `This tests ${q.category}. Identify exactly what the question asks, eliminate two unlikely answers, and justify the final choice using evidence. What have you tried?`,
  };
}
