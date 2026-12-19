"use client";
import { DateInput } from "@/components/molecules/DateInput";
import { learnerDeadline } from "@/lib/domain/classroom-attempt-timing";
import { useState } from "react";
import { request } from "@/lib/client/api";
type Item = { id: string; passage: string; prompt: string; options: string[] };
type Note = { text: string; revision: string | null };
export function InstructorTools({
  members = [],
  extensions,
  dueAt,
  hold,
  releaseAt,
  roomId,
  assignmentId,
  submissionId,
  refresh,
  copy,
}: {
  members?: { id: string; name: string }[];
  extensions?: Record<string, string>;
  dueAt?: string | null;
  hold?: boolean;
  releaseAt?: string;
  roomId: string;
  assignmentId?: string;
  submissionId?: string;
  refresh: () => Promise<unknown>;
  copy?: (text: string) => void;
}) {
  const [learnerId, setLearnerId] = useState("");
  const learner = members.find((member) => member.id === learnerId);
  const expectedDue = learnerDeadline(
    { dueAt: dueAt ?? null, extensions },
    learnerId,
  );
  const [invalidDeadline, setInvalidDeadline] = useState(false);
  const [deadline, setDeadline] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [note, setNote] = useState<Note | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function run(action: string) {
    if (busy) return;
    if (
      action === "release" &&
      !window.confirm(
        "Release answer reviews to everyone who submits this activity? This cannot be undone.",
      )
    )
      return;
    if (
      action === "extend" &&
      !window.confirm(
        learner
          ? "Extend the deadline only for " +
              learner.name +
              "? The quiz timer will not restart."
          : "Extend the deadline for the whole class? Later individual extensions, timers and grades stay unchanged.",
      )
    )
      return;
    if (
      action === "follow-up" &&
      !window.confirm(
        "Publish one follow-up to this entire classroom? It will use up to five new questions on the same skills, the original time limit and no deadline.",
      )
    )
      return;
    setBusy(true);
    setMessage("");
    try {
      const result = await request<{ questions: Item[]; note: Note | null }>(
        "/api/classrooms/" + roomId + "/instructor",
        "POST",
        {
          action,
          assignmentId,
          submissionId,
          ...(action === "extend"
            ? {
                expectedDue,
                learnerId: learnerId || undefined,
                deadline: new Date(deadline).toISOString(),
              }
            : {}),
          ...(action === "release"
            ? { expectedRelease: releaseAt ?? null }
            : {}),
          ...(action === "save-note" ? note : {}),
        },
      );
      if (action === "preview") setItems(result.questions);
      else if (action === "extend" || action === "release") {
        setDeadline("");
        setMessage(
          action === "extend"
            ? "Deadline extended."
            : "Answer reviews released.",
        );
        await refresh();
      } else if (action === "follow-up") {
        setMessage("Follow-up published. Each activity has one follow-up.");
        try {
          await refresh();
        } catch {
          setMessage("Follow-up saved. Reload the classroom to see it.");
        }
      } else {
        setNote(result.note ?? { text: "", revision: null });
        if (action === "save-note") setMessage("Private note saved.");
      }
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div style={{ marginBlock: 10, minWidth: 0 }}>
      {assignmentId ? (
        <>
          <div className="academy-row">
            <button
              type="button"
              disabled={busy}
              className="btn secondary small"
              aria-expanded={items.length > 0}
              onClick={() =>
                items.length ? setItems([]) : void run("preview")
              }
            >
              {items.length ? "Close preview" : "Preview as a Student"}
            </button>
            <button
              type="button"
              disabled={busy}
              className="btn ghost small"
              onClick={() => void run("follow-up")}
            >
              Publish fresh follow-up
            </button>
          </div>
          {dueAt && (
            <details>
              <summary>Extend deadline</summary>
              <label className="field">
                Apply extension to
                <select
                  value={learnerId}
                  disabled={busy}
                  onChange={(e) => {
                    setLearnerId(e.target.value);
                    setDeadline("");
                    setMessage("");
                  }}
                >
                  <option value="">Whole class</option>
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name} · {member.id.slice(-6)}
                    </option>
                  ))}
                </select>
              </label>
              {expectedDue && (
                <small>
                  Current deadline {new Date(expectedDue).toLocaleString("en-US")}
                </small>
              )}
              {learnerId && !learner && (
                <p role="alert">
                  This student is no longer enrolled. Choose another recipient.
                </p>
              )}
              <label className="field">
                New deadline
                <DateInput
                  withTime
                  value={deadline} onInvalidChange={setInvalidDeadline} key={learnerId}
                  onChange={setDeadline}
                />
              </label>
              <button
                type="button"
                className="btn secondary small"
                disabled={busy || invalidDeadline || !deadline || Boolean(learnerId && !learner)}
                onClick={() => void run("extend")}
              >
                Confirm extension
              </button>
            </details>
          )}
          {hold && (!releaseAt || Date.parse(releaseAt) > Date.now()) && (
            <div>
              <p>
                {releaseAt
                  ? "Reviews scheduled for " +
                    new Date(releaseAt).toLocaleString("en-US")
                  : "Reviews held for manual release."}
              </p>
              <button
                type="button"
                className="btn secondary small"
                disabled={busy}
                onClick={() => void run("release")}
              >
                Release answer reviews
              </button>
            </div>
          )}
          {items.length > 0 && (
            <section aria-label="Student preview">
              <p>Practice view only. No timer, submission or grade.</p>
              {items.map((q, i) => (
                <fieldset key={q.id} style={{ minWidth: 0, marginBlock: 12 }}>
                  <legend>Question {i + 1}</legend>
                  {q.passage && <p>{q.passage}</p>}
                  <strong>{q.prompt}</strong>
                  {q.options.map((v, j) => (
                    <label
                      key={j}
                      style={{ display: "block", paddingBlock: 6 }}
                    >
                      <input
                        type="radio"
                        name={"preview-" + assignmentId + "-" + q.id}
                      />
                      {" " + v}
                    </label>
                  ))}
                </fieldset>
              ))}
            </section>
          )}
        </>
      ) : note ? (
        <div>
          <label className="field">
            Private instructor note
            <textarea
              disabled={busy}
              maxLength={1000}
              rows={3}
              value={note.text}
              onChange={(e) => setNote({ ...note, text: e.target.value })}
            />
          </label>
          <p>
            Only you can read this. To share an excerpt, copy it into the feedback editor and review before release.
          </p>
          <div className="academy-row">
            <button
              type="button"
              disabled={busy}
              className="btn secondary small"
              onClick={() => void run("save-note")}
            >
              Save private note
            </button>
            <button
              type="button"
              className="btn ghost small"
              disabled={busy || !note.text.trim()}
              onClick={() => copy?.(note.text)}
            >
              Copy to feedback draft
            </button>
            <button
              type="button"
              className="btn ghost small"
              disabled={busy}
              onClick={() => {
                setNote(null);
                setMessage("");
              }}
            >
              Close note
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          className="btn ghost small"
          onClick={() => void run("read-note")}
        >
          Open private note
        </button>
      )}
      {(busy || message) && <p role="status">{busy ? "Working…" : message}</p>}
    </div>
  );
}
