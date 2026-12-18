import { ApplicationError } from "../server/errors.ts";

export type ChatPreferences = {
  seen: string[];
  muted: boolean;
  quietStart: number | null;
  quietEnd: number | null;
};
export const defaultChatPreferences: ChatPreferences = {
  seen: [],
  muted: false,
  quietStart: null,
  quietEnd: null,
};
type Message = { id: string; mine: boolean };
export function chatPreferences(
  current: ChatPreferences,
  posts: Message[],
  input: Record<string, unknown>,
): ChatPreferences {
  if (input.action === "read") {
    if (
      !Array.isArray(input.ids) ||
      input.ids.length > 50 ||
      input.ids.some((id) => typeof id !== "string")
    )
      throw new ApplicationError("Invalid message selection.");
    const ids = new Set(input.ids);
    return {
      ...current,
      seen: [
        ...new Set([
          ...current.seen,
          ...posts.filter((p) => ids.has(p.id)).map((p) => p.id),
        ]),
      ].slice(-500),
    };
  }
  const { muted, quietStart, quietEnd } = input;
  const hour = (v: unknown): v is number =>
    typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 24;
  if (
    input.action !== "preferences" ||
    typeof muted !== "boolean" ||
    !(
      (quietStart === null && quietEnd === null) ||
      (hour(quietStart) && hour(quietEnd) && quietStart !== quietEnd)
    )
  )
    throw new ApplicationError(
      "Choose different hours or turn off quiet hours.",
    );
  return { ...current, muted, quietStart, quietEnd };
}
export function chatActivity(
  prefs: ChatPreferences,
  posts: Message[],
  hour: number,
) {
  const { quietStart: start, quietEnd: end, muted } = prefs;
  const quiet =
    start !== null &&
    end !== null &&
    (start < end ? hour >= start && hour < end : hour >= start || hour < end);
  const seen = new Set(prefs.seen);
  const unread = posts.filter((p) => !p.mine && !seen.has(p.id)).length;
  return {
    unread,
    notify: unread > 0 && !muted && !quiet,
    muted,
    quietStart: start,
    quietEnd: end,
  };
}
