"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { DateInput } from "@/components/molecules/DateInput";
import { request } from "@/lib/client/api";
import {
  licenseState,
  type ResourceView,
  type ReviewView,
  type Input,
  type Material,
} from "@/lib/domain/resources";
import {
  resourceMatches,
  comparisonKey,
} from "@/lib/domain/resource-comparisons";
import { QuestionDrawing } from "@/features/classrooms/ClassroomQuestionPreview";
import { CoursePreview } from "@/features/courses/CoursePreview";
import { LibrarySnapshotView } from "@/features/library/LibrarySnapshotView";
import styles from "./ResourceDesk.module.css";

type Role = "student" | "instructor" | "center" | "admin";
type Save = (input: Input) => Promise<boolean>;
const api = "/api/resources";
const stamp = (value: number) =>
  new Date(value).toLocaleString("en-US", {
    timeZone: "UTC",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " UTC";
const values = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
};
function MaterialPreview({ item }: { item: Material }) {
  if (item.kind === "course") return <CoursePreview template={item.template} />;
  if (item.kind === "library")
    return <LibrarySnapshotView snapshot={item.snapshot} />;
  if (item.kind === "question") {
    const q = item.question;
    return (
      <div>
        <small>
          {q.section === "math" ? "Math" : "Reading & Writing"} · {q.skill} ·{" "}
          {q.difficulty} · {q.source}
        </small>
        <p>{q.passage}</p>
        <strong>{q.prompt}</strong>
        {q.diagram && <QuestionDrawing diagram={q.diagram} />}
        {q.options.length > 0 && (
          <ol type="A">
            {q.options.map((o, i) => (
              <li key={i}>{o}</li>
            ))}
          </ol>
        )}
        <p>Answer · {q.numericAnswer ?? q.options[q.correct]}</p>
        <p>{q.explanation}</p>
      </div>
    );
  }
  return (
    <>
      <p>{item.text}</p>
      <h4>Accessible explanation</h4>
      <p>{item.alternative}</p>
    </>
  );
}
function LicenseFields({ item }: { item?: ReviewView }) {
  const [expires, setExpires] = useState(item?.license.expires ?? "");
  return (
    <>
      <label>
        Rights holder
        <input
          name="owner"
          required
          maxLength={120}
          defaultValue={item?.license.owner}
        />
      </label>
      <label>
        License expires (UTC)
        <DateInput
          name="expires"
          required
          value={expires}
          onChange={setExpires}
        />
      </label>
      <label className={styles.wide}>
        License and permitted use
        <textarea
          name="terms"
          required
          minLength={5}
          maxLength={600}
          defaultValue={item?.license.terms}
        />
      </label>
    </>
  );
}
function Submission({
  view,
  role,
  save,
  previous,
  renew = false,
}: {
  view: ResourceView;
  role: Role;
  save: Save;
  previous?: ReviewView;
  renew?: boolean;
}) {
  const [kind, setKind] = useState<string>(previous?.material.kind ?? "lesson");
  const fromLibrary = kind === "course" || kind === "question";
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    const form = e.currentTarget,
      input = values(e);
    const source = view.sources.find(
      (s) => s.kind === kind && s.id === input.sourceId,
    );
    if (
      await save({
        ...input,
        sourceVersion: source?.version,
        action: renew ? "renew" : "submit",
        previous: previous?.id,
        revision: previous?.revision,
        id: crypto.randomUUID(),
      })
    ) {
      form.reset();
      setKind("lesson");
    }
  };
  const content = previous?.material;
  return (
    <details className={styles.box}>
      <summary>
        {renew
          ? "Renew rights"
          : previous
            ? "Revise and resubmit"
            : "Submit a resource"}
      </summary>
      <form onSubmit={submit} className={styles.grid}>
        {!renew && (
          <>
            <label>
              Resource title
              <input
                name="title"
                maxLength={120}
                required
                defaultValue={previous?.title}
              />
            </label>
            <label>
              Collection
              <input
                name="collection"
                maxLength={80}
                required
                defaultValue={previous?.collection}
              />
            </label>
            <label>
              Material type
              <select
                name="kind"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                <option value="lesson">Lesson</option>
                <option value="worksheet">Worksheet</option>
                <option value="vocabulary">Vocabulary card</option>
                {role === "instructor" && (
                  <>
                    <option value="course">Course template</option>
                    <option value="question">Worked bank question</option>
                  </>
                )}
              </select>
            </label>
            {role === "instructor" && !previous && (
              <label>
                Review destination
                <select name="institution" required={kind === "course"}>
                  <option value="">
                    {kind === "course"
                      ? "Choose a connected center"
                      : "Platform reviewers"}
                  </option>
                  {view.centers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · center ownership
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className={styles.wide}>
              Original source
              <input
                name="source"
                maxLength={400}
                required
                defaultValue={previous?.source}
              />
            </label>
            {fromLibrary ? (
              <label className={styles.wide}>
                Version to submit
                <select key={kind} name="sourceId" required>
                  <option value="">Select a saved {kind}</option>
                  {view.sources
                    .filter((s) => s.kind === kind)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} · v{s.version}
                      </option>
                    ))}
                </select>
              </label>
            ) : (
              <>
                <label>
                  Material
                  <textarea
                    name="text"
                    required
                    minLength={12}
                    maxLength={12000}
                    defaultValue={
                      content && "text" in content ? content.text : ""
                    }
                  />
                </label>
                <label>
                  Accessible explanation
                  <textarea
                    name="alternative"
                    required
                    minLength={8}
                    maxLength={4000}
                    defaultValue={
                      content && "alternative" in content
                        ? content.alternative
                        : ""
                    }
                  />
                </label>
              </>
            )}
          </>
        )}
        <LicenseFields item={previous} />
        <small className={styles.wide}>
          {role === "center"
            ? "An independent administrator reviews the submitted material for your center."
            : role === "instructor"
              ? "Platform releases are visible to students and instructors. Center submissions enter the selected center’s library."
              : "Another administrator must review your work."}{" "}
          Include only rights-cleared content without student information.
        </small>
        <button className="btn primary" type="submit">
          {renew ? "Submit renewal" : "Send for review"}
        </button>
      </form>
    </details>
  );
}
function Review({
  item,
  role,
  view,
  save,
}: {
  item: ReviewView;
  role: Role;
  view: ResourceView;
  save: Save;
}) {
  const { id, revision, status, license } = item;
  const [decision, setDecision] = useState("approve");
  const matches =
    item.canReview && item.material.kind === "question"
      ? resourceMatches(item, view.records)
      : [];
  const change = (action: string, input: Input = {}) =>
    save({ ...input, action, id, revision });
  const latest = !view.records.some(
    (r) => r.series === item.series && r.version > item.version,
  );
  const state = licenseState(license, Date.now());
  return (
    <details className={styles.box}>
      <summary>
        {item.title} · v{item.version} · {status}
        {state !== "current" && <strong> · {state}</strong>}
      </summary>
      <p>
        {item.collection} · {item.material.kind} · {item.by} ·{" "}
        {item.institution ? "Center library" : "Platform"}
      </p>
      <p>Source · {item.source}</p>
      {matches.length ? (
        <div className={styles.grid}>
          <article>
            <h4>Submitted version</h4>
            <MaterialPreview item={item.material} />
          </article>
          {matches.map(({ row, types }) => (
            <article key={row.id} className={styles.box}>
              <h4>Potential match · {types.join(" · ")}</h4>
              <p>
                {row.title} · v{row.version}
              </p>
              <MaterialPreview item={row.material} />
            </article>
          ))}
        </div>
      ) : (
        <MaterialPreview item={item.material} />
      )}
      <p>
        Rights · {license.owner} · {license.terms} · expires {license.expires}{" "}
        UTC
      </p>
      {item.schedule && (
        <p>
          Release {stamp(item.schedule.release)} · Exam {item.schedule.exam}
        </p>
      )}
      <details>
        <summary>Review and distribution history</summary>
        <ol>
          {item.history.map((h, i) => (
            <li key={i}>
              {stamp(h.at)} · {h.action} · {h.note}
              {h.compared && (
                <small>
                  Compared with{" "}
                  {h.compared
                    .map((id) => view.records.find((r) => r.id === id))
                    .map((r) =>
                      r ? r.title + " v" + r.version : "Earlier version",
                    )
                    .join(", ")}
                </small>
              )}
            </li>
          ))}
        </ol>
      </details>
      {status === "submitted" && item.canReview && (
        <form
          className={styles.grid}
          onSubmit={(e) => {
            const input = values(e);
            void change(decision, {
              ...input,
              confirmed: input.confirmed === "on",
            });
          }}
        >
          <label>
            Review decision
            <select
              value={decision}
              onChange={(e) => setDecision(e.target.value)}
            >
              <option value="approve">Approve</option>
              <option value="return">Return for revision</option>
              <option value="reject">Reject</option>
            </select>
          </label>
          <label>
            Reviewer comments
            <textarea name="note" required minLength={4} maxLength={800} />
          </label>
          {decision === "approve" && matches.length > 0 && (
            <label className={styles.wide}>
              <input
                type="checkbox"
                key={comparisonKey(matches)}
                name="comparison"
                value={comparisonKey(matches)}
                required
              />{" "}
              I compared each flagged version and explained why this question
              should be kept.
            </label>
          )}
          {decision === "approve" && (
            <label className={styles.wide}>
              <input type="checkbox" name="confirmed" required /> I checked
              accuracy, accessible alternatives, the source and permission to
              distribute.
            </label>
          )}
          <button className="btn primary">Record decision</button>
        </form>
      )}
      {item.canManage && (
        <>
          {status === "approved" && state !== "expired" && (
            <button
              className="btn primary"
              type="button"
              onClick={() => void change("publish")}
            >
              Publish version
            </button>
          )}
          {status === "published" && role === "center" && (
            <>
              {state !== "expired" && (
                <form
                  className={styles.grid}
                  onSubmit={(e) => void change("grant", values(e))}
                >
                  <label>
                    Classroom access
                    <select name="roomId" required>
                      <option value="">Select an approved classroom</option>
                      {view.rooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="btn primary">Grant access</button>
                </form>
              )}
              {item.grants
                .filter((g) => !g.ended)
                .map((g) => (
                  <button
                    className="btn"
                    key={g.roomId}
                    onClick={() => void change("revoke", { roomId: g.roomId })}
                  >
                    Revoke access · {g.name}
                  </button>
                ))}
            </>
          )}
          {status !== "retired" && (
            <details>
              <summary>Publication controls</summary>
              <form
                className={styles.grid}
                onSubmit={(e) => {
                  const input = values(e);
                  void change(String(input.action), input);
                }}
              >
                <label>
                  Change
                  <select name="action">
                    {status === "scheduled" && (
                      <option value="cancel">Cancel schedule</option>
                    )}
                    {["scheduled", "published"].includes(status) && (
                      <option value="withdraw">Withdraw</option>
                    )}
                    <option value="retire">Retire permanently</option>
                  </select>
                </label>
                <label>
                  Reason
                  <input name="note" required minLength={4} maxLength={500} />
                </label>
                <button className="btn">Confirm change</button>
              </form>
            </details>
          )}
        </>
      )}
      {latest && status !== "retired" && item.mine && (
        <Submission role={role} view={view} save={save} previous={item} />
      )}
      {latest && status !== "retired" && (item.mine || item.canManage) && (
        <Submission role={role} view={view} save={save} previous={item} renew />
      )}
    </details>
  );
}
function Publishing({ records, save }: { records: ReviewView[]; save: Save }) {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [calendar, setCalendar] = useState(false);
  const selected = records.filter(
    (r) => r.canManage && ["approved", "scheduled"].includes(r.status),
  );
  const [ids, setIds] = useState<string[]>([]);
  const batch = selected.filter((r) => ids.includes(r.id));
  const scheduled = selected
    .filter((r) => r.schedule)
    .sort((a, b) => a.schedule!.release - b.schedule!.release);
  const start = new Date(month + "-01T00:00Z");
  const days = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const publish = async (action: string, input: Input = {}) => {
    if (
      await save({
        ...input,
        action,
        selection: batch.map(({ id, revision }) => ({ id, revision })),
      })
    )
      setIds([]);
  };
  return (
    <details className={styles.box}>
      <summary>Publishing calendar · {scheduled.length} scheduled</summary>
      <div className={styles.row}>
        <button
          type="button"
          className="btn"
          aria-pressed={!calendar}
          onClick={() => setCalendar(false)}
        >
          List
        </button>
        <button
          type="button"
          className="btn"
          aria-pressed={calendar}
          onClick={() => setCalendar(true)}
        >
          Calendar
        </button>
      </div>
      {calendar ? (
        <>
          <label>
            Release month (UTC)
            <DateInput
              value={month + "-01"}
              onChange={(d) => {
                if (d) setMonth(d.slice(0, 7));
              }}
            />
          </label>
          <div className={styles.month}>
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <strong key={day}>{day}</strong>
            ))}
            {Array.from({ length: days }, (_, i) => (
              <div
                key={i}
                style={
                  !i ? { gridColumnStart: start.getUTCDay() + 1 } : undefined
                }
              >
                {i + 1}
                {scheduled
                  .filter(
                    (r) =>
                      new Date(r.schedule!.release)
                        .toISOString()
                        .slice(0, 10) ===
                      month + "-" + String(i + 1).padStart(2, "0"),
                  )
                  .map((r) => (
                    <small key={r.id}>
                      {r.title} · {stamp(r.schedule!.release)}
                    </small>
                  ))}
              </div>
            ))}
          </div>
        </>
      ) : scheduled.length ? (
        <ul>
          {scheduled.map((r) => (
            <li key={r.id}>
              {stamp(r.schedule!.release)} · {r.title} v{r.version} · Exam{" "}
              {r.schedule!.exam}
            </li>
          ))}
        </ul>
      ) : (
        <p>No scheduled releases.</p>
      )}
      <h4>Preview a release</h4>
      {!selected.length && (
        <p>Approved versions appear here after independent review.</p>
      )}
      {selected.map((r) => (
        <label key={r.id}>
          <input
            type="checkbox"
            checked={ids.includes(r.id)}
            onChange={(e) =>
              setIds(
                e.target.checked
                  ? [...ids, r.id]
                  : ids.filter((id) => id !== r.id),
              )
            }
          />{" "}
          {r.title} · v{r.version} · {r.status}
        </label>
      ))}
      {batch.length > 0 && (
        <>
          {batch.map((r) => (
            <article key={r.id}>
              <h4>{r.title}</h4>
              <MaterialPreview item={r.material} />
              <p>
                {r.license.terms} · expires {r.license.expires}
              </p>
            </article>
          ))}
          <button className="btn" onClick={() => void publish("publish")}>
            Publish selected now
          </button>
          <form
            className={styles.grid}
            onSubmit={(e) => {
              const input = values(e);
              void publish("schedule", {
                ...input,
                release: Date.parse(input.release + "Z"),
              });
            }}
          >
            <label>
              Release (UTC)
              <DateInput name="release" withTime required />
            </label>
            <label>
              Exam date
              <DateInput name="exam" required />
            </label>
            <button className="btn primary">Schedule or reschedule</button>
          </form>
        </>
      )}
    </details>
  );
}
function Sharing({
  view,
  role,
  save,
}: {
  view: ResourceView;
  role: Role;
  save: Save;
}) {
  const teacher = role === "instructor";
  return (
    <details className={styles.box}>
      <summary>Share a saved entry</summary>
      <p>
        {teacher
          ? "Share a book entry or board snapshot with an approved class. Private notes stay in your library."
          : "Send one formula or grammar entry to your classroom instructor. No other students will see it."}{" "}
        Later edits stay private.
      </p>
      {!view.rooms.length || !view.library.length ? (
        <small>
          Save an eligible entry and connect to a classroom to begin.
        </small>
      ) : (
        <form
          className={styles.grid}
          onSubmit={(e) => {
            const input = values(e),
              source = view.library.find((i) => i.id === input.sourceId);
            void save({
              ...input,
              action: "share",
              id: crypto.randomUUID(),
              sourceVersion: source?.version,
            });
          }}
        >
          <label>
            Library entry
            <select name="sourceId" required>
              <option value="">Select one entry</option>
              {view.library.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} · {s.kind} v{s.version}
                </option>
              ))}
            </select>
          </label>
          <label>
            {teacher ? "Recipient classroom" : "Instructor’s classroom"}
            <select name="roomId" required>
              <option value="">Choose a class</option>
              {view.rooms.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <button className="btn primary">Share this version</button>
        </form>
      )}
      {view.shares.map((s) => (
        <div key={s.id} className={styles.row}>
          {s.title} · v{s.version} · {s.name}
          {s.ended ? (
            <small>Revoked</small>
          ) : (
            <button
              type="button"
              className="btn"
              onClick={() =>
                void save({ action: "unshare", roomId: s.roomId, id: s.id })
              }
            >
              Stop sharing
            </button>
          )}
        </div>
      ))}
    </details>
  );
}

export function ResourceDesk({
  accountId,
  role,
}: {
  accountId: string;
  role: Role;
}) {
  const [view, setView] = useState<ResourceView>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const sequence = useRef(0);
  const load = useCallback(
    async (input?: Input) => {
      const token = ++sequence.current;
      setBusy(true);
      setError("");
      setMessage("");
      try {
        const result = await request<ResourceView>(
          api,
          input ? "POST" : "GET",
          input,
          { accountId },
        );
        if (token !== sequence.current) return false;
        setView(result);
        if (input) setMessage("Library updated.");
        return true;
      } catch (e) {
        if (token === sequence.current) {
          setError(
            e instanceof Error ? e.message : "Unable to open the library.",
          );
          if (!input) setView(undefined);
        }
        return false;
      } finally {
        if (token === sequence.current) setBusy(false);
      }
    },
    [accountId],
  );
  useEffect(() => {
    const refresh = () => void load();
    refresh();
    window.addEventListener("sat-library-changed", refresh);
    window.addEventListener("sat-courses-changed", refresh);
    return () => {
      sequence.current++;
      window.removeEventListener("sat-library-changed", refresh);
      window.removeEventListener("sat-courses-changed", refresh);
    };
  }, [load]);
  async function download(id: string) {
    const response = await fetch(api + "?download=" + encodeURIComponent(id), {
      cache: "no-store",
      headers: { "x-sat-request": "1", "x-sat-account": accountId },
    });
    if (!response.ok)
      throw Error("Download unavailable. Refresh to check access.");
    const link = document.createElement("a");
    link.download = "SAT-material.txt";
    link.href = URL.createObjectURL(await response.blob());
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }
  const matches = (r: { title: string; collection: string; by: string }) =>
    [r.title, r.collection, r.by]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  const records = view?.records.filter(matches) ?? [],
    reading = view?.reading.filter(matches) ?? [];
  const renewals =
    view?.records.filter(
      (r) =>
        r.status !== "retired" &&
        licenseState(r.license, Date.now()) !== "current",
    ) ?? [];
  return (
    <section
      className={"card " + styles.desk}
      aria-label="Resource library"
      lang="en"
    >
      <div className={styles.row}>
        <h3>
          {role === "admin"
            ? "Publication management"
            : role === "student"
              ? "Shared resources"
              : "Resource library"}
        </h3>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => void load()}
        >
          Refresh library
        </button>
      </div>
      <div role="status">{busy ? "Updating library…" : message}</div>
      {error && <p role="alert">{error}</p>}
      {view && (
        <fieldset disabled={busy}>
          {(role === "student" || role === "instructor") && (
            <Sharing role={role} view={view} save={load} />
          )}
          {role !== "student" && (
            <Submission view={view} role={role} save={load} />
          )}
          {role === "admin" && (
            <Publishing records={view.records} save={load} />
          )}
          {renewals.length > 0 && (
            <details className={styles.box}>
              <summary>
                Rights reminders · {renewals.length} expired or due within 30
                days
              </summary>
              <ul>
                {renewals.map((r) => (
                  <li key={r.id}>
                    {r.title} v{r.version} · {r.license.owner} ·{" "}
                    {r.license.expires} · {licenseState(r.license, Date.now())}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <label>
            Find by title, collection or author
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {records.length + reading.length === 0 && (
            <p>
              {query ? "No matching resources." : "No materials available yet."}
            </p>
          )}
          {records
            .slice()
            .reverse()
            .map((r) => (
              <Review key={r.id} item={r} role={role} view={view} save={load} />
            ))}
          {reading.map((r, i) => (
            <details key={r.id + i} className={styles.box}>
              <summary>
                {r.title} · v{r.version} · {r.location}
              </summary>
              <p>
                {r.collection} · {r.by} · {r.source}
              </p>
              <MaterialPreview item={r.material} />
              {"text" in r.material && (
                <button
                  className="btn"
                  onClick={() =>
                    void download(r.id).catch((e) => setError(e.message))
                  }
                >
                  Download material
                </button>
              )}
            </details>
          ))}
        </fieldset>
      )}
    </section>
  );
}
