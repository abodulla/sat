"use client";

import { useRef, useState, type ReactNode } from "react";
import { displayDateTime } from "@/lib/client/format";
import { useScopedResource } from "@/features/connections/useScopedResource";
import { useTabDraft } from "@/features/studio/useTabDraft";
import { RUBRIC_CRITERIA } from "@/lib/domain/teacher-rubric";
import { skillLabel } from "@/lib/domain/review-skill";
import type { TeachingData } from "@/lib/server/teaching-evidence";
import styles from "./TeachingEvidence.module.css";

type Props = {
  accountId: string;
  roomId: string;
  audience: "student" | "teacher" | "grader";
};
type Save = (input: object) => Promise<boolean>;
const pct = (ratio: number) => Math.round(ratio * 100) + "%";

export function TeachingEvidence(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className={styles.panel}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        {props.audience === "grader"
          ? "Independent rubric calibration"
          : props.audience === "teacher"
            ? "Reteaching, distractors & calibration"
            : "Homework follow-up lessons"}
      </summary>
      {open && <EvidenceBody {...props} />}
    </details>
  );
}

function EvidenceBody({ accountId, roomId }: Props) {
  const { value, error, busy, update } = useScopedResource<TeachingData>(
    accountId,
    "/api/classrooms/" + roomId + "/evidence",
  );
  const [message, set] = useState("");
  const save: Save = async (input) => {
    set("");
    const ok = await update(input);
    if (ok) set("Saved. Published grades are unchanged.");
    return ok;
  };
  if (error)
    return (
      <div role="alert">
        {error}{" "}
        <button
          type="button"
          className="btn secondary small"
          onClick={() => void update()}
        >
          Reload evidence
        </button>
      </div>
    );
  if (!value) return <p role="status">Checking classroom access…</p>;
  const { role, lessons, samples } = value;
  return (
    <div aria-busy={busy} className={styles.body}>
      <span role="status">{busy ? "Saving…" : message}</span>
      <button
        type="button"
        className="btn secondary small"
        disabled={busy}
        onClick={() => void update()}
      >
        Refresh evidence
      </button>
      {role === "teacher" && (
        <Instructor data={value} roomId={roomId} busy={busy} save={save} />
      )}
      {role !== "grader" && (
        <>
          <h4>Homework to mastery</h4>
          <p>
            Classroom checks are separate from grades and personal practice. A
            delayed check opens 48 hours after the first independent success.
          </p>
          {!lessons.length && <p>No follow-up lessons assigned.</p>}
          {lessons.map((l) => {
            const p = l.progress,
              q = l.question;
            return (
              <article key={l.id}>
                <strong>
                  {role === "teacher" && l.learner + " · "}
                  {skillLabel(l.skill)} · {l.level}
                </strong>
                <p>
                  {l.title} · Assigned {displayDateTime(l.assigned)}
                </p>
                <p>{l.instruction}</p>
                <p>
                  {l.corrected
                    ? "Source corrected · further checks closed"
                    : p.verified
                      ? "Mastery verified"
                      : l.completed
                        ? "Lesson completed"
                        : "Lesson pending"}{" "}
                  · {p.correct}/{p.required} independent successes
                </p>
                {!!l.results.length && (
                  <ol>
                    {l.results.map((r, i) => (
                      <li key={i}>
                        {displayDateTime(r.at)} ·{" "}
                        {r.correct ? "Correct" : "Incorrect"}
                        {!r.independent && " · support or guess, excluded"}
                      </li>
                    ))}
                  </ol>
                )}
                {!p.verified && !l.corrected && l.completed && !l.ready && (
                  <p>
                    Delayed check available {displayDateTime(p.checkAfter!)}.
                  </p>
                )}
                {role === "student" &&
                  !p.verified &&
                  !l.corrected &&
                  (!l.completed ? (
                    <button
                      className="btn primary small"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void save({ action: "complete", id: l.id })
                      }
                    >
                      I completed the lesson
                    </button>
                  ) : q ? (
                    <Draft
                      key={q.id}
                      subject={l.id + q.id}
                      busy={busy}
                      label="Submit check"
                      save={(f) =>
                        save({
                          action: "answer",
                          id: l.id,
                          question: q.id,
                          selected: Number(f.selected),
                          method: f.method,
                        })
                      }
                    >
                      <p>{q.passage}</p>
                      <label>
                        {q.prompt}
                        <select name="selected" required defaultValue="">
                          <option value="">Choose an answer</option>
                          {q.options.map((o, i) => (
                            <option key={i} value={i}>
                              {String.fromCharCode(65 + i)}. {o}
                            </option>
                          ))}
                        </select>
                      </label>
                      <ol type="A">
                        {q.options.map((o, i) => (
                          <li key={i}>{o}</li>
                        ))}
                      </ol>
                      <label>
                        How did you answer?
                        <select required name="method" defaultValue="">
                          <option value="">Choose one</option>
                          <option value="independent">Independently</option>
                          <option value="assisted">With assistance</option>
                          <option value="guess">I guessed</option>
                        </select>
                      </label>
                    </Draft>
                  ) : l.waiting ? (
                    <p>
                      This check is under review. Refresh when it becomes
                      available.
                    </p>
                  ) : (
                    l.ready && (
                      <button
                        className="btn primary small"
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void save({
                            action: "draw",
                            id: l.id,
                            attempt: l.results.length,
                          })
                        }
                      >
                        Open fresh check
                      </button>
                    )
                  ))}
              </article>
            );
          })}
        </>
      )}
      {role !== "student" && (
        <>
          <h4>Independent rubric calibration</h4>
          <p>
            Each instructor scores the same sample once. Both scores stay
            private until both submit. The classroom owner records the review
            separately from published grades.
          </p>
          {role === "teacher" &&
            (!value.graders.length ? (
              <p>
                Invite a second instructor with grading duties in Permissions.
                They must accept before scoring.
              </p>
            ) : (
              value.assignments.length > 0 && (
                <Draft
                  subject={"sample:" + roomId}
                  busy={busy}
                  label="Assign calibration"
                  save={(f) => save({ action: "sample", ...f })}
                >
                  <label>
                    Released sample
                    <select name="submission" required defaultValue="">
                      <option value="">Select work</option>
                      {value.assignments.map((a) => (
                        <option value={a.id} key={a.id}>
                          {a.name} · {a.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Second grader
                    <select name="grant" required defaultValue="">
                      <option value="">Select instructor</option>
                      {value.graders.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} · {g.id.slice(0, 6)}
                        </option>
                      ))}
                    </select>
                  </label>
                </Draft>
              )
            ))}
          {!samples.length && <p>No samples assigned.</p>}
          {samples.map((s) => (
            <article key={s.id}>
              <strong>
                {s.title} · {displayDateTime(s.opened)}
              </strong>
              <p>{s.rubric}</p>
              <details>
                <summary>Inspect sample</summary>
                {s.answers.map((a, i) => (
                  <p key={i}>
                    {a.passage} {a.prompt}
                    <br />
                    <strong>{a.answer || "Skipped"}</strong>
                  </p>
                ))}
              </details>
              {s.scores ? (
                <>
                  <p>
                    Classroom owner {s.scores.owner.total}/16 · Second grader{" "}
                    {s.scores.peer.total}/16
                  </p>
                  {RUBRIC_CRITERIA.map((c) => {
                    const owner = s.scores!.owner.scores[c],
                      peer = s.scores!.peer.scores[c];
                    return (
                      <p key={c}>
                        {c} · {owner} vs {peer} ·{" "}
                        {owner === peer
                          ? "Agreed"
                          : "Review difference of " + Math.abs(owner - peer)}
                      </p>
                    );
                  })}
                  {s.decision ? (
                    <p>
                      Owner decision · {displayDateTime(s.decision.time)} ·{" "}
                      {s.decision.selected === "keep"
                        ? "Retain original"
                        : s.decision.selected === "owner"
                          ? "Use owner as reference"
                          : "Use second grader as reference"}{" "}
                      · {s.decision.reason}
                    </p>
                  ) : role === "teacher" && s.active ? (
                    <Draft
                      subject={s.id + ":review"}
                      busy={busy}
                      label="Approve calibration decision"
                      save={(f) => save({ action: "decide", id: s.id, ...f })}
                    >
                      <label>
                        Calibration decision
                        <select required name="selected" defaultValue="">
                          <option value="">Review both scores</option>
                          <option value="keep">Retain original grading</option>
                          <option value="owner">Use owner as reference</option>
                          <option value="peer">
                            Use second grader as reference
                          </option>
                        </select>
                      </label>
                      <label>
                        Academic rationale
                        <textarea
                          name="reason"
                          required
                          minLength={10}
                          maxLength={600}
                        />
                      </label>
                      <p>
                        Any change to a released result requires a separate
                        academic correction.
                      </p>
                    </Draft>
                  ) : (
                    <p>
                      {s.active
                        ? "Awaiting classroom owner review."
                        : "Grading access ended."}
                    </p>
                  )}
                </>
              ) : !s.active ? (
                <p>Grading duty ended. Assign a new sample.</p>
              ) : s.submitted ? (
                <p>Waiting for the other instructor.</p>
              ) : (
                <Draft
                  subject={s.id + ":score"}
                  busy={busy}
                  label="Submit private score"
                  save={(f) =>
                    save({
                      action: "score",
                      id: s.id,
                      scores: Object.fromEntries(
                        RUBRIC_CRITERIA.map((c) => [c, Number(f[c])]),
                      ),
                    })
                  }
                >
                  {RUBRIC_CRITERIA.map((c) => (
                    <label key={c}>
                      {c}
                      <select required name={c} defaultValue="">
                        <option value="">Score out of 4</option>
                        {[0, 1, 2, 3, 4].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </Draft>
              )}
            </article>
          ))}
        </>
      )}
    </div>
  );
}

function Instructor({
  data,
  roomId,
  busy,
  save,
}: {
  data: TeachingData;
  roomId: string;
  busy: boolean;
  save: Save;
}) {
  const mistakes = data.assignments.flatMap((a) =>
    a.mistakes.map((m) => ({
      ...m,
      ...{ id: a.id, name: a.name, title: a.title },
    })),
  );
  return (
    <>
      <h4>Assign a corrective lesson</h4>
      {mistakes.length ? (
        <Draft
          subject={"lesson:" + roomId}
          busy={busy}
          label="Assign lesson"
          save={(f) => {
            const [submission, version] = f.source.split(":");
            return save({
              action: "attach",
              submission,
              version,
              instruction: f.instruction,
              level: f.level,
            });
          }}
        >
          <label>
            Released mistake
            <select name="source" required defaultValue="">
              <option value="">Select learner and skill</option>
              {mistakes.map((m) => (
                <option key={m.id + m.version} value={m.id + ":" + m.version}>
                  {m.name} · {m.title} · {skillLabel(m.skill)} · {m.prompt}
                </option>
              ))}
            </select>
          </label>
          <label>
            Corrective lesson
            <textarea
              name="instruction"
              required
              minLength={10}
              maxLength={1200}
              placeholder="Explain the skill, give an example and describe what to try."
            />
          </label>
          <label>
            Evidence target
            <select name="level">
              <option value="standard">
                Standard · two independent successes
              </option>
              <option value="advanced">
                Advanced · five successes, requires advanced analytics
              </option>
            </select>
          </label>
          <p>
            Assign one lesson per learner and skill at a time. Both levels
            require mastery access.
          </p>
        </Draft>
      ) : (
        <p>
          No new released homework mistakes with a matched skill. Existing
          lessons cover overlapping work.
        </p>
      )}
      <details>
        <summary>Reteaching outcomes · {data.outcomes.length} skills</summary>
        <p>
          Latest lesson per learner and skill. Compare the same learners’
          initial skill accuracy with their latest delayed checks. Participation
          alone cannot show an effect.
        </p>
        {data.outcomes.map((r) => (
          <article key={r.skill}>
            <strong>{skillLabel(r.skill)}</strong>
            <p>
              {displayDateTime(r.from)} to {displayDateTime(r.to)}
            </p>
            <p>
              {r.eligible} assigned · {r.participating} completed lessons ·{" "}
              {r.matched} matched · {r.missing} missing evidence
            </p>
            {r.before !== null && r.after !== null ? (
              <p>
                Initial {pct(r.before)} → delayed {pct(r.after)} ·{" "}
                {Math.round(100 * (r.after - r.before))} percentage points
              </p>
            ) : (
              <p>No comparable delayed checks yet.</p>
            )}
            <p className={styles.explain}>
              {r.missing
                ? "Wait for the remaining independent checks before drawing conclusions."
                : "Review individual checks alongside these averages."}
            </p>
          </article>
        ))}
      </details>
      <details>
        <summary>Distractor analysis · {data.options.length} versions</summary>
        <p>
          At least three learners per released version. Each learner contributes
          their latest response once. Percentages use all eligible responses,
          including skips.
        </p>
        {!data.options.length && <p>Too few released responses to display.</p>}
        {data.options.map((q) => (
          <article key={q.version}>
            <strong>{q.prompt}</strong>
            <p>{q.passage}</p>
            <details>
              <summary>Question version</summary>
              <code>{q.version}</code>
            </details>
            <p>
              {q.total} eligible · {q.correct} correct · {q.incorrect} incorrect
              · {q.skipped} skipped
            </p>
            {q.numeric ? (
              <p>Numeric entry has no distractors.</p>
            ) : (
              q.counts.map((o, i) => (
                <div key={i} className={styles.option}>
                  <span>
                    {String.fromCharCode(65 + i)}. {o.label}{" "}
                    {o.key
                      ? "· Correct"
                      : o.frequent
                        ? "· Frequent distractor"
                        : ""}
                  </span>
                  <strong>
                    {o.count} · {pct(o.count / q.total)}
                  </strong>
                  <meter
                    min={0}
                    max={q.total}
                    value={o.count}
                    aria-label={
                      "Responses for option " + String.fromCharCode(65 + i)
                    }
                  />
                </div>
              ))
            )}
            {q.counts.some((o) => o.frequent) && (
              <p className={styles.explain}>
                Review why learners chose the frequent distractor. At least two
                learners and one quarter of responses selected it.
              </p>
            )}
          </article>
        ))}
      </details>
    </>
  );
}

function Draft({
  subject,
  children,
  save,
  label,
  busy,
}: {
  subject: string;
  children: ReactNode;
  save: (f: Record<string, string>) => Promise<boolean>;
  label: string;
  busy: boolean;
}) {
  const draft = useTabDraft<Record<string, string>>("evidence:" + subject);
  const [restored] = useState(() => draft.read());
  const node = useRef<HTMLFormElement | null>(null);
  return (
    <form
      ref={(form) => {
        if (form && form !== node.current && restored)
          for (const [key, value] of Object.entries(restored)) {
            const input = form.elements.namedItem(key);
            if (
              input instanceof HTMLSelectElement ||
              input instanceof HTMLTextAreaElement
            )
              input.value = value;
          }
        if (form) node.current = form;
      }}
      onChange={(e) =>
        draft.write(
          Object.fromEntries(new FormData(e.currentTarget)) as Record<
            string,
            string
          >,
        )
      }
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        if (
          await save(
            Object.fromEntries(new FormData(form)) as Record<string, string>,
          )
        ) {
          draft.write();
          form.reset();
        }
      }}
    >
      {children}
      <button className="btn primary small" disabled={busy}>
        {label}
      </button>
    </form>
  );
}
