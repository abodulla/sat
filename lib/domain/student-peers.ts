import { ApplicationError } from "../server/errors.ts";

type Player = {
  id: string;
  accepted: boolean;
  ready: boolean;
  reported: boolean;
  closed?: boolean;
  answers: number[];
};
type Round = { prompt: string; options: string[]; correct: number };
type Pair = { id: string; players: Player[]; expires: number; rounds: Round[] };
export type Pool = Pair[];
export type PeerKind = "partner" | "battle";
const player = (id: string): Player => ({
  id,
  accepted: false,
  ready: false,
  reported: false,
  answers: [],
});

// New integer instances for each pair, independent of the practice bank.
export function rounds(draw: (max: number) => number): Round[] {
  const a = draw(8) + 2,
    b = draw(12) + 3,
    x = draw(16) + 4;
  const r = draw(12) + 3,
    w = draw(15) + 5;
  function round(prompt: string, n: number) {
    const correct = draw(4);
    return {
      prompt,
      correct,
      options: Array.from({ length: 4 }, (_, i) => String(n + i - correct)),
    };
  }
  return [
    round("If " + a + "x + " + b + " = " + (a * x + b) + ", what is x?", x),
    round(
      "A rectangular mural is " +
        w +
        " feet wide and " +
        (w + 3) +
        " feet tall. What is its area in square feet?",
      w * (w + 3),
    ),
    round(
      "A shuttle covers " +
        r * 5 +
        " miles in 5 minutes at a constant speed. How many miles does it cover in 8 minutes?",
      r * 8,
    ),
  ];
}
export function peerView(pair: Pair | undefined, id: string) {
  if (!pair) return { state: "idle" };
  const self = pair.players.find((p) => p.id === id);
  if (!self) throw new ApplicationError("Match unavailable.", 403);
  const peer = pair.players.find((p) => p !== self);
  if (!peer) return { state: "waiting", matchId: pair.id };
  const base = { matchId: pair.id, reported: self.reported };
  if (!pair.rounds.length)
    return {
      ...base,
      state: self.accepted && peer.accepted ? "active" : "pending",
      accepted: self.accepted,
      ready: self.ready,
      peerReady: peer.ready,
    };
  const total = pair.rounds.length,
    index = self.answers.length;
  const score = (p: Player) =>
    pair.rounds.filter((q, i) => q.correct === p.answers[i]).length;
  if (index === total && peer.answers.length === total)
    return {
      ...base,
      state: "finished",
      total,
      score: score(self),
      peerScore: score(peer),
    };
  const q = pair.rounds[index];
  return {
    ...base,
    state: "active",
    total,
    ...(q ? { question: { prompt: q.prompt, options: q.options, index } } : {}),
  };
}

export async function updatePool(
  pool: Pool,
  id: string,
  kind: PeerKind,
  input: Record<string, unknown>,
  now: number,
  token: string,
  questions: Round[],
  eligible: (peer: string) => Promise<boolean>,
) {
  const { action, matchId } = input;
  let pair = pool.find((m) => m.players.some((p) => p.id === id && !p.closed));
  const peer = pair?.players.find((p) => p.id !== id);
  const stale = () =>
    new ApplicationError("This match changed. Refresh and try again.", 409);
  if (
    action !== "status" &&
    action !== "join" &&
    (!pair || matchId !== pair.id)
  )
    throw stale();
  if (pair && action === "withdraw") {
    // Closing personal results must not erase the other learner's recap.
    if (peer && !peer.closed && peerView(pair, id).state === "finished")
      pair.players.find((p) => p.id === id)!.closed = true;
    else pool.splice(pool.indexOf(pair), 1);
    return { state: "idle" };
  }
  if (pair && peer && !(await eligible(peer.id))) {
    pool.splice(pool.indexOf(pair), 1);
    return { state: "idle" };
  }
  if (action === "join" && !pair) {
    for (const candidate of pool) {
      if (
        candidate.players.length === 1 &&
        (await eligible(candidate.players[0].id))
      ) {
        pair = candidate;
        break;
      }
    }
    if (!pair) {
      if (pool.length >= 500)
        throw new ApplicationError("Matches are busy. Try again shortly.", 503);
      pair = { id: token, players: [], expires: now + 600000, rounds: [] };
      pool.push(pair);
    } else {
      pair.expires = now + 86400000;
      if (kind === "battle") pair.rounds = questions;
    }
    pair.players.push(player(id));
  } else if (action !== "status" && action !== "join") {
    if (!pair || !peer) throw stale();
    const self = pair.players.find((p) => p.id === id)!;
    if (action === "report") self.reported = true;
    else if (kind === "partner" && action === "accept") self.accepted = true;
    else if (
      kind === "partner" &&
      action === "ready" &&
      self.accepted &&
      peer.accepted
    )
      self.ready = true;
    else if (kind === "battle" && action === "answer") {
      const { answer, index } = input;
      if (
        index !== self.answers.length ||
        !pair.rounds[index] ||
        typeof answer !== "number" ||
        !Number.isInteger(answer) ||
        answer < 0 ||
        answer > 3
      )
        throw stale();
      self.answers.push(answer);
    } else throw stale();
  }
  return peerView(pair, id);
}
