"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { request } from "@/lib/client/api";
import { displayDateTime } from "@/lib/client/format";
import { SAT_SKILLS } from "@/lib/domain/sat-skills";
import {
  concerns,
  coverageRows,
  type CatalogOverview,
  type CatalogDetail,
  type CatalogEntry,
  type InstructorReports,
  type QualityAlert,
} from "@/lib/domain/catalog-review";
import styles from "./CatalogReview.module.css";

const adminUrl = "/api/admin/content-governance?view=review";
const failure = (e: unknown) =>
  e instanceof Error ? e.message : "Could not load review details.";
const label = (value: string) =>
  value === "rw"
    ? "Reading & Writing"
    : value === "math"
      ? "Math"
      : value.slice(0, 1).toUpperCase() + value.slice(1);
const secondary = "btn secondary small";

function useDesk<T extends { revision: number }>(
  accountId: string,
  url: string,
) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const version = useRef(0);
  const load = async (payload?: Record<string, unknown>) => {
    const call = ++version.current;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const result = await request<T>(
        url,
        payload ? "POST" : "GET",
        payload ? { ...payload, revision: data?.revision } : undefined,
        { accountId },
      );
      if (call !== version.current) return false;
      setData(result);
      if (payload) setMessage("Saved to review history.");
      return true;
    } catch (e) {
      if (call === version.current) setError(failure(e));
      return false;
    } finally {
      if (call === version.current) setBusy(false);
    }
  };
  useEffect(
    () => () => {
      version.current++;
    },
    [],
  );
  const controls = (title: string) => (
    <>
      <div className={styles.row}>
        <h3>{title}</h3>
        <button
          type="button"
          className={secondary}
          onClick={() => void load()}
          disabled={busy}
        >
          {data ? "Reload reviews" : "Open " + title.toLowerCase()}
        </button>
      </div>
      {busy && <p role="status">Updating review records…</p>}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </>
  );
  return { data, controls, busy, load };
}

export function QuestionQualityAlerts({ accountId }: { accountId: string }) {
  const { data, controls, load, busy } = useDesk<InstructorReports>(
    accountId,
    "/api/question-alerts",
  );
  const [filter, setFilter] = useState("");
  const [id, setId] = useState("");
  const [issue, setIssue] = useState<string>(concerns[0]);
  const [note, setNote] = useState("");
  const matches =
    data?.items.filter((item) =>
      item.title.toLowerCase().includes(filter.trim().toLowerCase()),
    ) ?? [];
  const choice = matches.find((i) => i.id === id) ?? matches[0];
  return (
    <section
      className={"card " + styles.desk}
      aria-label="Question quality alerts"
    >
      {controls("Question quality alerts")}
      <p className="muted">
        Flag a SAT Studio practice question for the content reviewers. Leave out
        student names, answers and restricted material.
      </p>
      {data && (
        <>
          <div className={styles.grid}>
            <label>
              Find by question ID or skill
              <input
                type="search"
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setId("");
                }}
              />
            </label>
            <label>
              Practice question
              <select
                value={choice?.id ?? ""}
                onChange={(e) => setId(e.target.value)}
              >
                {matches.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Issue type
              <select value={issue} onChange={(e) => setIssue(e.target.value)}>
                {concerns.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          {choice ? (
            <p className={styles.notice}>{choice.title}</p>
          ) : (
            <p>No matching practice questions.</p>
          )}
          <label>
            Explain the concern
            <textarea
              rows={3}
              value={note}
              minLength={8}
              maxLength={800}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <div className={styles.row}>
            <button
              type="button"
              className="btn primary"
              disabled={!choice || busy || note.trim().length < 8}
              onClick={async () => {
                if (
                  await load({
                    id: choice.id,
                    version: choice.version,
                    action: "report",
                    note,
                    concern: issue,
                  })
                )
                  setNote("");
              }}
            >
              Send quality alert
            </button>
            <small>
              Use 8–800 characters. Each issue is reviewed once per edition.
            </small>
          </div>
          <h4>My reports</h4>
          {!data.alerts.length && <p>No alerts yet.</p>}
          {data.alerts
            .slice()
            .reverse()
            .map((a) => (
              <article
                key={a.id + a.concern + a.timeline[0].at}
                className={styles.box}
              >
                <strong>
                  {a.id} · {a.concern}
                </strong>
                <p>{a.note}</p>
                {a.timeline.map((t) => (
                  <p key={t.at}>
                    {label(t.stage)} · {displayDateTime(t.at)}
                  </p>
                ))}
              </article>
            ))}
        </>
      )}
    </section>
  );
}

function Preview({ item }: { item: CatalogEntry }) {
  return (
    <article className={styles.box}>
      <h4>{item.title}</h4>
      <small>
        {[
          item.channel,
          item.section && label(item.section),
          item.skill,
          item.difficulty,
          item.source,
          item.rights,
        ]
          .filter(Boolean)
          .join(" · ")}
      </small>
      <p>
        <small>Edition {item.version.slice(0, 12)}</small>
      </p>
      {item.issues.length > 0 ? (
        <p className={styles.notice}>
          Needs correction · {item.issues.join(", ")}
        </p>
      ) : (
        <p className="muted">
          Structure checks passed. Confirm accuracy and evidence independently.
        </p>
      )}
      {item.video && (
        <video
          aria-label={item.title + " with transcript below"}
          src={item.video}
          controls
          preload="metadata"
        />
      )}
      {item.preview ? (
        item.preview.map((p, i) => <p key={i}>{p}</p>)
      ) : (
        <p className={styles.notice}>
          Protected material. Use the private review packet for this edition to
          inspect the question and answer.
        </p>
      )}
      {item.members && (
        <details>
          <summary>Module question references</summary>
          {item.members.map((id) => (
            <p key={id}>{id}</p>
          ))}
        </details>
      )}
    </article>
  );
}

type Save = (payload: Record<string, unknown>) => Promise<boolean>;
function Reviewer({
  detail,
  busy,
  save,
  alerts,
}: {
  detail: CatalogDetail;
  busy: boolean;
  save: Save;
  alerts: QualityAlert[];
}) {
  const { entry, history, pair } = detail;
  const [note, setNote] = useState("");
  const [checked, setChecked] = useState(false);
  const valid = note.trim().length >= 8 && !busy;
  const decide = async (action: string, ref?: string) => {
    if (
      await save({
        action,
        ref,
        id: entry.id,
        version: entry.version,
        note,
        independent: checked,
      })
    ) {
      setChecked(false);
      setNote("");
    }
  };
  const stage =
    history.at(-1)?.version === entry.version
      ? history.at(-1)?.action
      : "pending";
  return (
    <>
      {pair ? (
        <>
          <h4>{entry.title}</h4>
          <div className={styles.compare}>
            {pair.map((q) => (
              <Preview key={q.id} item={q} />
            ))}
          </div>
        </>
      ) : (
        <Preview item={entry} />
      )}
      <label>
        Reviewer feedback and evidence
        <textarea
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          minLength={8}
          maxLength={800}
          placeholder="Describe the finding and cite a private evidence reference."
        />
      </label>
      <small>
        Use 8–800 characters. Exclude learner details and protected questions.
      </small>
      {alerts.map((a) => {
        const stage = a.steps.at(-1)?.stage;
        return (
          <article className={styles.box} key={a.ref}>
            <strong>
              {a.concern} · {stage}
            </strong>
            {a.steps.map((step) => (
              <p key={step.stage}>
                {label(step.stage)} · {displayDateTime(step.at)} · {step.note}
              </p>
            ))}
            {a.version !== entry.version ? (
              <p>Previous edition</p>
            ) : stage === "submitted" ? (
              <button
                className={secondary}
                disabled={!valid}
                onClick={() => void decide("investigating", a.ref)}
              >
                Start investigation
              </button>
            ) : (
              stage === "investigating" && (
                <div className={styles.row}>
                  <button
                    className={secondary}
                    disabled={!valid}
                    onClick={() => void decide("upheld", a.ref)}
                  >
                    Uphold and return item
                  </button>
                  <button
                    className={secondary}
                    disabled={!valid}
                    onClick={() => void decide("dismissed", a.ref)}
                  >
                    Dismiss with reason
                  </button>
                </div>
              )
            )}
          </article>
        );
      })}
      {pair ? (
        <div className={styles.row}>
          <button
            type="button"
            className={secondary}
            disabled={!valid || stage === "distinct"}
            onClick={() => void decide("distinct")}
          >
            Keep distinct
          </button>
          <button
            type="button"
            className={secondary}
            disabled={!valid || stage === "duplicate"}
            onClick={() => void decide("duplicate")}
          >
            Confirm duplicate and withhold second
          </button>
        </div>
      ) : (
        <>
          <p className="muted">
            Returning or rejecting a version stops new use. Existing attempts
            retain their history. Reinstatement needs an academic review and a
            separate rights decision by another administrator.
          </p>
          {!entry.issues.length &&
            entry.channel !== "Archived" &&
            stage !== "approved" && (
              <label>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                />{" "}
                I am independent of the author. I checked{" "}
                {stage === "endorsed"
                  ? "source evidence and usage rights"
                  : "academic accuracy, keys, examples and accessible alternatives"}{" "}
                for this edition.
              </label>
            )}
          <div className={styles.row}>
            {!entry.issues.length &&
              entry.channel !== "Archived" &&
              stage !== "approved" && (
                <button
                  type="button"
                  className="btn primary small"
                  disabled={!checked || !valid}
                  onClick={() =>
                    void decide(stage === "endorsed" ? "approved" : "endorsed")
                  }
                >
                  {stage === "endorsed"
                    ? "Approve usage rights"
                    : "Record academic review"}
                </button>
              )}
            <button
              type="button"
              className={secondary}
              disabled={!valid || stage === "returned"}
              onClick={() => void decide("returned")}
            >
              Return for correction
            </button>
            <button
              type="button"
              className={secondary}
              disabled={!valid || stage === "rejected"}
              onClick={() => void decide("rejected")}
            >
              Reject edition
            </button>
          </div>
        </>
      )}
      <h4>Decision history</h4>
      {!history.length && <p>No decisions recorded.</p>}
      {history
        .slice()
        .reverse()
        .map((d, i) => (
          <article className={styles.box} key={i}>
            <strong>
              {label(d.action)} · {displayDateTime(d.at)}
            </strong>
            <p>{d.note}</p>
            <small>
              Edition {d.version.slice(0, 12)} · Reviewer {d.actor}
            </small>
          </article>
        ))}
    </>
  );
}

const initial = {
  kind: "Question",
  section: "",
  skill: "",
  difficulty: "",
  channel: "",
  query: "",
  stage: "",
};
type Filter = typeof initial;
function ReviewList({
  data,
  accountId,
  busy,
  save,
}: {
  data: CatalogOverview;
  accountId: string;
  busy: boolean;
  save: Save;
}) {
  const [filter, setFilter] = useState(initial);
  const [selected, setSelected] = useState("");
  const [limit, setLimit] = useState(12);
  const [detail, setDetail] = useState<CatalogDetail>();
  const [error, setError] = useState("");
  const [onlyShortages, setOnlyShortages] = useState(false);
  const [retry, setRetry] = useState(0);
  const [coverage, setCoverage] = useState(false);
  const cells = useMemo(() => coverageRows(data.rows), [data.rows]);
  const options = SAT_SKILLS.filter(
    (s) => !filter.section || s.section === filter.section,
  );
  const visible = cells.filter(
    (c) =>
      (!filter.section || filter.section === c.section) &&
      (!filter.skill || filter.skill === c.skill) &&
      (!filter.difficulty || filter.difficulty === c.difficulty) &&
      (!onlyShortages || c.available + c.approved < 2),
  );
  const active = data.alerts.filter((a) => a.steps.length < 3);
  const matches = data.rows.filter(
    (r) =>
      (!filter.kind || filter.kind === r.kind) &&
      (!filter.section || filter.section === r.section) &&
      (!filter.skill || filter.skill === r.skill) &&
      (!filter.difficulty || filter.difficulty === r.difficulty) &&
      (!filter.channel || filter.channel === r.channel) &&
      (!filter.stage || filter.stage === r.status) &&
      (!filter.query ||
        (r.id + " " + r.title)
          .toLowerCase()
          .includes(filter.query.trim().toLowerCase())),
  );
  const edit = (patch: Partial<Filter>) => {
    setFilter((old) => ({ ...old, ...patch }));
    setSelected("");
    setLimit(12);
  };
  useEffect(() => {
    let active = true;
    setDetail(undefined);
    setError("");
    if (selected)
      void request<CatalogDetail>(
        adminUrl + "&id=" + encodeURIComponent(selected),
        "GET",
        undefined,
        { accountId },
      )
        .then((result) => {
          if (active) setDetail(result);
        })
        .catch((e) => {
          if (active) setError(failure(e));
        });
    return () => {
      active = false;
    };
  }, [selected, data.revision, accountId, retry]);
  const choose = (name: keyof Filter, title: string, items: string[]) => (
    <label>
      {title}
      <select
        value={filter[name]}
        onChange={(e) =>
          edit({
            ...(name === "kind" || name === "section" ? { skill: "" } : {}),
            ...(name === "kind" ? initial : {}),
            [name]: e.target.value,
          })
        }
      >
        <option value="">All</option>
        {items.map((t) => (
          <option key={t} value={t}>
            {label(t)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      <div className={styles.row}>
        <button
          type="button"
          className={secondary}
          onClick={() => setCoverage(!coverage)}
          aria-expanded={coverage}
        >
          {coverage ? "Hide coverage" : "Curriculum coverage"}
        </button>
        <button
          type="button"
          className={secondary}
          onClick={() => edit({ ...initial, kind: "Comparison" })}
        >
          Compare duplicates
        </button>
        <button
          type="button"
          className={secondary}
          onClick={() => edit({ ...initial, kind: "Exam" })}
        >
          Exam quality
        </button>
        <button
          type="button"
          className={secondary}
          onClick={() => edit(initial)}
        >
          Reset filters
        </button>
      </div>
      <details>
        <summary>Instructor alerts · {active.length} open</summary>
        {!data.alerts.length && <p>No reports yet.</p>}
        {data.alerts
          .slice()
          .reverse()
          .map((a) => (
            <button
              type="button"
              className={styles.entry}
              key={a.ref}
              onClick={() => {
                edit({ ...initial, query: a.id });
                setSelected(a.id);
              }}
            >
              {a.concern} · {a.id} · {a.steps.at(-1)?.stage}
            </button>
          ))}
      </details>
      <div className={styles.grid}>
        {choose("section", "SAT section", ["math", "rw"])}
        <label>
          Curriculum skill
          <select
            value={filter.skill}
            onChange={(e) => edit({ skill: e.target.value })}
          >
            <option value="">All</option>
            {options.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        {choose("difficulty", "Question difficulty", [
          "easy",
          "medium",
          "hard",
        ])}
      </div>
      {coverage && (
        <>
          <p>
            Current questions only. Available means in practice and awaiting
            independent sign-off. Approved counts signed-off practice.
            Restricted includes withheld items, diagnostic, mastery and
            protected banks.
          </p>
          <label>
            <input
              type="checkbox"
              checked={onlyShortages}
              onChange={(e) => setOnlyShortages(e.target.checked)}
            />{" "}
            Show shortages only · fewer than two practice items
          </label>
          <div
            role="region"
            aria-label="Coverage by skill"
            tabIndex={0}
            className={styles.scroll}
          >
            <table>
              <caption>
                Current SAT bank · {visible.reduce((n, c) => n + c.total, 0)}{" "}
                items in view
              </caption>
              <thead>
                <tr>
                  {[
                    "Skill and difficulty",
                    "Available",
                    "Approved",
                    "Restricted",
                    "Total",
                  ].map((t) => (
                    <th key={t} scope="col">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((c) => (
                  <tr key={c.skill + c.difficulty}>
                    <th scope="row">
                      <button
                        type="button"
                        onClick={() => {
                          edit({
                            ...initial,
                            section: c.section,
                            skill: c.skill,
                            difficulty: c.difficulty,
                          });
                          setCoverage(false);
                        }}
                      >
                        {c.label} · {c.difficulty}
                        {c.available + c.approved < 2 ? " · Shortage" : ""}
                      </button>
                    </th>
                    <td>{c.available}</td>
                    <td>{c.approved}</td>
                    <td>{c.restricted}</td>
                    <td>{c.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!visible.length && <p>No matching cells.</p>}
          </div>
        </>
      )}
      <div className={styles.grid}>
        {choose("kind", "Review category", [
          "Question",
          "Lesson",
          "Vocabulary",
          "Video",
          "Exam",
          "Comparison",
        ])}
        {choose("channel", "Catalog source", [
          "Practice",
          "Diagnostic",
          "Mastery",
          "Protected",
          "Archived",
          "Library",
          "Comparison",
        ])}
        {choose("stage", "Decision", [
          "pending",
          "changed",
          "endorsed",
          "approved",
          "returned",
          "rejected",
          "duplicate",
          "distinct",
        ])}
        <label>
          Title or reference
          <input
            type="search"
            value={filter.query}
            onChange={(e) => edit({ query: e.target.value })}
          />
        </label>
      </div>
      <h4>{matches.length} matching items</h4>
      {!matches.length && <p>Try another reference or reset the filters.</p>}
      <div className={styles.scroll}>
        {matches.slice(0, limit).map((r) => (
          <button
            type="button"
            key={r.id}
            className={styles.entry}
            aria-pressed={r.id === selected}
            onClick={() => setSelected(r.id)}
          >
            <strong>{r.title}</strong>
            <small>
              {r.channel} · {r.status}
              {r.blocked ? " · withheld" : ""}
            </small>
          </button>
        ))}
        {matches.length > limit && (
          <button
            type="button"
            className={secondary}
            onClick={() => setLimit((n) => n + 30)}
          >
            Show more items
          </button>
        )}
      </div>
      {selected &&
        (error ? (
          <p role="alert">
            {error}{" "}
            <button
              className={secondary}
              onClick={() => setRetry((n) => n + 1)}
            >
              Retry preview
            </button>
          </p>
        ) : detail?.entry.id === selected ? (
          <Reviewer
            key={selected}
            detail={detail}
            busy={busy}
            save={save}
            alerts={data.alerts.filter((a) => a.id === selected)}
          />
        ) : (
          <p role="status">Loading this edition…</p>
        ))}
    </>
  );
}

export function CatalogReview({ accountId }: { accountId: string }) {
  const { controls, data, busy, load } = useDesk<CatalogOverview>(
    accountId,
    adminUrl,
  );
  return (
    <section className={"card " + styles.desk} aria-label="Catalog reviews">
      {controls("Catalog reviews")}
      <p className="muted">
        Inspect individual questions and learning materials, compare possible
        duplicates and follow up on instructor alerts.
      </p>
      {data && (
        <ReviewList data={data} accountId={accountId} busy={busy} save={load} />
      )}
    </section>
  );
}
