"use client";
import { useEffect, useRef, useState } from "react";
import { displayDateTime } from "@/lib/client/format";
import { request } from "@/lib/client/api";
import {
  approvedRevision,
  supersededTerms,
  type Term,
  type TermRevision,
} from "@/lib/domain/reviewer-glossary";
import styles from "./ReviewerGlossary.module.css";

type Write = (data: Record<string, unknown>) => Promise<boolean>;
function EntryForm({
  entry,
  write,
  cancel,
}: {
  entry?: Term;
  write: Write;
  cancel?: () => void;
}) {
  const draft = entry?.versions.at(-1);
  return (
    <form
      className={styles.stack}
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        if (
          await write({
            action: "submit",
            id: entry?.id,
            version: entry?.versions.length,
            ...Object.fromEntries(new FormData(form)),
          })
        ) {
          form.reset();
          cancel?.();
        }
      }}
    >
      <div className={styles.pair}>
        <label className="field">
          English term
          <input
            name="english"
            maxLength={100}
            required
            defaultValue={draft?.english}
          />
        </label>
        <label className="field">
          Arabic term (reviewers only)
          <input
            name="arabic"
            dir="auto"
            maxLength={100}
            required
            defaultValue={draft?.arabic}
          />
        </label>
      </div>
      <label className="field">
        English definition
        <textarea
          name="meaning"
          required
          maxLength={600}
          defaultValue={draft?.meaning}
        />
      </label>
      <label className="field">
        Usage example
        <textarea
          name="example"
          required
          maxLength={600}
          defaultValue={draft?.example}
        />
      </label>
      <div className={styles.row}>
        <button className="btn primary" type="submit">
          {entry ? "Submit revision" : "Submit term"}
        </button>
        {cancel && (
          <button className="btn secondary" type="button" onClick={cancel}>
            Cancel revision
          </button>
        )}
      </div>
    </form>
  );
}

function DefinitionView({ item }: { item: TermRevision }) {
  return (
    <div>
      <strong>
        {item.english} · <bdi>{item.arabic}</bdi>
      </strong>
      <p>{item.meaning}</p>
      <p>
        <em>{item.example}</em>
      </p>
    </div>
  );
}

function RevisionCard({
  entry,
  accountId,
  write,
}: {
  entry: Term;
  accountId: string;
  write: Write;
}) {
  const [editing, edit] = useState(false);
  const current = approvedRevision(entry);
  const latest = entry.versions.at(-1)!;
  const version = entry.versions.length;
  return (
    <article className={styles.stack}>
      <small>
        Version {version} ·{" "}
        {latest.decision?.status ?? "awaiting independent review"}
      </small>
      <DefinitionView item={latest} />
      {latest.decision && <p>Review comment · {latest.decision.note}</p>}
      {current && current !== latest && (
        <div className={styles.active}>
          <small>Current approved term</small>
          <DefinitionView item={current} />
        </div>
      )}
      {!latest.decision ? (
        latest.author === accountId ? (
          <p>Another reviewer must decide on your submission.</p>
        ) : (
          <form
            className={styles.stack}
            onSubmit={async (e) => {
              e.preventDefault();
              const action = (
                (e.nativeEvent as SubmitEvent)
                  .submitter as HTMLButtonElement | null
              )?.value;
              if (action)
                await write({
                  action,
                  id: entry.id,
                  version,
                  note: new FormData(e.currentTarget).get("note"),
                });
            }}
          >
            <label className="field">
              Review comment
              <input name="note" required maxLength={400} />
            </label>
            <div className={styles.row}>
              <button type="submit" className="btn secondary" value="reject">
                Reject term
              </button>
              <button type="submit" className="btn primary" value="approve">
                Approve term
              </button>
            </div>
          </form>
        )
      ) : editing ? (
        <EntryForm entry={entry} write={write} cancel={() => edit(false)} />
      ) : (
        <button
          className="btn secondary"
          type="button"
          onClick={() => edit(true)}
        >
          Revise term
        </button>
      )}
      <details>
        <summary>Revision history ({version})</summary>
        {entry.versions.map((item, index) => (
          <div key={index} className={styles.version}>
            <small>
              v{index + 1} ·{" "}
              {item.decision?.status === "approved" && item !== current
                ? "superseded"
                : (item.decision?.status ?? "pending")}{" "}
              · {displayDateTime(item.at)} · author {item.author}
            </small>
            <DefinitionView item={item} />
            {item.decision && (
              <p>
                {item.decision.note} · {displayDateTime(item.decision.at)} ·
                reviewer {item.decision.reviewer}
              </p>
            )}
          </div>
        ))}
      </details>
    </article>
  );
}

function GlossaryDesk({ accountId }: { accountId: string }) {
  const [terms, setTerms] = useState<Term[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [query, search] = useState("");
  const [pendingOnly, setPendingOnly] = useState(false);
  const [excerpt, check] = useState("");
  const sequence = useRef(0);
  async function load(data?: Record<string, unknown>) {
    const id = ++sequence.current;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const result = await request<{ terms: Term[] }>(
        "/api/admin/glossary",
        data ? "POST" : "GET",
        data,
        { accountId, timeoutMs: 15000 },
      );
      if (id !== sequence.current) return false;
      setTerms(result.terms);
      if (data)
        setMessage(
          data.action === "submit"
            ? "Submitted for independent review."
            : "Review saved.",
        );
      return true;
    } catch (e) {
      if (id === sequence.current)
        setError(
          e instanceof Error
            ? e.message
            : "Could not load the reviewer glossary.",
        );
      return false;
    } finally {
      if (id === sequence.current) setBusy(false);
    }
  }
  useEffect(() => {
    void load();
    return () => {
      sequence.current++;
    };
  }, [accountId]);
  const visible = terms?.filter(
    (entry) =>
      (!pendingOnly || !entry.versions.at(-1)?.decision) &&
      entry.versions.some((v) =>
        [v.english, v.arabic, v.meaning, v.example].some((s) =>
          s.toLowerCase().includes(query.trim().toLowerCase()),
        ),
      ),
  );
  const matches = excerpt.trim() ? supersededTerms(terms ?? [], excerpt) : [];
  return (
    <fieldset className={styles.stack} disabled={busy}>
      <legend>Academic terms and examples</legend>
      <p>
        Only administrators can view paired terms. A second reviewer must
        approve each version. Until then, the last approval stays current.
      </p>
      <div className={styles.row}>
        <button
          type="button"
          className="btn secondary"
          onClick={() => void load()}
        >
          Reload glossary
        </button>
        <span role="status">{busy ? "Loading glossary…" : message}</span>
      </div>
      {error && <p role="alert">{error}</p>}
      {terms && (
        <>
          <details>
            <summary>Propose a term</summary>
            <EntryForm write={load} />
          </details>
          <details>
            <summary>Check for superseded terminology</summary>
            <label className="field">
              Text to check
              <textarea
                value={excerpt}
                maxLength={6000}
                onChange={(e) => check(e.target.value)}
              />
            </label>
            {excerpt.trim() && (
              <div role="status">
                {matches.length
                  ? matches.map(([old, current]) => (
                      <p key={old}>
                        Replace <bdi>{old}</bdi> with <bdi>{current}</bdi>.
                      </p>
                    ))
                  : "No superseded terms detected."}
              </div>
            )}
          </details>
          <label className="field">
            Find terms or examples
            <input
              type="search"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <label className={styles.row}>
            <input
              type="checkbox"
              checked={pendingOnly}
              onChange={(e) => setPendingOnly(e.target.checked)}
            />{" "}
            Awaiting review only
          </label>
          {visible?.length ? (
            visible.map((entry) => (
              <RevisionCard
                key={entry.id + ":" + entry.versions.length}
                entry={entry}
                accountId={accountId}
                write={load}
              />
            ))
          ) : (
            <p>
              {terms.length
                ? "No matching terms."
                : "No terms yet. Propose a term to begin."}
            </p>
          )}
        </>
      )}
    </fieldset>
  );
}

export function ReviewerGlossary({ accountId }: { accountId: string }) {
  const [opened, setOpened] = useState(false);
  return (
    <details
      className={`card ${styles.panel}`}
      onToggle={(e) => {
        if (e.currentTarget.open) setOpened(true);
      }}
    >
      <summary>Reviewer glossary</summary>
      {opened && <GlossaryDesk key={accountId} accountId={accountId} />}
    </details>
  );
}
