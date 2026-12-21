"use client";
import { useEffect, useState } from "react";
import {
  BookOpen,
  BookText,
  Calculator,
  Plus,
  Presentation,
  RefreshCw,
} from "lucide-react";
import {
  libraryKinds,
  type LibraryKind,
  type LibraryEntry,
} from "@/lib/domain/personal-library";
import {
  blankEntry,
  EntryEditor,
  kinds,
  libraryChanged,
  libraryRequest,
} from "./SaveToLibrary";
import { LibrarySnapshotView, skillName } from "./LibrarySnapshotView";
import styles from "./Library.module.css";

const icons = {
  handbook: BookOpen,
  formula: Calculator,
  grammar: BookText,
  board: Presentation,
};
type Props = { accountId: string; role: "student" | "instructor" };
export function PersonalLibrary(props: Props) {
  return <Shelf key={props.accountId} {...props} />;
}
function Shelf({ accountId, role }: Props) {
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [kind, setKind] = useState<LibraryKind | "">("");
  const [skill, setSkill] = useState("");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<LibraryEntry | null>(null);
  const [deletion, setDeletion] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let current = true;
    setMessage("");
    setError("");
    setBusy(true);
    setDeletion("");
    libraryRequest(accountId)
      .then(({ entries }) => {
        if (current) setEntries(entries);
      })
      .catch((e) => {
        if (current) setError(e.message);
      })
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
  }, [accountId, refresh]);
  useEffect(() => {
    if (location.hash === "#personal-library")
      document.getElementById("personal-library")?.scrollIntoView();
  }, []);
  function clearFilters() {
    setQuery("");
    setCategory("");
    setSkill("");
    setKind("");
  }
  function edit(item: LibraryEntry) {
    setMessage("");
    setError("");
    setDeletion("");
    setDraft(item);
  }
  async function remove(item: LibraryEntry) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const { entries: remaining } = await libraryRequest(
        accountId,
        item,
        "delete",
      );
      setEntries(remaining);
      setDeletion("");
      clearFilters();
      setMessage("Entry removed from your library.");
      libraryChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to delete. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const categories = [
    ...new Set(entries.map((e) => e.category).filter(Boolean)),
  ].sort();
  const skills = [
    ...new Set(entries.map((e) => e.skill).filter(Boolean)),
  ].sort();
  const search = query.trim().toLowerCase();
  const shown = entries.filter(
    (e) =>
      (!kind || kind === e.kind) &&
      (!skill || e.skill === skill) &&
      (!category || e.category === category) &&
      (!search ||
        [
          e.title,
          e.category,
          skillName(e.skill),
          e.text,
          e.example,
          e.notes,
          e.source,
          e.board?.marks.map((m) => m.text).join(" "),
        ].some((s) => s?.toLowerCase().includes(search))),
  );
  return (
    <section
      className={styles.panel + " card"}
      id="personal-library"
      aria-label="Personal library"
    >
      <header>
        <h2>
          {role === "instructor" ? "Teaching library" : "Personal SAT Handbook"}
        </h2>
        <p>
          {role === "instructor"
            ? "Keep lesson boards and reusable examples here. Choose a saved version separately to share with a class."
            : "Collect lesson notes, formula and grammar examples, and math whiteboards. Everything starts private."}
        </p>
      </header>
      {draft ? (
        <EntryEditor
          initial={draft}
          accountId={accountId}
          onCancel={() => setDraft(null)}
          onSave={(next) => {
            setEntries(next);
            clearFilters();
            setDraft(null);
            setMessage("Saved privately.");
          }}
        />
      ) : (
        <>
          <div
            className={styles.actions}
            role="group"
            aria-label="New library content"
          >
            {libraryKinds.map((k) => {
              const Icon = icons[k];
              return (
                <button
                  key={k}
                  type="button"
                  disabled={busy}
                  onClick={() => edit(blankEntry(k))}
                >
                  <Icon size={17} aria-hidden />
                  {k === "board" ? "New whiteboard" : "New " + k + " entry"}
                  <Plus size={14} aria-hidden />
                </button>
              );
            })}
          </div>
          <div className={styles.grid}>
            <label>
              Search library
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setMessage("");
                  setQuery(e.target.value);
                }}
                placeholder="Title, notes, examples…"
              />
            </label>
            <label>
              Filter by collection
              <select
                value={kind}
                onChange={(e) => {
                  setMessage("");
                  setKind(e.target.value as LibraryKind | "");
                }}
              >
                <option value="">All collections</option>
                {libraryKinds.map((k) => (
                  <option key={k} value={k}>
                    {kinds[k]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Filter by category
              <select
                value={category}
                onChange={(e) => {
                  setMessage("");
                  setCategory(e.target.value);
                }}
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Filter by skill
              <select
                value={skill}
                onChange={(e) => {
                  setMessage("");
                  setSkill(e.target.value);
                }}
              >
                <option value="">All skills</option>
                {skills.map((s) => (
                  <option key={s} value={s}>
                    {skillName(s)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className={styles.actions}>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                clearFilters();
                setRefresh((n) => n + 1);
              }}
            >
              <RefreshCw size={16} aria-hidden />
              Refresh personal library
            </button>
            {(query || kind || category || skill) && (
              <button type="button" onClick={clearFilters}>
                Clear filters
              </button>
            )}
            <span role="status">
              {busy
                ? "Updating library…"
                : message ||
                  (!error &&
                    (entries.length
                      ? shown.length + " matches"
                      : "No entries saved yet."))}
            </span>
          </div>
          {error && <p role="alert">{error}</p>}
          {shown.map((entry) => (
            <details
              key={entry.id + "-" + entry.version}
              className={styles.record}
            >
              <summary>
                {entry.title}{" "}
                <small>
                  {[kinds[entry.kind], entry.category, skillName(entry.skill)]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </summary>
              {entry.kind === "handbook" ? (
                <div className={styles.snapshot}>
                  <p>{entry.text}</p>
                  {entry.example && (
                    <p>
                      <strong>Worked example</strong>
                      <br />
                      {entry.example}
                    </p>
                  )}
                  {entry.source && (
                    <a
                      href={entry.source}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open source in new tab
                    </a>
                  )}
                </div>
              ) : (
                <LibrarySnapshotView
                  snapshot={{ ...entry, kind: entry.kind }}
                />
              )}
              {entry.notes && (
                <p className={styles.notes}>
                  <strong>Private notes</strong>
                  <br />
                  {entry.notes}
                </p>
              )}
              {deletion === entry.id ? (
                <div className={styles.actions}>
                  <p>
                    Delete this private entry? Copies already shared are managed
                    separately.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void remove(entry)}
                  >
                    Confirm deletion
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setDeletion("")}
                  >
                    Keep entry
                  </button>
                </div>
              ) : (
                <div className={styles.actions}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => edit(entry)}
                  >
                    {entry.board ? "Edit board" : "Edit entry"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setDeletion(entry.id)}
                  >
                    Delete entry
                  </button>
                </div>
              )}
            </details>
          ))}
        </>
      )}
    </section>
  );
}
