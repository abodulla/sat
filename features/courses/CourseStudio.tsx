"use client";

import { useState } from "react";
import { DateInput } from "@/components/molecules/DateInput";
import { useScopedResource } from "@/features/connections/useScopedResource";
import { displayDate } from "@/lib/client/format";
import {
  activityLabel,
  activityLabels,
  type CourseActivity,
  type CourseTemplate,
  type CourseView,
  type LearnerActivity,
  type PortfolioItem,
} from "@/lib/domain/courses";
import { SAT_SKILLS, type SatSkill } from "@/lib/domain/sat-skills";
import { CoursePreview } from "./CoursePreview";
import s from "./CourseStudio.module.css";

type Save = (input: object, message: string) => Promise<boolean>;
type Draft = CourseTemplate & {
  id?: string;
  source?: PortfolioItem["source"];
  version?: number;
  collection: string;
};
const secondary = "btn secondary small";
const activity = (
  id: string,
  kind: CourseActivity["kind"],
  skill: SatSkill,
  after?: string,
): CourseActivity => ({
  id,
  kind,
  skill,
  count: kind === "lesson" ? 0 : 2,
  prerequisites: after ? [after] : [],
});

function Editor({
  draft,
  set,
  busy,
  save,
  close,
}: {
  draft: Draft;
  set: (value: Draft) => void;
  busy: boolean;
  save: Save;
  close: () => void;
}) {
  const institutional = !!draft.source;
  const [preview, show] = useState(false);
  const steps = draft.activities;
  const replace = (activities: CourseActivity[]) =>
    set({ ...draft, activities });
  const change = (id: string, patch: Partial<CourseActivity>) =>
    replace(steps.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  const move = (index: number, to: number) => {
    const rows = steps.slice();
    [rows[index], rows[to]] = [rows[to], rows[index]];
    replace(rows);
  };
  const remove = (id: string) =>
    replace(
      steps
        .filter((a) => a.id !== id)
        .map((a) => ({
          ...a,
          prerequisites: a.prerequisites.filter((p) => p !== id),
        })),
    );
  function add(kind: CourseActivity["kind"]) {
    const last = steps.at(-1)!;
    replace([
      ...steps,
      activity(crypto.randomUUID(), kind, last.skill, last.id),
    ]);
  }
  return (
    <form
      className={s.block}
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          await save(
            {
              action: "save",
              id: draft.id,
              version: draft.version,
              collection: draft.collection,
              template: {
                title: draft.title,
                description: draft.description,
                activities: steps,
              },
            },
            "Sequence saved.",
          )
        )
          close();
      }}
    >
      <h4>{draft.id ? "Edit sequence" : "New sequence"}</h4>
      <p>
        {institutional
          ? "Your center approved these activities. Choose prerequisites and set new dates when assigning."
          : "Keep learner names, grades and dates out of templates."}
      </p>
      <div className={s.grid}>
        <label>
          Sequence title
          <input
            required
            minLength={3}
            maxLength={100}
            disabled={institutional}
            value={draft.title}
            onChange={(e) => set({ ...draft, title: e.target.value })}
          />
        </label>
        <label>
          Portfolio collection
          <input
            required
            maxLength={60}
            value={draft.collection}
            onChange={(e) => set({ ...draft, collection: e.target.value })}
          />
        </label>
      </div>
      <label>
        Course description
        <textarea
          rows={2}
          maxLength={480}
          disabled={institutional}
          value={draft.description}
          onChange={(e) => set({ ...draft, description: e.target.value })}
        />
      </label>
      {steps.map((a, i) => (
        <fieldset key={a.id}>
          <legend>Step {i + 1}</legend>
          <div className={s.grid}>
            <label>
              Activity type
              <select
                disabled={institutional}
                value={a.kind}
                onChange={(e) => {
                  const kind = e.target.value as CourseActivity["kind"];
                  change(a.id, {
                    kind,
                    count: kind === "lesson" ? 0 : a.count || 2,
                  });
                }}
              >
                {Object.entries(activityLabels).map(([kind, label]) => (
                  <option key={kind} value={kind}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              SAT skill
              <select
                disabled={institutional}
                value={a.skill}
                onChange={(e) =>
                  change(a.id, { skill: e.target.value as SatSkill })
                }
              >
                {SAT_SKILLS.map((skill) => (
                  <option value={skill.id} key={skill.id}>
                    {skill.section === "math" ? "Math" : "Reading & Writing"} ·{" "}
                    {skill.label}
                  </option>
                ))}
              </select>
            </label>
            {a.kind !== "lesson" && (
              <label>
                Questions
                <select
                  disabled={institutional}
                  value={a.count}
                  onChange={(e) =>
                    change(a.id, { count: Number(e.target.value) })
                  }
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {i > 0 && (
            <div>
              <strong>Prerequisites</strong>
              {steps.slice(0, i).map((earlier, index) => (
                <label key={earlier.id} className={s.check}>
                  <input
                    type="checkbox"
                    checked={a.prerequisites.includes(earlier.id)}
                    onChange={(e) =>
                      change(a.id, {
                        prerequisites: e.target.checked
                          ? [...a.prerequisites, earlier.id]
                          : a.prerequisites.filter((p) => p !== earlier.id),
                      })
                    }
                  />
                  Step {index + 1} · {activityLabel(earlier)}
                </label>
              ))}
            </div>
          )}
          {!institutional && (
            <div className={s.row}>
              <button
                type="button"
                className={secondary}
                disabled={i === 0 || a.prerequisites.includes(steps[i - 1].id)}
                onClick={() => move(i, i - 1)}
              >
                Move up
              </button>
              <button
                type="button"
                className={secondary}
                disabled={
                  i === steps.length - 1 ||
                  steps[i + 1].prerequisites.includes(a.id)
                }
                onClick={() => move(i, i + 1)}
              >
                Move down
              </button>
              <button
                type="button"
                className={secondary}
                disabled={steps.length === 1}
                onClick={() => remove(a.id)}
              >
                Remove step
              </button>
            </div>
          )}
        </fieldset>
      ))}
      {!institutional && (
        <>
          <small>
            Uncheck a prerequisite to move past it. Removing a step also removes
            it from later requirements.
          </small>
          <div className={s.row}>
            {(["lesson", "practice", "quiz"] as const).map((k) => (
              <button
                type="button"
                className={secondary}
                key={k}
                onClick={() => add(k)}
                disabled={steps.length >= 16}
              >
                Add {activityLabels[k].toLowerCase()}
              </button>
            ))}
          </div>
        </>
      )}
      {preview && <CoursePreview template={draft} />}
      <div className={s.row}>
        <button
          type="button"
          className={secondary}
          onClick={() => show(!preview)}
          aria-expanded={preview}
        >
          {preview ? "Hide preview" : "Preview sequence"}
        </button>
        <button className="btn" disabled={busy}>
          Save sequence
        </button>
        <button
          type="button"
          className={secondary}
          disabled={busy}
          onClick={close}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function Assign({
  item,
  rooms,
  busy,
  save,
  close,
}: {
  item: PortfolioItem;
  rooms: CourseView["rooms"];
  busy: boolean;
  save: Save;
  close: () => void;
}) {
  const eligible = rooms.filter(
    (r) => !item.source || r.id === item.source.roomId,
  );
  const [reset, clear] = useState(0);
  return (
    <form
      className={s.stack}
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        if (
          await save(
            {
              action: "assign",
              id: item.id,
              version: item.version,
              roomId: f.get("room"),
              opens: f.getAll("opens"),
            },
            "Sequence assigned.",
          )
        )
          close();
      }}
    >
      <label>
        Assign to classroom
        <select name="room" required>
          {eligible.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <p>
        Leave dates blank to open now. Future dates start at midnight UTC.
        Prerequisites still apply.
      </p>
      <div className={s.grid} key={reset}>
        {item.activities.map((a, i) => (
          <div key={a.id}>
            <small>
              Step {i + 1} · {activityLabels[a.kind]}
            </small>
            <DateInput
              aria-label={"Open step " + (i + 1)}
              name="opens"
              min={new Date().toISOString().slice(0, 10)}
            />
          </div>
        ))}
      </div>
      <div className={s.row}>
        <button
          type="button"
          className={secondary}
          onClick={() => clear(reset + 1)}
        >
          Reset dates
        </button>
        <button className="btn" disabled={busy}>
          Confirm assignment
        </button>
        <button className={secondary} type="button" onClick={close}>
          Cancel assignment
        </button>
      </div>
    </form>
  );
}

function Portfolio({
  view,
  busy,
  save,
  editing,
  edit,
}: {
  view: CourseView;
  busy: boolean;
  save: Save;
  editing?: Draft;
  edit: (draft?: Draft) => void;
}) {
  const [assigning, assign] = useState("");
  const [collection, filter] = useState("");
  const [query, search] = useState("");
  const options = Array.from(new Set(view.portfolio.map((p) => p.collection)));
  const items = view.portfolio.filter(
    (p) =>
      (!options.includes(collection) || p.collection === collection) &&
      [p.title, p.description, p.collection, ...p.activities.map(activityLabel)]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      {editing ? (
        <Editor
          draft={editing}
          set={edit}
          save={save}
          busy={busy}
          close={() => edit(undefined)}
        />
      ) : (
        <div className={s.row}>
          <button
            className="btn"
            disabled={busy}
            type="button"
            onClick={() =>
              edit({
                title: "",
                collection: "My courses",
                description: "",
                activities: [activity("a1", "lesson", "linear-one")],
              })
            }
          >
            New sequence
          </button>
        </div>
      )}
      {view.rooms.map(
        (room) =>
          room.templates.length > 0 && (
            <div key={room.id} className={s.block}>
              <strong>Approved templates · {room.name}</strong>
              {room.templates.map((t) => (
                <div className={s.row} key={t.id}>
                  <span>{t.title}</span>
                  <button
                    type="button"
                    className={secondary}
                    disabled={busy}
                    onClick={() =>
                      save(
                        { action: "import", roomId: room.id, templateId: t.id },
                        "Template copied. Set new dates when you assign it.",
                      )
                    }
                  >
                    Copy to portfolio
                  </button>
                </div>
              ))}
            </div>
          ),
      )}
      {view.portfolio.length > 0 ? (
        <>
          <div className={s.grid}>
            <label>
              Find sequences
              <input
                type="search"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <label>
              Collection
              <select
                value={options.includes(collection) ? collection : ""}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">All collections</option>
                {options.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          {!items.length && (
            <p>No matching sequences. Try a different skill or collection.</p>
          )}
          {items.map((item) => {
            const ref = { id: item.id, version: item.version };
            return (
              <article
                className={s.block}
                key={item.id}
                aria-label={item.title}
              >
                <h4>{item.title}</h4>
                <small>
                  {item.collection} · Version {item.version} ·{" "}
                  {item.activities.length}{" "}
                  {item.activities.length === 1 ? "step" : "steps"}
                  {item.source &&
                    " · Only for " +
                      view.rooms.find((r) => r.id === item.source?.roomId)
                        ?.name}
                </small>
                <details>
                  <summary>Preview sequence</summary>
                  <CoursePreview template={item} />
                </details>
                <div className={s.row}>
                  <button
                    className={secondary}
                    type="button"
                    disabled={busy || !!editing}
                    onClick={() => {
                      edit(item);
                      assign("");
                    }}
                  >
                    Edit sequence
                  </button>
                  <button
                    className={secondary}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      save(
                        { action: "duplicate", ...ref },
                        "Sequence copied without dates or learner records.",
                      )
                    }
                  >
                    Duplicate
                  </button>
                  <button
                    className="btn"
                    type="button"
                    disabled={busy || !view.rooms.length}
                    onClick={() => assign(item.id)}
                  >
                    Assign sequence
                  </button>
                  <button
                    type="button"
                    className={secondary}
                    disabled={busy || editing?.id === item.id}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Remove this template from your portfolio? Existing assignments will stay available.",
                        )
                      )
                        void save(
                          { action: "remove", ...ref },
                          "Template removed.",
                        );
                    }}
                  >
                    Remove template
                  </button>
                </div>
                {assigning === item.id && (
                  <Assign
                    key={item.version}
                    item={item}
                    rooms={view.rooms}
                    save={save}
                    close={() => assign("")}
                    busy={busy}
                  />
                )}
              </article>
            );
          })}
          {!view.rooms.length && (
            <p>Create a classroom to assign a sequence.</p>
          )}
        </>
      ) : (
        <p>
          Save your first sequence to reuse it across classrooms. Assignments
          keep their original version.
        </p>
      )}
    </>
  );
}

type Run = CourseView["assigned"][number];
function LearnerStep({
  step: a,
  index,
  run,
  busy,
  save,
}: {
  step: LearnerActivity;
  index: number;
  run: Run;
  busy: boolean;
  save: Save;
}) {
  return (
    <div className={s.block}>
      <strong>
        Step {index + 1} · {activityLabel(a)}
      </strong>
      {a.result ? (
        <>
          <small>
            Completed {displayDate(a.result.completedAt)}
            {a.result.review &&
              " · " + a.result.correct + " of " + a.count + " correct"}
          </small>
          {a.result.review && (
            <details>
              <summary>Review answers</summary>
              {a.result.review.map((q) => (
                <div className={s.block} key={q.id}>
                  {q.passage && <p>{q.passage}</p>}
                  <strong>{q.prompt}</strong>
                  <p>Your answer · {q.options[q.selected]}</p>
                  <p>Correct answer · {q.options[q.correct]}</p>
                  <p>{q.explanation}</p>
                </div>
              ))}
            </details>
          )}
        </>
      ) : a.locked ? (
        <p>
          {a.locked === "Scheduled"
            ? "Opens " + displayDate(a.opens) + " UTC"
            : a.locked}
        </p>
      ) : (
        <form
          className={s.stack}
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            void save(
              {
                action: "complete",
                roomId: run.roomId,
                id: run.id,
                activityId: a.id,
                answers: a.questions?.map((q) => Number(data.get(q.id))) ?? [],
              },
              "Activity completed.",
            );
          }}
        >
          {a.lesson && (
            <>
              <h4>{a.lesson.title}</h4>
              <p>{a.lesson.summary}</p>
              <p>{a.lesson.rule}</p>
              <p className={s.preview}>{a.lesson.example}</p>
            </>
          )}
          {a.questions?.map((q, i) => (
            <fieldset key={q.id}>
              <legend>Question {i + 1}</legend>
              {q.passage && <p>{q.passage}</p>}
              <strong>{q.prompt}</strong>
              {q.options.map((label, j) => (
                <label key={j} className={s.check}>
                  <input type="radio" required name={q.id} value={j} />
                  {label}
                </label>
              ))}
            </fieldset>
          ))}
          <button className="btn" disabled={busy}>
            {a.lesson
              ? "Complete lesson"
              : "Submit " + activityLabels[a.kind].toLowerCase()}
          </button>
        </form>
      )}
    </div>
  );
}

function Desk({
  accountId,
  role,
}: {
  accountId: string;
  role: "instructor" | "student";
}) {
  const { value, error, busy, update } = useScopedResource<CourseView>(
    accountId,
    "/api/courses",
  );
  const [message, announce] = useState("");
  const [draft, edit] = useState<Draft>();
  const instructor = role === "instructor";
  const save: Save = async (input, note) => {
    announce("");
    const ok = await update({ revision: value?.revision, ...input });
    if (ok) {
      announce(note);
      window.dispatchEvent(new Event("sat-courses-changed"));
    }
    return ok;
  };
  return (
    <section className={"card " + s.panel} aria-label="Course sequences">
      <div className={s.row}>
        <strong>
          {instructor ? "Teaching portfolio" : "Classroom courses"}
        </strong>
        <button
          className={secondary}
          type="button"
          disabled={busy}
          onClick={() => {
            announce("");
            void update();
          }}
        >
          Reload courses
        </button>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <p role="status">
          {!value ? "Loading courses…" : busy ? "Saving…" : message}
        </p>
      )}
      {value && (
        <>
          {instructor && (
            <Portfolio
              view={value}
              busy={busy}
              save={save}
              edit={edit}
              editing={
                draft?.source && !value.portfolio.some((p) => p.id === draft.id)
                  ? undefined
                  : draft
              }
            />
          )}
          {instructor && value.assigned.length > 0 && (
            <h4>Assigned sequences</h4>
          )}
          {!instructor && !value.assigned.length && (
            <p>
              Your instructors’ course sequences will appear here once assigned.
            </p>
          )}
          {value.assigned.map((run) => (
            <article
              key={run.id}
              className={s.block}
              aria-label={"Assigned " + run.title}
            >
              <h4>{run.title}</h4>
              <small>
                {value.rooms.find((r) => r.id === run.roomId)?.name} · Version{" "}
                {run.version}
                {!instructor &&
                  " · " +
                    run.activities.filter((a) => a.result).length +
                    " of " +
                    run.activities.length +
                    " completed"}
              </small>
              {run.description && <p>{run.description}</p>}
              {instructor ? (
                <>
                  <details>
                    <summary>Opening dates</summary>
                    {run.activities.map((a, i) => (
                      <p key={a.id}>
                        {i + 1}. {activityLabel(a)} · {displayDate(a.opens)} UTC
                      </p>
                    ))}
                  </details>
                  <div>
                    <button
                      type="button"
                      className={secondary}
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            "End classroom access to this sequence? Saved progress will be retained.",
                          )
                        )
                          void save(
                            { action: "withdraw", id: run.id },
                            "Assignment withdrawn.",
                          );
                      }}
                    >
                      Withdraw assignment
                    </button>
                  </div>
                </>
              ) : (
                run.activities.map((a, i) => (
                  <LearnerStep
                    step={a}
                    key={a.id}
                    index={i}
                    run={run}
                    busy={busy}
                    save={save}
                  />
                ))
              )}
            </article>
          ))}
        </>
      )}
    </section>
  );
}

export function CourseStudio(props: {
  accountId: string;
  role: "instructor" | "student";
}) {
  return <Desk {...props} key={props.accountId + props.role} />;
}
