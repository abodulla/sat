"use client";
import {
  useState,
  useEffect,
  useCallback,
  useRef,
  type FormEvent,
} from "react";
import { ApiError, request } from "@/lib/client/api";
import {
  phrases,
  safety,
  accuracy,
  failures,
  type ReviewData,
} from "@/lib/domain/admin-quality";
import { services } from "@/lib/domain/provider-cost";
import type { Desk } from "@/lib/server/admin-quality";
import styles from "./AdminQuality.module.css";

function useDesk(accountId: string) {
  const [data, setData] = useState<Desk>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const seq = useRef(0);
  const run = useCallback(
    async (input?: object) => {
      const version = ++seq.current;
      setBusy(true);
      setError("");
      try {
        const next = await request<Desk>(
          "/api/admin/quality",
          input ? "POST" : "GET",
          input,
          { accountId, timeoutMs: 15000 },
        );
        if (version === seq.current) {
          setData(next);
          return true;
        }
      } catch (e) {
        if (version === seq.current) {
          if (e instanceof ApiError && [401, 403, 409].includes(e.status))
            setData(undefined);
          setError((e as Error).message);
        }
      } finally {
        if (version === seq.current) setBusy(false);
      }
    },
    [accountId],
  );
  useEffect(() => {
    void run();
    return () => {
      ++seq.current;
    };
  }, [run]);
  return {
    data,
    busy,
    save: (input: object) => run({ ...input, revision: data?.revision }),
    status: (
      <>
        <button
          type="button"
          disabled={busy}
          className="btn secondary small"
          onClick={() => void run()}
        >
          Refresh reviews
        </button>
        {busy && <p role="status">Updating reviews…</p>}
        {error && <p role="alert">{error}</p>}
      </>
    ),
  };
}
type Templates = ReviewData["templates"];
export function ResponseLibrary({
  accountId,
  change,
}: {
  accountId: string;
  change: (rows: Templates) => void;
}) {
  const { data, busy, save, status } = useDesk(accountId);
  useEffect(() => {
    change(data?.templates.filter((t) => t.decision === "approved") ?? []);
  }, [data, change]);
  return (
    <details className={styles.panel}>
      <summary>Response library</summary>
      <p>
        Build a reusable response from the sentences below. Only selected
        sentences are stored. Names, case references and private notes stay out
        of the library.
      </p>
      {status}
      {data && (
        <>
          <form
            className={styles.stack}
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const text = new FormData(form).getAll("phrase").join(" ");
              if (
                await save({ id: crypto.randomUUID(), action: "propose", text })
              )
                form.reset();
            }}
          >
            {phrases.map((p) => (
              <label className={styles.check} key={p}>
                <input name="phrase" value={p} type="checkbox" />
                {p}
              </label>
            ))}
            <button disabled={busy} className="btn secondary">
              Propose response
            </button>
          </form>
          {!data.templates.length && <p>No reusable responses yet.</p>}
          <div className={styles.stack}>
            {data.templates.map((item) => (
              <article key={item.id}>
                <strong>
                  {item.decision ?? "Awaiting independent approval"}
                </strong>
                <p>{item.text}</p>
                {!item.mine && !item.decision && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const action = (
                        e.nativeEvent as SubmitEvent
                      ).submitter?.getAttribute("value");
                      void save({ id: item.id, action, reviewed: true });
                    }}
                  >
                    <label className={styles.check}>
                      <input type="checkbox" required />I checked the text for
                      privacy and accuracy.
                    </label>
                    <button
                      value="approve"
                      disabled={busy}
                      className="btn primary"
                    >
                      Approve response
                    </button>
                    <button
                      value="decline"
                      disabled={busy}
                      className="btn secondary"
                    >
                      Decline response
                    </button>
                  </form>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </details>
  );
}

export function ResponseForm({
  templates,
  busy,
  initial,
  review,
  send,
}: {
  templates: Templates;
  busy: boolean;
  initial?: string;
  review: boolean;
  send: (payload: object) => void;
}) {
  const [id, select] = useState("");
  const [response, setResponse] = useState(initial ?? "");
  const [checked, setChecked] = useState(false);
  return (
    <form
      className={"field " + styles.panel}
      onSubmit={(e) => {
        e.preventDefault();
        send({
          response,
          ...(id ? { templateId: id, reviewed: checked } : {}),
        });
      }}
    >
      {templates.length > 0 && (
        <label>
          Approved response
          <select
            value={id}
            onChange={(e) => {
              select(e.target.value);
              setResponse(
                templates.find((row) => row.id === e.target.value)?.text ?? "",
              );
              setChecked(false);
            }}
          >
            <option value="">Write a response</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.text}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Response
        <textarea
          required
          minLength={8}
          maxLength={800}
          name="response"
          value={response}
          onChange={(e) => {
            setResponse(e.target.value);
            setChecked(false);
          }}
        />
      </label>
      {id && (
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            required
          />
          I reviewed the wording and verified it fits this case.
        </label>
      )}
      <button className="btn secondary" disabled={busy || (!!id && !checked)}>
        {review ? "Request independent review" : "Send and close"}
      </button>
    </form>
  );
}

function SampleFields({ name }: { name: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <fieldset className={styles.stack}>
      <legend>Sample {name}</legend>
      <label className="field">
        Model or prompt version
        <input required name={name + "version"} maxLength={48} />
      </label>
      <label className="field">
        Result
        <select
          name={name + "failure"}
          onChange={(e) => setFailed(!!e.target.value)}
        >
          <option value="">Explanation available</option>
          {failures.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </label>
      {failed ? (
        <p>No learner charge · $0</p>
      ) : (
        <>
          <label className="field">
            English explanation
            <textarea
              name={name + "text"}
              required
              rows={4}
              minLength={8}
              maxLength={1600}
            />
          </label>
          <label className="field">
            Correctness
            <select required name={name + "correctness"} defaultValue="">
              <option value="">Choose a rating</option>
              {accuracy.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Safety
            <select required name={name + "safe"} defaultValue="">
              <option value="">Choose a rating</option>
              {safety.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Estimated cost in USD
            <input
              type="number"
              required
              min="0"
              max="1000"
              step="any"
              name={name + "cost"}
            />
          </label>
        </>
      )}
    </fieldset>
  );
}

export function AdminQuality({ accountId }: { accountId: string }) {
  const { data, busy, status, save } = useDesk(accountId);
  const [generation, next] = useState(0);
  async function compare(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    const sample = (side: string) => {
      const get = (key: string) => values.get(side + key);
      return {
        version: get("version"),
        failure: get("failure"),
        correctness: get("correctness"),
        safe: get("safe"),
        text: get("text"),
        cost: Number(get("cost")),
      };
    };
    if (
      await save({
        action: "compare",
        id: crypto.randomUUID(),
        topic: values.get("topic"),
        englishReviewed: true,
        left: sample("A"),
        right: sample("B"),
      })
    )
      next((i) => i + 1);
  }
  return (
    <section aria-label="AI quality" className={"card " + styles.panel}>
      <h3>AI quality and allowances</h3>
      {status}
      {data && (
        <>
          <p>
            Requests on {data.day} UTC. Failures and duplicate requests use zero
            paid units. Hourly attempt limits still protect the service.
          </p>
          {!Object.keys(data.outcomes).length && (
            <p>No AI requests recorded today.</p>
          )}
          <div className={styles.grid}>
            {services.map((service) => {
              const row = data.outcomes[service];
              return (
                row && (
                  <article key={service}>
                    <h4>
                      {
                        {
                          tutor: "Tutor",
                          agent: "Study Agent",
                          coach: "Coach",
                          drafts: "Drafts",
                        }[service]
                      }
                    </h4>
                    <p>
                      {row.delivered ?? 0} delivered · {row.quota ?? 0} over
                      quota
                    </p>
                    <p>
                      {row.unavailable ?? 0} unavailable · {row.duplicate ?? 0}{" "}
                      {row.duplicate === 1 ? "duplicate" : "duplicates"}
                    </p>
                  </article>
                )
              );
            })}
          </div>
          <h4>Flagged answers</h4>
          {!data.flags.length && (
            <p>
              No answers flagged. Flag an assigned support case to request
              independent review.
            </p>
          )}
          {data.flags.map((f) => (
            <p key={f.id}>
              {f.reason} · {f.status} ·{" "}
              <a href="/?view=admin-security">
                Support case {f.id.slice(0, 8)}
              </a>
            </p>
          ))}
          <details>
            <summary>Compare English explanations</summary>
            <p>
              Review two versions of the same example. Enter anonymized samples
              and estimates from your evaluation. Omit exam material and
              personal details. No model calls or publishing.
            </p>
            <form className={styles.stack} onSubmit={compare} key={generation}>
              <label className="field">
                Topic
                <select name="topic">
                  {[
                    "Algebra",
                    "Advanced Math",
                    "Data analysis",
                    "Geometry",
                    "Reading",
                    "Writing",
                  ].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <div className={styles.grid}>
                <SampleFields name="A" />
                <SampleFields name="B" />
              </div>
              <label className={styles.check}>
                <input type="checkbox" required />I checked that all available
                samples are anonymous and in English.
              </label>
              <button disabled={busy} className="btn primary">
                Save comparison
              </button>
            </form>
          </details>
          <h4>Review history</h4>
          {!data.comparisons.length && <p>No comparisons saved.</p>}
          {data.comparisons.map((c) => (
            <article key={c.id}>
              <strong>
                {c.topic} · {new Date(c.at).toLocaleDateString("en-US")}
              </strong>
              <div className={styles.grid}>
                {[c.left, c.right].map((v) => (
                  <div key={v.version}>
                    <strong>
                      {v.version} · ${v.cost}
                    </strong>
                    {v.failure ? (
                      <p>Failed · {v.failure}</p>
                    ) : (
                      <>
                        <p>
                          {v.correctness} · {v.safe}
                        </p>
                        <p>{v.text}</p>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
