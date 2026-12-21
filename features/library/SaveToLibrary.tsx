"use client";
import { useRef, useState } from "react";
import { BookMarked, PenLine } from "lucide-react";
import {
  libraryKinds,
  type LibraryEntry,
  type LibraryKind,
} from "@/lib/domain/personal-library";
import { SAT_SKILLS } from "@/lib/domain/sat-skills";
import { request } from "@/lib/client/api";
import { Whiteboard } from "./Whiteboard";
import styles from "./Library.module.css";

export const kinds = {
  handbook: "Handbook",
  formula: "Formula book",
  grammar: "Grammar book",
  board: "Whiteboard",
};
export function blankEntry(kind: LibraryKind): LibraryEntry {
  return {
    id: crypto.randomUUID(),
    version: 0,
    updatedAt: "",
    kind,
    title: "",
    category: "",
    skill: "",
    source: "",
    text: "",
    example: "",
    notes: "",
    ...(kind === "board" ? { board: { diagram: "Blank", marks: [] } } : {}),
  };
}
export function libraryRequest(
  accountId: string,
  entry?: LibraryEntry,
  action: "save" | "delete" = "save",
) {
  return request<{ entries: LibraryEntry[] }>(
    "/api/personal-library",
    entry ? "POST" : "GET",
    entry
      ? {
          id: entry.id,
          version: entry.version,
          action,
          ...(action === "save" ? { entry } : {}),
        }
      : undefined,
    { accountId, timeoutMs: 20000 },
  );
}
export function libraryChanged() {
  window.dispatchEvent(new CustomEvent("sat-library-changed"));
}
type EditorProps = {
  accountId: string;
  initial: LibraryEntry;
  onCancel: () => void;
  onSave: (entries: LibraryEntry[]) => void;
};
export function EntryEditor({
  accountId,
  initial,
  onCancel,
  onSave,
}: EditorProps) {
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const copyId = useRef("");
  const change = (patch: Partial<LibraryEntry>) =>
    setDraft((prev) => ({ ...prev, ...patch }));
  async function save(copy = false) {
    setError("");
    setSaving(true);
    try {
      if (copy && !copyId.current) copyId.current = crypto.randomUUID();
      const result = await libraryRequest(
        accountId,
        copy ? { ...draft, id: copyId.current, version: 0 } : draft,
      );
      onSave(result.entries);
      libraryChanged();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not save. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <fieldset
      disabled={saving}
      className={styles.editor}
      aria-label="Library editor"
    >
      <legend>
        {initial.version ? "Edit" : "New"} {kinds[draft.kind]}
      </legend>
      <div className={styles.grid}>
        <label>
          Entry title
          <input
            autoFocus
            type="text"
            required
            maxLength={120}
            value={draft.title}
            onChange={(e) => change({ title: e.target.value })}
          />
        </label>
        {!draft.board && (
          <label>
            Collection
            <select
              value={draft.kind}
              onChange={(e) => change({ kind: e.target.value as LibraryKind })}
            >
              {libraryKinds
                .filter((k) => k !== "board")
                .map((k) => (
                  <option key={k} value={k}>
                    {kinds[k]}
                  </option>
                ))}
            </select>
          </label>
        )}
        <label>
          Category
          <input
            type="text"
            maxLength={80}
            value={draft.category}
            onChange={(e) => change({ category: e.target.value })}
            placeholder="e.g. Linear equations"
          />
        </label>
        <label>
          SAT skill
          <select
            value={draft.skill}
            onChange={(e) => change({ skill: e.target.value })}
          >
            <option value="">No specific skill</option>
            {SAT_SKILLS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        {draft.board ? "Question or prompt" : "Rule or note"}
        <textarea
          required={!draft.board}
          rows={draft.board ? 2 : 3}
          maxLength={4000}
          value={draft.text}
          onChange={(e) => change({ text: e.target.value })}
        />
      </label>
      {draft.board && (
        <Whiteboard
          board={draft.board}
          prompt={draft.text}
          onChange={(board) => change({ board })}
        />
      )}
      <label>
        Worked example
        <textarea
          rows={2}
          maxLength={3000}
          value={draft.example}
          onChange={(e) => change({ example: e.target.value })}
        />
      </label>
      <label>
        Source link
        <input
          type="text"
          maxLength={500}
          placeholder="https://"
          value={draft.source}
          onChange={(e) => change({ source: e.target.value })}
        />
      </label>
      <label>
        Private notes · always excluded from sharing
        <textarea
          rows={2}
          maxLength={4000}
          value={draft.notes}
          onChange={(e) => change({ notes: e.target.value })}
        />
      </label>
      <small>
        {draft.kind === "handbook"
          ? "Only you can read Handbook entries."
          : "This saves privately. Sharing a selected version is a separate step."}
      </small>
      {error && <p role="alert">{error}</p>}
      <div className={styles.actions}>
        <button
          className={styles.primary}
          type="button"
          onClick={() => void save()}
        >
          {saving ? "Saving…" : draft.board ? "Save board" : "Save entry"}
        </button>
        {initial.version > 0 && (
          <button type="button" onClick={() => void save(true)}>
            Save as new copy
          </button>
        )}
        <button type="button" onClick={onCancel}>
          Cancel edit
        </button>
      </div>
    </fieldset>
  );
}

type Props = {
  accountId?: string | null;
  title: string;
  source?: string;
  text?: string;
  example?: string;
  skill?: string;
  category?: string;
  label?: string;
  board?: boolean;
};
function QuickSave({
  accountId,
  title,
  source = "",
  text = "",
  example = "",
  skill = "",
  category = "",
  label = "Save to Handbook",
  board,
}: Props) {
  const [draft, setDraft] = useState<LibraryEntry | null>(null);
  const [saved, setSaved] = useState(false);
  if (!accountId) return null;
  return (
    <div className={styles.quick}>
      {draft ? (
        <EntryEditor
          accountId={accountId}
          initial={draft}
          onSave={() => {
            setSaved(true);
            setDraft(null);
          }}
          onCancel={() => setDraft(null)}
        />
      ) : (
        <div className={styles.actions}>
          <button
            type="button"
            onClick={() => {
              setSaved(false);
              setDraft({
                ...blankEntry(board ? "board" : "handbook"),
                title,
                source,
                text,
                example,
                skill,
                category,
              });
            }}
          >
            {board ? (
              <PenLine size={16} aria-hidden />
            ) : (
              <BookMarked size={16} aria-hidden />
            )}
            {label}
          </button>
          {saved && (
            <span role="status">
              Saved privately.{" "}
              <a href="/?view=bookmarks#personal-library">Open library</a>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
export function SaveToLibrary(props: Props) {
  return <QuickSave key={props.accountId + ":" + props.source} {...props} />;
}
export function AnnotateQuestion({
  accountId,
  id,
  prompt,
  skill,
  source,
}: {
  accountId?: string | null;
  id: string;
  prompt: string;
  skill?: string;
  source?: string;
}) {
  return (
    <SaveToLibrary
      board
      accountId={accountId}
      title={"Question " + id}
      source={
        source ?? "/?view=question-bank&question=" + encodeURIComponent(id)
      }
      text={prompt}
      skill={skill}
      label="Annotate question"
    />
  );
}
