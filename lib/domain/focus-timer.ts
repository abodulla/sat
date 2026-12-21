import { reject } from "../server/errors.ts";

type Session = {
  started: number;
  minutes: number;
  // An absolute deadline while counting, otherwise the exact time left at pause.
  clock: { deadline: number } | { paused: number };
};
type History = {
  started: number;
  ended: number;
  minutes: number;
  studiedMs: number;
  completed: boolean;
};
export type FocusTimer = {
  version: number;
  active?: Session;
  history: History[];
};
export type FocusAction = "start" | "resume" | "pause" | "finish";

export function remaining({ minutes, clock }: Session, now: number) {
  if ("paused" in clock) return clock.paused;
  return Math.min(minutes * 60000, Math.max(0, clock.deadline - now));
}

function finish(state: FocusTimer, now: number) {
  const active = state.active!;
  const { started, minutes, clock } = active;
  const left = remaining(active, now);
  const ended = "deadline" in clock ? Math.min(clock.deadline, now) : now;
  const result = {
    started,
    ended,
    minutes,
    studiedMs: minutes * 60000 - left,
    completed: left === 0,
  };
  return {
    version: state.version,
    history: [result, ...state.history].slice(0, 100),
  };
}

// Expiry is derived from the saved server deadline, even if no tab was open.
// Projecting a completed session on read requires no background job or write.
export function focusAt(state: FocusTimer | null, now: number): FocusTimer {
  if (!state) return { version: 0, history: [] };
  return state.active && remaining(state.active, now) === 0
    ? finish(state, now)
    : state;
}

export function changeFocus(
  state: FocusTimer | null,
  input: Record<string, unknown>,
  now: number,
): FocusTimer {
  const current = focusAt(state, now);
  if (input.version !== current.version)
    reject("The timer changed. Reload the timer.", 409);
  const next = { ...current, version: current.version + 1 };
  const active = current.active;
  if (input.action === "start" && !active) {
    const minutes = input.minutes;
    if (
      typeof minutes !== "number" ||
      !Number.isInteger(minutes) ||
      minutes < 1 ||
      minutes > 120
    )
      reject("Choose a whole number from 1 to 120 minutes.");
    next.active = {
      minutes,
      started: now,
      clock: { deadline: now + minutes * 60000 },
    };
  } else if (active && input.action === "pause" && "deadline" in active.clock) {
    next.active = { ...active, clock: { paused: remaining(active, now) } };
  } else if (active && input.action === "resume" && "paused" in active.clock) {
    next.active = { ...active, clock: { deadline: now + active.clock.paused } };
  } else if (active && input.action === "finish") {
    return finish(next, now);
  } else reject("That timer action is unavailable. Reload the timer.", 409);
  return next;
}
