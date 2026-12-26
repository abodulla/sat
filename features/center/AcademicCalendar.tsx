"use client";
import {ReviewCalendar} from "./ReviewMeetings";
import { useState, useEffect, useRef } from "react";
import { Form, Pick, Text, when } from "../classrooms/LessonDesk";
import type { ProgramView } from "@/lib/server/program";
import { request } from "@/lib/client/api";
type Model = {
  centers: { id: string; name: string }[];
  center?: string;
  view?: ProgramView;
};
type Run = (input: Record<string, unknown>) => void;
const instant = (n: number) => when(new Date(n).toISOString());
export function AcademicCalendar({
  account,
  admin,
}: {
  account: string;
  admin: boolean;
}) {
  const [shown, toggle] = useState(false),
    [model, set] = useState<Model>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [notice, tell] = useState("");
  const seq = useRef(0);
  async function load(center?: string, c?: Record<string, unknown>) {
    const n = ++seq.current;
    wait(true);
    fail("");
    tell("");
    try {
      const result = await request<Model>(
        "/api/academic-calendar" +
          (center ? "?center=" + encodeURIComponent(center) : ""),
        c ? "POST" : "GET",
        c ? { ...c, revision: model?.view?.revision } : undefined,
        { accountId: account, timeoutMs: 20000 },
      );
      if (n === seq.current) {
        set(result);
        if (c) tell("Updated the academic calendar.");
      }
    } catch (e) {
      if (n === seq.current) {
        set(undefined);
        fail((e as Error).message);
      }
    } finally {
      if (n === seq.current) wait(false);
    }
  }
  useEffect(() => {
    if (shown) void load();
    return () => {
      seq.current++;
    };
  }, [shown, account]);
  useEffect(() => {
    if (!shown || busy || !model?.view) return;
    const now = Date.now(),
      times = model.view.cover
        .flatMap((c) => [c.from, c.until])
        .filter((t) => t > now);
    const timer = setTimeout(
      () => {
        if (times.some((t) => t <= Date.now())) set(undefined);
        void load(model.center);
      },
      Math.min(30000, ...times.map((t) => t - now + 5)),
    );
    return () => clearTimeout(timer);
  }, [model, shown, busy]);
  return (
    <>
    <ReviewCalendar account={account} admin={admin}/>
    <details
      className="card lesson-desk"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary>Substitute teaching and common exams</summary>
      {shown && (
        <>
          <button
            type="button"
            className="btn ghost"
            disabled={busy}
            onClick={() => load(model?.center)}
          >
            Refresh availability
          </button>
          {error && <p role="alert">{error}</p>}
          {notice && <p role="status">{notice}</p>}
          {busy && <p role="status">Checking access…</p>}
          {model && !model.centers.length && (
            <p>Connect to a learning center to share your availability.</p>
          )}
          {model?.view && model.center && (
            <fieldset disabled={busy}>
              <Pick
                name="center"
                label="Learning center"
                items={model.centers}
                value={model.center}
                change={(c) => {
                  if (c) {
                    set(undefined);
                    void load(c);
                  }
                }}
              />
              <Tools
                key={model.center + model.view.revision}
                v={model.view}
                center={model.center}
                admin={admin}
                run={(c) => load(model.center, c)}
              />
            </fieldset>
          )}
        </>
      )}
    </details>
    </>
  );
}
function Tools({
  v,
  admin,
  center,
  run,
}: {
  v: ProgramView;
  admin: boolean;
  center: string;
  run: Run;
}) {
  const [room, select] = useState(""),
    [event, choose] = useState(""),
    [subject, search] = useState(""),
    [register, mark] = useState(false);
  const r = v.classes.find((x) => x.id === room),
    available = v.slots.filter(
      (x) =>
        x.available.includes(event) &&
        (!register || x.register) &&
        x.subject.toLowerCase().includes(subject.toLowerCase()),
    );
  return (
    <>
      <p>
        Times shown in {Intl.DateTimeFormat("en-US").resolvedOptions().timeZone}
      </p>
      <details>
        <summary>Lesson coverage</summary>
        {admin ? (
          <>
            <Pick
              label="Class and branch"
              name="room"
              items={v.classes.map((x) => ({
                id: x.id,
                name:
                  x.name +
                  " · " +
                  (v.branches.find((b) => b.id === x.branch)?.name ??
                    "No branch"),
              }))}
              change={(id) => {
                select(id);
                choose("");
              }}
              value={room}
            />
            <Pick
              name="event"
              label="Lesson time"
              items={(r?.events ?? []).map((e) => ({
                id: e.id,
                name: e.name + " · " + instant(e.start),
              }))}
              value={event}
              change={choose}
            />
            <label>
              Subject
              <input value={subject} onChange={(e) => search(e.target.value)} />
            </label>
            <label>
              <input
                type="checkbox"
                checked={register}
                onChange={(e) => mark(e.target.checked)}
              />{" "}
              Require attendance duty
            </label>
            {event &&
              (!available.length ? (
                <p>
                  No eligible and available substitutes match this branch, time
                  and duty.
                </p>
              ) : (
                <Form
                  run={run}
                  action="cover"
                  label="Assign substitute"
                  values={{ room, event }}
                  confirm="Grant access only during this lesson, including the selected duties?"
                >
                  <Pick
                    name="slot"
                    label="Available substitutes"
                    items={available.map((x) => ({
                      id: x.id,
                      name:
                        x.name +
                        " · " +
                        x.subject +
                        (x.register
                          ? " · Register included"
                          : " · Lesson only"),
                    }))}
                  />
                </Form>
              ))}
          </>
        ) : (
          <>
            <Form action="available" run={run} label="Offer cover">
              <Pick name="branch" label="Branch" items={v.branches} />
              <Text name="subject" label="Subject" />
              <Text name="start" label="Available from" type="moment" />
              <Text name="end" label="Available until" type="moment" />
              <label>
                <input type="checkbox" name="register" /> Include this lesson’s
                attendance register
              </label>
            </Form>
            {v.slots.map((x) => (
              <Form
                key={x.id}
                run={run}
                action="withdrawSlot"
                label="Withdraw availability"
                values={{ slot: x.id }}
              >
                {x.subject} · {instant(x.start)} – {instant(x.end)}
              </Form>
            ))}
          </>
        )}
        {v.cover.map((c) => (
          <article key={c.id}>
            {c.teacher} · {instant(c.from)} – {instant(c.until)}
            {admin && (
              <Form
                run={run}
                action="revoke"
                label="End cover"
                values={{ cover: c.id }}
              />
            )}
            {c.lesson && Date.now() < c.until && (
              <>
                <h4>{c.lesson.title}</h4>
                {c.lesson.link && (
                  <a href={c.lesson.link} target="_blank" rel="noreferrer">
                    Meeting
                  </a>
                )}
                {c.lesson.file && (
                  <a
                    download
                    href={
                      "/api/classrooms/" +
                      c.room +
                      "/files/" +
                      c.lesson.file.id +
                      "?center=" +
                      center +
                      "&cover=" +
                      c.id +
                      (c.lesson.file.revision
                        ? "&revision=" + c.lesson.file.revision
                        : "")
                    }
                  >
                    {c.lesson.file.name}
                  </a>
                )}
                {c.lesson.students.map((m) => (
                  <Form
                    key={m.id}
                    action="mark"
                    run={run}
                    label="Save mark"
                    values={{ cover: c.id, studentId: m.id, expected: m.mark }}
                  >
                    <label>
                      {m.name} · {m.mark === "clear" ? "Unmarked" : m.mark}
                      <select required name="status" defaultValue="">
                        <option value="">Choose a mark</option>
                        {["present", "late", "absent", "excused"].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                    {m.mark !== "clear" && (
                      <Text name="reason" label="Correction reason" />
                    )}
                  </Form>
                ))}
              </>
            )}
          </article>
        ))}
      </details>
      <details>
        <summary>Common assessments and seating</summary>
        {admin && (
          <Form
            run={run}
            action="propose"
            label="Propose for independent review"
          >
            <Text name="name" label="Exam title" />
            <Pick
              multiple
              name="classes"
              label="Participating classrooms"
              items={v.classes}
            />
            <label>
              Content
              <select name="section">
                <option value="all">Both sections</option>
                <option value="math">Math</option>
                <option value="rw">Reading and Writing</option>
              </select>
            </label>
            <Text
              name="count"
              type="number"
              label="Reviewed questions (1–40)"
            />
            <Text name="start" label="Exam time" type="moment" />
            <Text name="duration" type="number" label="Duration in minutes" />
            <Text name="release" type="moment" label="Solution release" />
          </Form>
        )}
        {v.exams.map((e) => (
          <article key={e.id}>
            <h4>
              {e.name} · Form {e.form}
            </h4>
            <p>
              {instant(e.start)} – {instant(e.end)} · Solutions{" "}
              {instant(e.release)} · {e.approved} independent approvals
            </p>
            {!e.forms.length ? (
              <p>Review unavailable. Check the question catalog.</p>
            ) : (
              <details>
                <summary>Preview as learner</summary>
                {e.forms.map((q) => (
                  <div key={q.id}>
                    <p>{q.passage}</p>
                    <strong>{q.prompt}</strong>
                    <ol type="A">
                      {q.options.map((o) => (
                        <li key={o}>{o}</li>
                      ))}
                    </ol>
                  </div>
                ))}
              </details>
            )}
            {e.participants.map((cls) => {
              const roster =
                v.classes.find((c) => c.id === cls.id)?.members ?? [];
              const values = { room: cls.id, exam: e.id };
              return (
                <article key={cls.id}>
                  <b>{cls.name}</b> ·{" "}
                  {cls.active ? "Participating" : "Awaiting consent"}
                  {cls.score !== null && (
                    <p>Published group accuracy · {cls.score}%</p>
                  )}
                  {!admin && !e.mine && e.forms.length > 0 && (
                    <Form
                      run={run}
                      action="approve"
                      label="Approve reviewed form"
                      values={values}
                      confirm="Confirm independent academic review?"
                    />
                  )}
                  {!admin && e.approved >= 2 && !cls.active && (
                    <Form
                      run={run}
                      action="participate"
                      label="Consent and assign"
                      values={values}
                      confirm="Assign this approved form to the current class?"
                    >
                      <Pick
                        name="extra"
                        label="Learners with extra time"
                        items={roster}
                        multiple
                        optional
                      />
                      <Text
                        name="minutes"
                        type="number"
                        label="Extra minutes"
                        optional
                      />
                    </Form>
                  )}
                  {admin && cls.active && !cls.seats.length && (
                    <Form
                      action="seat"
                      run={run}
                      label="Allocate seats"
                      confirm="Reserve this room and assign seats to this class?"
                      values={values}
                    >
                      <Pick
                        name="venue"
                        label="Exam room"
                        items={v.venues.map((x) => ({
                          id: x.id,
                          name:
                            x.name +
                            " · " +
                            x.location +
                            " · " +
                            x.capacity +
                            " seats" +
                            (x.accessible ? " · Step-free" : ""),
                        }))}
                      />
                      <Pick
                        multiple
                        optional
                        name="accessible"
                        label="Step-free seating required"
                        items={roster}
                      />
                    </Form>
                  )}
                  {cls.seats.map((x) => (
                    <p key={x.number}>
                      {x.room} · Seat {x.number} · {x.name}
                    </p>
                  ))}
                  {admin && cls.seats.length > 0 && (
                    <Form
                      action="unseat"
                      run={run}
                      values={values}
                      label="Release seats"
                      confirm="Remove this seating plan?"
                    />
                  )}
                </article>
              );
            })}
          </article>
        ))}
      </details>
      <details>
        <summary>Activity history</summary>
        {v.history.map((h, i) => (
          <p key={i}>
            {when(h.at)} · {h.action} · {h.record}
          </p>
        ))}
      </details>
    </>
  );
}
