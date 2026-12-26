"use client";
import { displayDate } from "@/lib/client/format";
import { useState } from "react";
import { useScopedResource } from "@/features/connections/useScopedResource";
import {
  clock,
  prompts,
  celebrations,
  prepTasks,
  weekdays,
  type BoardView,
} from "@/lib/domain/family-board";
import styles from "./FamilyBoard.module.css";

export function FamilyGuide() {
  return (
    <details className="card family-insight">
      <summary>Family SAT guide</summary>
      <h4>What is a module?</h4>
      <p>
        The digital SAT has two sections, Reading and Writing and Math. Each has
        two timed parts called modules. On the official SAT, performance in the
        first module affects the questions in the second.
      </p>
      <h4>How do scores work?</h4>
      <p>
        Each section contributes 200–800 points to a total of 400–1600. Only
        College Board issues official SAT scores. A practice percentage tells
        you how many questions were right, and a practice estimate can differ
        from an official score.
      </p>
      <h4>How can I help this week?</h4>
      <p>
        Ask which skill feels difficult. Agree on a quiet time for a short
        practice set. Let your learner explain a missed question and choose one
        thing to try next time.
      </p>
      <a href="/digital-sat">Explore the digital SAT</a>
    </details>
  );
}
type Props = {
  accountId: string;
  learner: string;
  guardian: string;
  revision: string;
  student?: boolean;
  recipient?: string;
};
function Hours({
  label,
  name,
  value,
}: {
  label: string;
  name: string;
  value: number;
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value}>
        {Array.from({ length: 24 }, (_, hour) => (
          <option key={hour} value={hour}>
            {String(hour).padStart(2, "0")}:00
          </option>
        ))}
      </select>
    </label>
  );
}
function Zone({ value, onChange }: { value?: string; onChange?: (value: string) => void }) {
  const zone = value ?? Intl.DateTimeFormat("en-US").resolvedOptions().timeZone;
  return (
    <label>
      Time zone
      <select name="zone" defaultValue={zone} onChange={e=>onChange?.(e.target.value)}>
        {[...new Set([zone, "UTC", ...Intl.supportedValuesOf("timeZone")])].map(
          (name) => (
            <option key={name}>{name}</option>
          ),
        )}
      </select>
    </label>
  );
}
export function FamilyBoard({
  accountId,
  learner,
  guardian,
  revision,
  student,
  recipient,
}: Props) {
  const [textOnly, setTextOnly] = useState(false);
  const [testZone, setTestZone] = useState<string>();
  const { value: result, error, update, busy } = useScopedResource<BoardView | {summary:string}>(
    accountId,
    "/api/family-board?" +
      new URLSearchParams({ learner, guardian, consent: revision }) + (textOnly ? "&summary=1" : ""),
  );
  const value = result && "revision" in result ? result : undefined;
  const zone = testZone ?? value?.exam?.zone ?? Intl.DateTimeFormat("en-US").resolvedOptions().timeZone;
  const today = clock(Date.now(),zone).day;
  const [notice, notify] = useState("");
  const [draft, choose] = useState<{
    action: "prompt" | "achievement";
    index: number;
    revision: string;
  }>();
  const preview = draft?.revision === value?.revision ? draft : undefined;
  const prefs = value?.prefs;
  async function save(input: object) {
    if (!value || busy) return;
    notify("");
    choose(undefined);
    if (await update({ ...input, revision: value.revision }))
      notify("Family updates saved.");
  }
  return (
    <details className={styles.board}>
      <summary>
        {student
          ? "Share with " + (recipient || "this guardian")
          : "Family updates and exam preparation"}
      </summary>
      {!student && (
        <button type="button" className="btn secondary small" disabled={busy}
          onClick={() => {notify("");setTextOnly(!textOnly)}}>
          {textOnly ? "Show all updates" : "Use text-only summary"}
        </button>
      )}
      {error ? (
        <p role="alert">
          {error}{" "}
          <button type="button" onClick={() => void update()}>
            Retry
          </button>
        </p>
      ) : result && "summary" in result ? (
        <p role="status">{result.summary || "No study details shared yet."}</p>
      ) : !value ? (
        <p role="status">Checking access…</p>
      ) : (
        <fieldset disabled={busy}>
          <legend>Shared updates</legend>
          {value.messages.map((message, i) => (
            <p key={i}>{message}</p>
          ))}
          {!value.messages.length && <p>No updates yet.</p>}
          {student && (
            <>
              {(["prompt", "achievement"] as const).map((action) => {
                const isPrompt = action === "prompt";
                if (
                  isPrompt
                    ? value.promptChosen
                    : !value.activity || value.celebrated
                )
                  return null;
                return (
                  <div key={action}>
                    <label>
                      {isPrompt
                        ? "Weekly conversation starter"
                        : "Celebrate an achievement"}
                      <select
                        value={preview?.action === action ? preview.index : ""}
                        onChange={(e) =>
                          choose(
                            e.target.value === ""
                              ? undefined
                              : {
                                  action,
                                  index: Number(e.target.value),
                                  revision: value.revision,
                                },
                          )
                        }
                      >
                        <option value="">Choose a message</option>
                        {(isPrompt ? prompts : celebrations).map((s, i) => (
                          <option key={i} value={i}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                    {isPrompt && (
                      <button
                        className="btn secondary"
                        type="button"
                        onClick={() => void save({ action, index: -1 })}
                      >
                        Skip this week
                      </button>
                    )}
                  </div>
                );
              })}
              {preview && (
                <div>
                  <p>
                    Only {recipient || "this guardian"} will see this message.
                  </p>
                  <blockquote>
                    {
                      (preview.action === "prompt" ? prompts : celebrations)[
                        preview.index
                      ]
                    }
                  </blockquote>
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => void save({ ...preview, confirm: true })}
                  >
                    Send to this guardian
                  </button>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => choose(undefined)}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </>
          )}
          {value.tasks && (
            <>
              <h4>Exam-day checklist</h4>
              <p>Changes are shared between this learner and guardian.</p>
              {prepTasks.map((task, index) => (
                <label key={index}>
                  <input
                    type="checkbox"
                    checked={!!value.tasks?.[index]}
                    onChange={(e) =>
                      void save({
                        action: "task",
                        index,
                        done: e.target.checked,
                      })
                    }
                  />
                  {task}
                </label>
              ))}
              {value.exam && (
                <p>
                  Scheduled SAT · {displayDate(value.exam.day)} ({value.exam.zone})
                </p>
              )}
              {student &&
                (value.dates?.length ? (
                  <form
                    key={JSON.stringify([value.exam?.id,value.reviews])}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = new FormData(e.currentTarget);
                      void save({
                        action: "exam",
                        day: data.get("day"),
                        review: value.reviews?.[String(data.get("day"))],
                        zone: data.get("zone"),
                        confirm: true,
                      });
                    }}
                  >
                    <Zone value={zone} onChange={setTestZone} />
                    <label>
                      Published SAT date
                      <select key={zone} name="day" required defaultValue="">
                        <option value="">Choose a date</option>
                        {value.dates.filter(d=>d>today).map((d) => (
                          <option key={d} value={d}>{displayDate(d)}</option>
                        ))}
                      </select>
                    </label>
                    {!value.dates.some(day=>day>today) && <p>No verified future dates are available in this time zone.</p>}
                    <p>
                      Use the test center’s time zone. Changing the exam clears
                      this checklist and cancels the previous reminder.
                    </p>
                    <button className="btn primary" disabled={!value.dates.some(day=>day>today)}>Confirm exam date</button>
                  </form>
                ) : (
                  <p>No verified future dates are available.</p>
                ))}
              {student && value.exam && (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => {
                    if (
                      window.confirm(
                        "Remove the exam date, clear the checklist and cancel its reminder?",
                      )
                    )
                      void save({ action: "exam", day: null });
                  }}
                >
                  Remove exam date
                </button>
              )}
            </>
          )}
          {prefs && (
            <form
              key={JSON.stringify([prefs, value.exam?.id])}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void save({
                  action: "preferences",
                  weekly: f.has("weekly"),
                  day: Number(f.get("day")),
                  hour: Number(f.get("hour")),
                  zone: f.get("zone"),
                  quietFrom: Number(f.get("quietFrom")),
                  quietTo: Number(f.get("quietTo")),
                  urgent: f.has("urgent"),
                  exam: f.get("exam"),
                });
              }}
            >
              <h4>In-app reminders for this child</h4>
              <p>
                Open Family Notifications to collect due updates. Quiet hours
                use your selected time zone. Matching start and end times turn quiet hours off. Exam reminders start at 9 a.m. in the test center’s time zone the day before the exam.
              </p>
              <label>
                <input
                  type="checkbox"
                  name="weekly"
                  defaultChecked={prefs.weekly}
                />
                Weekly summary
              </label>
              <label>
                Summary day
                <select name="day" defaultValue={prefs.day}>
                  {weekdays.map((day, i) => (
                    <option key={i} value={i}>
                      {day}
                    </option>
                  ))}
                </select>
              </label>
              <Hours label="Summary time" name="hour" value={prefs.hour} />
              <Zone value={prefs.zone} />
              <Hours
                label="Quiet hours start"
                name="quietFrom"
                value={prefs.quietFrom}
              />
              <Hours
                label="Quiet hours end"
                name="quietTo"
                value={prefs.quietTo}
              />
              {value.exam && value.exam.day > clock(Date.now(), value.exam.zone).day && (
                <label>
                  <input
                    type="checkbox"
                    name="exam"
                    value={value.exam.id}
                    defaultChecked={prefs.exam === value.exam.id}
                  />
                  Remind me the day before this exam
                </label>
              )}
              <label>
                <input
                  type="checkbox"
                  name="urgent"
                  defaultChecked={prefs.urgent}
                />
                Allow urgent exam reminders during quiet hours
              </label>
              <button className="btn primary">Save reminder preferences</button>
            </form>
          )}
          {notice && <p role="status">{notice}</p>}
        </fieldset>
      )}
    </details>
  );
}
