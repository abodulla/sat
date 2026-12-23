"use client";
import { DateInput } from "@/components/molecules/DateInput";
import { useState } from "react";
import type { RoomDetail, PublicQuestion } from "./types";
export type Preview = {
  confirmation: string;
  load: number;
  forms: PublicQuestion[][];
};
export function DeliveryFields({
  room,
  preview,
  duration,
  reset,
  onToggle,
}: {
  onToggle: (v: boolean) => void;
  room: RoomDetail;
  preview?: Preview;
  duration: number;
  reset: () => void;
}) {
  const [enabled, toggle] = useState(false),
    [whole, all] = useState(true),
    [groups, pick] = useState<string[]>([]),
    [individuals, choose] = useState<string[]>([]),
    [accommodations, adapt] = useState<string[]>([]),
    [minutes, extra] = useState(0),
    [attempts, limit] = useState(1),
    [starts, open] = useState(""),
    [parallel, pair] = useState(false),
    [ticket, exit] = useState(false);
  const roster = room.members
    .filter(
      (m) =>
        whole ||
        individuals.includes(m.id) ||
        room.groups?.some(
          (g) => groups.includes(g.id) && g.members.includes(m.id),
        ),
    )
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const choices = (
    items: { id: string; name: string }[],
    ids: string[],
    set: (v: string[]) => void,
  ) =>
    items.map((m) => (
      <label key={m.id} style={{ display: "block" }}>
        <input
          type="checkbox"
          style={{ width: "auto" }}
          checked={ids.includes(m.id)}
          onChange={(e) =>
            set(
              e.target.checked ? [...ids, m.id] : ids.filter((x) => x !== m.id),
            )
          }
        />{" "}
        {m.name}
      </label>
    ));
  return (
    <fieldset
      className="lesson-options"
      onChange={(e) => {
        if (e.target.name !== "confirmation") reset();
      }}
    >
      <legend>Delivery and learner preview</legend>
      <label>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => {
            toggle(e.target.checked);
            onToggle(e.target.checked);
          }}
        />{" "}
        Choose recipients, forms, accommodations or an exit ticket
      </label>
      {enabled && (
        <>
          <input
            type="hidden"
            name="delivery"
            value={JSON.stringify({
              whole,
              groups,
              individuals,
              preview: roster.map((m) => m.id),
              accommodations: accommodations.filter((id) =>
                roster.some((m) => m.id === id),
              ),
              minutes,
              attempts: ticket ? 1 : attempts,
              starts: starts ? new Date(starts).toISOString() : "",
              parallel,
              ticket,
            })}
          />
          <label>
            <input
              type="checkbox"
              checked={whole}
              onChange={(e) => all(e.target.checked)}
            />{" "}
            Entire current class
          </label>
          <details>
            <summary>Groups and individuals</summary>
            {choices(room.groups ?? [], groups, pick)}
            {choices(room.members, individuals, choose)}
          </details>
          <details>
            <summary>Extra time</summary>
            <label>
              Additional minutes
              <input
                type="number"
                min="0"
                max="120"
                value={minutes}
                onChange={(e) => extra(+e.target.value)}
              />
            </label>
            {choices(roster, accommodations, adapt)}
          </details>
          <label>
            Opens at (local time)
            <DateInput
              withTime
              value={starts}
              onChange={(v) => {
                open(v);
                reset();
              }}
            />
          </label>
          <label>
            Attempts
            <input
              required
              type="number"
              min="1"
              max="5"
              disabled={ticket}
              value={ticket ? 1 : attempts}
              onChange={(e) => limit(+e.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={parallel}
              onChange={(e) => pair(e.target.checked)}
            />{" "}
            Two reviewed forms with matched skills and difficulty
          </label>
          <label>
            <input
              type="checkbox"
              checked={ticket}
              onChange={(e) => exit(e.target.checked)}
            />{" "}
            Exit ticket · one response, up to five quiz questions
          </label>
          <p>
            {roster.length} unique recipients · {ticket ? 1 : attempts}{" "}
            attempt(s) ·{" "}
            {starts
              ? "Opens " + new Date(starts).toLocaleString("en-US")
              : "Opens immediately"}
          </p>
          <ul>
            {roster.map((m, i) => (
              <li key={m.id}>
                {m.name} ·{" "}
                {duration + (accommodations.includes(m.id) ? minutes : 0)} min ·
                Form {parallel && i % 2 ? "B" : "A"}
              </li>
            ))}
          </ul>
          {preview && (
            <div role="region" aria-label="Learner preview">
              <p role="status">
                {preview.load
                  ? "Workload warning · " +
                    preview.load +
                    " recipients have other work due within 24 hours. Consider a different deadline."
                  : "No overlapping deadlines found."}
              </p>
              {preview.forms.map((form, i) => (
                <details key={i} open>
                  <summary>Form {i ? "B" : "A"}</summary>
                  {form.map((q) => (
                    <article key={q.id}>
                      <p>{q.passage}</p>
                      <b>{q.prompt}</b>
                      <ol type="A">
                        {q.options.map((v, j) => (
                          <li key={j}>{v}</li>
                        ))}
                      </ol>
                    </article>
                  ))}
                </details>
              ))}
              <label>
                <input
                  type="checkbox"
                  required
                  name="confirmation"
                  value={preview.confirmation}
                />{" "}
                I reviewed the forms, timing, recipients and release settings
              </label>
            </div>
          )}
        </>
      )}
    </fieldset>
  );
}
