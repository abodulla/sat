"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, request, workspaceOwner } from "@/lib/client/api";

type Kind = "partner" | "battle";
type Match = {
  state: "idle" | "waiting" | "pending" | "active" | "finished";
  matchId?: string;
  accepted?: boolean;
  ready?: boolean;
  peerReady?: boolean;
  question?: { prompt: string; options: string[]; index: number };
  total?: number;
  score?: number;
  peerScore?: number;
  reported?: boolean;
};
type Action =
  | "status"
  | "join"
  | "accept"
  | "withdraw"
  | "block"
  | "report"
  | "answer"
  | "ready";

function MatchPanel({ accountId, kind }: { accountId: string; kind: Kind }) {
  const battle = kind === "battle";
  const [match, setMatch] = useState<Match>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const reason = useRef("unsafe content");
  const pending = useRef<AbortController | null>(null);

  const run = useCallback(
    async (action: Action = "status", current?: Match, answer?: number) => {
      if (pending.current) {
        if (action === "status") return;
        pending.current.abort();
      }
      const controller = new AbortController();
      pending.current = controller;
      if (action !== "status") setBusy(true);
      setError("");
      const owner = workspaceOwner();
      const send = (payload: object) =>
        request<Match>("/api/student/peers", "POST", payload, {
          accountId,
          fetcher: (url, init) =>
            fetch(url, {
              ...init,
              signal: AbortSignal.any([
                controller.signal,
                AbortSignal.timeout(15000),
              ]),
            }),
        });
      try {
        let conflict = false;
        const result = await send({
          action,
          kind,
          matchId: current?.matchId,
          ...(action === "answer"
            ? { answer, index: current?.question?.index }
            : {}),
          ...(action === "report" ? { reason: reason.current } : {}),
        }).catch((error: unknown) => {
          // A peer's poll can retire the match during block cleanup. Read
          // authoritative state once without replaying any mutation.
          if (
            action === "status" ||
            !current?.matchId ||
            !(error instanceof ApiError) ||
            error.status !== 409 ||
            controller.signal.aborted ||
            owner !== workspaceOwner()
          )
            throw error;
          conflict = true;
          return send({ kind, action: "status" });
        });
        if (controller.signal.aborted) return;
        setMatch(result);
        if (conflict)
          setNotice("The match changed. Your last action could not be confirmed.");
        else if (action !== "status")
          setNotice(
            action === "report"
              ? "Report submitted."
              : action === "block"
                ? "Student blocked."
                : action === "withdraw"
                  ? "You left the match."
                  : "",
          );
      } catch (e) {
        if (!controller.signal.aborted)
          setError(
            e instanceof Error ? e.message : "Could not reach matching.",
          );
      } finally {
        if (pending.current === controller) {
          pending.current = null;
          setBusy(false);
        }
      }
    },
    [accountId, kind],
  );

  useEffect(() => {
    void run();
    const reconnect = () => void run();
    window.addEventListener("online", reconnect);
    return () => {
      pending.current?.abort();
      pending.current = null;
      window.removeEventListener("online", reconnect);
    };
  }, [run]);
  useEffect(() => {
    if (!match || error || ["idle", "finished"].includes(match.state)) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void run();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [match?.state, error, run]);
  function button(action: Action, label: string, disabled = false) {
    return (
      <button
        className="btn secondary small"
        type="button"
        disabled={busy || disabled}
        onClick={() => run(action, match)}
      >
        {label}
      </button>
    );
  }
  const q = match?.question;
  return (
    <div className="tutor-match" aria-busy={busy}>
      <p className="muted">
        Only verified, eligible students may join. Your name, contact
        information and study records stay private.{" "}
        {battle
          ? "Compare scores on original questions. Results never affect mastery."
          : "Both students must accept before sharing a ready signal. No direct messages."}{" "}
        Matches expire after 24 hours.
      </p>
      <div role="status">
        {busy
          ? "Saving…"
          : !match && !error
            ? "Checking for an existing match…"
            : notice}{" "}
        {match?.state === "waiting" &&
          "Looking for another student for up to ten minutes…"}
        {match?.state === "pending" &&
          (match.accepted
            ? "Waiting for the other student to accept."
            : "A student is available. Study together?")}
        {match?.state === "active" &&
          (!battle
            ? match.ready && match.peerReady
              ? "Both ready. Start independent practice together."
              : match.ready
                ? "Waiting for your partner to get ready."
                : match.peerReady
                  ? "Your partner is ready."
                  : "Matched. Let your partner know when you are ready."
            : !q
              ? "Answers saved. Waiting for your opponent."
              : "")}
        {match?.state === "finished" && (
          <strong>
            Battle complete · You {match.score} / {match.total} · Opponent{" "}
            {match.peerScore} / {match.total}
          </strong>
        )}
      </div>
      {error && (
        <div role="alert">
          {error} {button("status", "Retry connection")}
        </div>
      )}
      {match?.state === "idle" &&
        button("join", battle ? "Find a battle" : "Find a study partner")}
      {match?.state === "pending" &&
        !match.accepted &&
        button("accept", "Accept partner")}
      {match?.state === "active" &&
        !battle &&
        !match.ready &&
        button("ready", "I’m ready")}
      {q && (
        <div role="group" aria-label="Battle question" key={q.index}>
          <p aria-live="polite">
            Question {q.index + 1} of {match.total} · {q.prompt}
          </p>
          {q.options.map((answer, index) => (
            <button
              key={index}
              type="button"
              className="btn secondary small"
              disabled={busy || !!error}
              onClick={() => run("answer", match, index)}
            >
              {answer}
            </button>
          ))}
        </div>
      )}
      {match && match.state !== "idle" && (
        <>
          {button("status", "Refresh match")}
          {button(
            "withdraw",
            match.state === "finished" ? "Close results" : "Withdraw",
          )}
          {match.matchId && match.state !== "waiting" && (
            <details>
              <summary>Report or block this student</summary>
              <label className="field">
                Report reason
                <select
                  defaultValue={reason.current}
                  disabled={busy}
                  onChange={(e) => {
                    reason.current = e.target.value;
                  }}
                >
                  {[
                    "unsafe content",
                    "harassment",
                    "personal information",
                    "spam",
                  ].map((value) => (
                    <option key={value} value={value}>
                      {value[0].toUpperCase() + value.slice(1)}
                    </option>
                  ))}
                </select>
              </label>
              {button(
                "report",
                match.reported ? "Reported" : "Submit report",
                match.reported,
              )}
              {button("block", "Block and leave")}
            </details>
          )}
        </>
      )}
    </div>
  );
}
export function StudentMatching({ accountId }: { accountId: string }) {
  const [open, setOpen] = useState<Record<Kind, boolean>>({
    partner: false,
    battle: false,
  });
  return (
    <section className="card tutor-matching" aria-label="Study together">
      {(["partner", "battle"] as const).map((kind) => (
        <details
          key={kind}
          onToggle={(e) => {
            const active = e.currentTarget.open;
            setOpen((prev) => ({ ...prev, [kind]: active }));
          }}
        >
          <summary>
            {kind === "battle" ? "SAT Battle Mode" : "Study partner matching"}
          </summary>
          {open[kind] && <MatchPanel accountId={accountId} kind={kind} />}
        </details>
      ))}
    </section>
  );
}
