"use client";
import { useState } from "react";
import { request } from "@/lib/client/api";
type Item = { id: string; passage: string; prompt: string; options: string[] };
type Note = { text: string; revision: string | null };
export function InstructorTools({
  roomId,
  assignmentId,
  submissionId,
  refresh,
  copy,
}: {
  roomId: string;
  assignmentId?: string;
  submissionId?: string;
  refresh: () => Promise<unknown>;
  copy?: (text: string) => void;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [note, setNote] = useState<Note | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function run(action: string) {
    if (busy) return;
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
          ...(action === "save-note" ? note : {}),
        },
      );
      if (action === "preview") setItems(result.questions);
      else if (action === "follow-up") {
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
            Only you can read this. To share an excerpt, copy it into the
            feedback editor and review before release.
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
