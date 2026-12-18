"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
  const { t: ui } = useInterfaceLanguage();
  const [learnerId, setLearnerId] = useState("");
  const learner = members.find((member) => member.id === learnerId);
  const expectedDue = learnerDeadline(
    { dueAt: dueAt ?? null, extensions },
    learnerId,
  );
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
              {items.length ? ui("Close preview") : ui("Preview as a Student")}
            </button>
            <button
              type="button"
              disabled={busy}
              className="btn ghost small"
              onClick={() => void run("follow-up")}
            >
              {ui("Publish fresh follow-up")}
            </button>
          </div>
          {dueAt && (
            <details>
              <summary>{ui("Extend deadline")}</summary>
              <label className="field">
                {ui("Apply extension to")}
                <select
                  value={learnerId}
                  disabled={busy}
                  onChange={(e) => {
                    setLearnerId(e.target.value);
                    setDeadline("");
                    setMessage("");
                  }}
                >
                  <option value="">{ui("Whole class")}</option>
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name} · {member.id.slice(-6)}
                    </option>
                  ))}
                </select>
              </label>
              {expectedDue && (
                <small>
                  {ui("Current deadline")} {new Date(expectedDue).toLocaleString()}
                </small>
              )}
              {learnerId && !learner && (
                <p role="alert">
                  {ui("This student is no longer enrolled. Choose another recipient.")}
                </p>
              )}
              <label className="field">
                {ui("New deadline")}
                <input
                  type="datetime-local"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="btn secondary small"
                disabled={busy || !deadline || Boolean(learnerId && !learner)}
                onClick={() => void run("extend")}
              >
                {ui("Confirm extension")}
              </button>
            </details>
          )}
          {hold && (!releaseAt || Date.parse(releaseAt) > Date.now()) && (
            <div>
              <p>
                {releaseAt
                  ? "Reviews scheduled for " +
                    new Date(releaseAt).toLocaleString()
                  : ui("Reviews held for manual release.")}
              </p>
              <button
                type="button"
                className="btn secondary small"
                disabled={busy}
                onClick={() => void run("release")}
              >
                {ui("Release answer reviews")}
              </button>
            </div>
          )}
          {items.length > 0 && (
            <section aria-label={ui("Student preview")}>
              <p>{ui("Practice view only. No timer, submission or grade.")}</p>
              {items.map((q, i) => (
                <fieldset key={q.id} style={{ minWidth: 0, marginBlock: 12 }}>
                  <legend>{ui("Question")} {i + 1}</legend>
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
            {ui("Private instructor note")}
            <textarea
              disabled={busy}
              maxLength={1000}
              rows={3}
              value={note.text}
              onChange={(e) => setNote({ ...note, text: e.target.value })}
            />
          </label>
          <p>
            {ui("Only you can read this. To share an excerpt, copy it into the feedback editor and review before release.")}
          </p>
          <div className="academy-row">
            <button
              type="button"
              disabled={busy}
              className="btn secondary small"
              onClick={() => void run("save-note")}
            >
              {ui("Save private note")}
            </button>
            <button
              type="button"
              className="btn ghost small"
              disabled={busy || !note.text.trim()}
              onClick={() => copy?.(note.text)}
            >
              {ui("Copy to feedback draft")}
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
              {ui("Close note")}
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
          {ui("Open private note")}
        </button>
      )}
      {(busy || message) && <p role="status">{busy ? ui("Working…") : message}</p>}
    </div>
  );
}
