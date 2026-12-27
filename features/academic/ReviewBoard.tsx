"use client";
import { useRef, useState, type Ref } from "react";
import type { Answer, Board, Preview } from "@/lib/domain/academic-review";
import { request } from "@/lib/client/api";
import {
  focusBriefingTarget,
  takeReviewScope,
} from "@/features/admin/briefing-target";
import "./review.css";

const path = "/api/academic-review";
const date = (value: string) =>
  new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
function Snapshot({ answer }: { answer: Answer }) {
  const { item } = answer;
  return (
    <div className="answer-snapshot">
      <small>
        {date(answer.date)} UTC · {answer.source} · Recorded score{" "}
        {answer.score}/{answer.total}
      </small>
      {item.passage && <p>{item.passage}</p>}
      <strong>{item.prompt}</strong>
      <p>
        Response ·{" "}
        {item.answerType === "numeric"
          ? item.numericResponse || "Skipped"
          : (item.options[item.selected] ?? "Skipped")}
      </p>
      <p>Recorded key · {item.numericAnswer ?? item.options[item.correct]}</p>
      <details>
        <summary>Scoring evidence and version</summary>
        {item.options.length > 0 && (
          <ol type="A">
            {item.options.map((o, i) => (
              <li key={i}>{o}</li>
            ))}
          </ol>
        )}
        <p>{item.explanation}</p>
        <small>
          Attempt {answer.attempt}
          <br />
          Version {answer.version}
        </small>
      </details>
    </div>
  );
}
function Consequences({ preview }: { preview: Preview }) {
  const e = preview.effects;
  return (
    <section aria-label="Dependent results">
      <h4>What changes on approval</h4>
      <dl className="revision-counts">
        {Object.entries({
          "Classroom grades": e.classroom,
          "Practice results": e.practice,
          "Exam results": e.exam,
          "Mistake reviews": e.mistakesBefore + " → " + e.mistakesAfter,
          "Mastery records to recalculate": e.masteryRecords,
          "Linked lessons": e.lessons,
          "Independent checks retained": e.checks,
          "Unchanged scores in this revision": e.unchanged,
          "Other eligible attempts left intact": e.unaffected,
        }).map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {e.classroom ? (
        <>
          <p>
            Student assignment history updates for {e.students} learners.
            Instructor reports and administrative learning analytics use the
            revised grades. Participation stays the same.
          </p>
          {e.lessons > 0 && (
            <p>
              Correct independent baseline answers across linked lessons change
              from {e.baselineBefore} to {e.baselineAfter}. Follow-up checks
              still determine mastery.
            </p>
          )}
          <p>
            {e.center
              ? "Learning center reports include this class. Refresh the center CSV."
              : "No publishable center grade totals for this class."}{" "}
            Regenerate affected classroom exports.
          </p>
        </>
      ) : (
        <p>
          Student analytics and skill recovery use the revised responses.
          Guesses and flagged items stay available for review. Refresh personal
          exports. Classroom, instructor, center and administrative classroom
          reports stay unchanged.
        </p>
      )}
      <p>
        Parent results refresh only where sharing allows.{" "}
        {e.renewals === null
          ? "Any affected monthly reports need renewed student approval. Small counts are private."
          : e.renewals +
            " approved monthly reports need renewed student approval."}
      </p>
    </section>
  );
}
export function ReviewBoard({
  accountId,
  ai,
  deskRef,
}: {
  deskRef: Ref<HTMLDetailsElement>;
  accountId: string;
  ai: boolean;
}) {
  const [initialScope] = useState(() => takeReviewScope(accountId));
  const [board, setBoard] = useState<Board>();
  const [choice, select] = useState(0);
  const [busy, working] = useState(false);
  const pending = useRef(false);
  const [message, notify] = useState("");
  const [error, report] = useState("");
  const [preview, show] = useState<Preview>();
  const answer = board?.choices[choice];
  const [generation, refresh] = useState(0);
  async function run(scope = board?.scope, action?: string, data?: object) {
    if (pending.current) return;
    pending.current = true;
    working(true);
    report("");
    show(undefined);
    if (scope !== board?.scope) setBoard(undefined);
    notify("");
    try {
      if (action) {
        const result = await request<{ preview?: Preview; revision?: number }>(
          path,
          "POST",
          { scope, action, ...data },
          { accountId, timeoutMs: 20000 },
        );
        if (result.preview) {
          show(result.preview);
          return;
        }
        notify(
          result.revision
            ? "Revision " +
                result.revision +
                " saved. Reopen results to see the revised grade."
            : "Review saved.",
        );
      }
      const next = await request<Board>(
        path + (scope ? "?scope=" + encodeURIComponent(scope) : ""),
        "GET",
        undefined,
        { accountId, timeoutMs: 20000 },
      );
      setBoard(next);
      select(0);
      show(undefined);
      refresh((n) => n + 1);
    } catch (e) {
      report((e as Error).message);
      if ([401, 403, 409].includes((e as { status?: number }).status ?? 0)) {
        setBoard(undefined);
        show(undefined);
      }
    } finally {
      working(false);
      pending.current = false;
    }
  }
  function controls(c: Board["cases"][number]) {
    const state = c.history.at(-1)?.state;
    const action = (name: string, input?: object) =>
      run(board?.scope, name, { dispute: c.id, ...input });
    if (c.awaitingLearner) {
      if (board?.reviewer)
        return <p>Waiting for the learner to request this review.</p>;
      return (
        <>
          <p>
            Your instructor flagged this answer. Check the evidence and decide
            whether to request a review. This step leaves your grade unchanged.
          </p>
          <div className="review-actions">
            <button className="btn secondary" onClick={() => action("decline")}>
              Decline review
            </button>
            <button className="btn primary" onClick={() => action("join")}>
              Request answer review
            </button>
          </div>
        </>
      );
    }
    if (!board?.reviewer) return null;
    if (state === "submitted")
      return (
        <button className="btn secondary" onClick={() => action("assign")}>
          Assign to me
        </button>
      );
    if (!c.mine) return null;
    if (state === "assigned")
      return (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            void action(
              (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                "value",
              ) === "accept"
                ? "accept"
                : "reject",
              { reason: form.get("reason") },
            );
          }}
        >
          <label>
            Decision rationale
            <textarea name="reason" required minLength={4} maxLength={300} />
          </label>
          <div className="review-actions">
            <button className="btn secondary" value="reject">
              Reject dispute
            </button>
            <button className="btn primary" value="accept">
              Accept for preview
            </button>
          </div>
        </form>
      );
    const reverseOf =
      state === "applied" && board.isolated
        ? board.revisions.find((r) => r.dispute === c.id)?.id
        : undefined;
    if (state !== "accepted" && !reverseOf) return null;
    const item = c.answer.item;
    return (
      <>
        <form
          onChange={() => show(undefined)}
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            void action("preview", {
              key: form.get("key"),
              reason: form.get("reason"),
              reverseOf,
            });
          }}
        >
          {!reverseOf && (
            <label>
              Proposed correct answer
              {item.answerType === "numeric" ? (
                <input name="key" required maxLength={40} />
              ) : (
                <select name="key" required defaultValue="">
                  <option value="" disabled>
                    Choose a replacement
                  </option>
                  {item.options.map((o, i) => (
                    <option key={i} value={i} disabled={i === item.correct}>
                      {o}
                    </option>
                  ))}
                </select>
              )}
            </label>
          )}
          <label>
            {reverseOf ? "Reversal" : "Correction"} reason
            <textarea name="reason" required minLength={4} maxLength={300} />
          </label>
          <button className="btn secondary">
            {reverseOf ? "Preview isolated reversal" : "Preview correction"}
          </button>
        </form>
        {preview?.dispute === c.id && (
          <div
            className="answer-snapshot"
            role="region"
            aria-label="Correction preview"
          >
            <strong>
              Revision {preview.revision} · {preview.changes.length} affected
              attempts
            </strong>
            <p>
              {preview.reverseOf
                ? "Reverse the previous revision"
                : "Apply the corrected key"}{" "}
              · {preview.reason}
            </p>
            <small>Question version {preview.version}</small>
            <p>
              Current key ·{" "}
              {item.answerType === "numeric"
                ? preview.originalKey
                : item.options[Number(preview.originalKey)]}
            </p>
            <p>
              Revised key ·{" "}
              {item.answerType === "numeric"
                ? preview.key
                : item.options[Number(preview.key)]}
            </p>
            <ul>
              {preview.changes.map((r) => (
                <li key={r.source + r.attempt}>
                  {date(r.date)} · {r.source} · {r.attempt.slice(0, 8)} ·{" "}
                  {r.score}/{r.total} → {r.after}/{r.total}
                </li>
              ))}
            </ul>
            <Consequences preview={preview} />
            {ai && (
              <p>
                Studio summary · The revised key changes{" "}
                {preview.changes.filter((r) => r.score !== r.after).length} of{" "}
                {preview.changes.length} scores. Attempt counts stay the same.
              </p>
            )}
            <p>
              Approval updates these results and dependent reports. Original
              responses remain on file.
            </p>
            <div className="review-actions">
              <button className="btn secondary" onClick={() => show(undefined)}>
                Cancel
              </button>
              <button
                className="btn primary"
                onClick={() =>
                  action("approve", {
                    token: preview.token,
                    key: preview.key,
                    reason: preview.reason,
                    reverseOf,
                    confirm: true,
                  })
                }
              >
                Approve this revision
              </button>
            </div>
          </div>
        )}
      </>
    );
  }
  return (
    <details
      ref={deskRef}
      className="card academic-board"
      open={initialScope ? true : undefined}
      onToggle={(e) => {
        if (e.currentTarget.open && !board) void run(initialScope);
      }}
    >
      <summary>Answer disputes and corrections</summary>
      <p>
        Review a released answer with its original question. A reviewer must
        approve a separate grade preview before any result changes.
      </p>
      <div role="status">{busy ? "Checking evidence…" : message}</div>
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy}>
        <div className="review-actions">
          {!!board?.scopes.length && (
            <label>
              Review source
              <select
                value={board.scope}
                onChange={(e) => void run(e.target.value)}
              >
                {board.scopes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {board && !busy && (
            <div className="selected-source" role="status">
              {board.scopes.find((s) => s.id === board.scope)?.name}
            </div>
          )}
          <button className="btn secondary" onClick={() => void run()}>
            Refresh reviews
          </button>
        </div>
        {board && (
          <div key={generation}>
            {answer && (
              <details>
                <summary>Report a disputed answer</summary>
                <label>
                  Released answer
                  <select
                    value={choice}
                    onChange={(e) => select(+e.target.value)}
                  >
                    {board.choices.map((a, i) => (
                      <option key={i} value={i}>
                        {i + 1} · {date(a.date)} · {a.source} ·{" "}
                        {a.item.prompt.slice(0, 65)}
                      </option>
                    ))}
                  </select>
                </label>
                <Snapshot answer={answer} />
                {ai && (
                  <p>
                    Studio summary · This response was marked{" "}
                    {answer.item.isCorrect ? "correct" : "incorrect"}. Compare
                    the response with the recorded key and explain any mismatch.
                    Only a human reviewer can decide.
                  </p>
                )}
                <form
                  key={choice}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    void run(board.scope, "submit", {
                      attempt: answer.attempt,
                      source: answer.source,
                      version: answer.version,
                      reason: form.get("reason"),
                      evidence: form.get("evidence"),
                    });
                  }}
                >
                  <label>
                    Dispute reason
                    <textarea
                      name="reason"
                      required
                      minLength={4}
                      maxLength={300}
                    />
                  </label>
                  <label>
                    Supporting evidence
                    <textarea
                      name="evidence"
                      required
                      minLength={4}
                      maxLength={300}
                    />
                  </label>
                  <p>
                    {board.reviewer
                      ? "The learner will see your explanation and must request a review before you can proceed."
                      : answer.source === "classroom"
                        ? "The classroom owner will see this answer and your explanation."
                        : "The primary academic reviewer will see this answer and your explanation."}{" "}
                    Leave out private information.
                  </p>
                  <button className="btn primary">Submit dispute</button>
                </form>
              </details>
            )}
            {!answer && !board.reviewer && (
              <p>
                No released answers to review here. Choose another source, or
                check again after your graded practice or exam result is saved
                to your account.
              </p>
            )}
            {board.unavailable ? (
              <p>
                This source is unavailable. Choose another review or retry
                later.
              </p>
            ) : (
              !board.cases.length && <p>No disputes in this source.</p>
            )}
            {[...board.cases].reverse().map((c) => (
              <article
                key={c.id}
                ref={(node) => focusBriefingTarget(node, "review:" + c.id)}
              >
                <h4>
                  Review {c.id.slice(0, 8)} · {c.history.at(-1)?.state}
                </h4>
                <Snapshot answer={c.answer} />
                <p>Evidence · {c.evidence}</p>
                <ol>
                  {c.history.map((h, i) => (
                    <li key={i}>
                      {date(h.at)} · {h.by} · {h.state} · {h.reason}
                    </li>
                  ))}
                </ol>
                {controls(c)}
              </article>
            ))}
          </div>
        )}
      </fieldset>
    </details>
  );
}
