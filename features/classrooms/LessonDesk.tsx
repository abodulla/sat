"use client";
import { CenterNotices } from "@/features/center/CenterNotices";
import { DateInput } from "@/components/molecules/DateInput";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import { request } from "@/lib/client/api";
import { importPreview } from "@/lib/domain/teaching";
import type { DeskRoom } from "@/lib/server/lesson-desk";
import type { ClassroomSection } from "./types";
import dynamic from "next/dynamic";
import "./lesson-desk.css";
const Presentation = dynamic(() => import("./Presentation"));
type Command = Record<string, unknown>;
type Run = (c: Command) => void;
type Open = (
  id: string,
  assignment?: string,
  section?: ClassroomSection,
) => void;
type Desk = { rooms: DeskRoom[]; pending: string[]; branches:{id:string; name:string; pending:string[]}[] };
export const when = (d: string) =>
  new Date(d).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
export const day = (d: Date) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
export function Form({
  action,
  label,
  run,
  children,
  values = {},
  confirm,
}: {
  action: string;
  label: string;
  run: Run;
  children?: ReactNode;
  values?: Command;
  confirm?: string;
}) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      fd = new FormData(form),
      data: Command = { action, ...values };
    for (const name of new Set(fd.keys())) {
      const control = form.elements.namedItem(name),
        value = fd.get(name);
      data[name] =
        control instanceof HTMLSelectElement && control.multiple
          ? fd.getAll(name)
          : control instanceof HTMLInputElement && control.type === "checkbox"
            ? true
            : ["start", "end", "release", "time", "slotTime", "when"].includes(
                  name,
                ) &&
                typeof value === "string" &&
                value.includes("T") &&
                value
              ? new Date(String(value)).toISOString()
              : value;
    }
    if (confirm && !window.confirm(confirm)) return;
    run({ ...data, confirm: !!confirm });
  }
  return (
    <form onSubmit={submit}>
      {children}
      <button className="btn primary small">{label}</button>
    </form>
  );
}
export function Pick({
  name,
  label,
  items,
  optional,
  change,
  multiple,
  value,
}: {
  name: string;
  label: string;
  items: { id: string; name: string }[];
  optional?: boolean;
  change?: (id: string) => void;
  multiple?: boolean;
  value?: string;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const selected = value === undefined ? picked : [value];
  const names = [
    "student",
    "learner",
    "members",
    "classes",
    "extra",
    "accessible",
    "room",
    "owner",
  ].includes(name)
    ? items
        .filter((item) => selected.includes(item.id))
        .map((item) => item.name)
    : [];
  return (
    <div style={{ minWidth: 0 }}>
      <label>
        {label}
        <select
          name={name}
          multiple={multiple}
          value={value}
          onChange={(e) => {
            setPicked(
              Array.from(e.target.selectedOptions, (option) => option.value),
            );
            change?.(e.target.value);
          }}
          required={!optional}
        >
          {!multiple && (
            <option value="">{optional ? "None" : "Choose"}</option>
          )}
          {items.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      {names.length > 0 && (
        <p role="status" style={{ overflowWrap: "anywhere" }}>
          {label} · {names.join(", ")}
        </p>
      )}
    </div>
  );
}
export function Text({
  name,
  label,
  type = "text",
  optional = false,
  max = 120,
}: {
  name: string;
  label: string;
  type?: string;
  optional?: boolean;
  max?: number;
}) {
  if (type === "moment" || type === "day")
    return (
      <label>
        {label}
        <DateInput
          withTime={type === "moment"}
          name={name}
          required={!optional}
        />
      </label>
    );
  return (
    <label>
      {label}
      <input name={name} type={type} required={!optional} maxLength={max} />
    </label>
  );
}
const reason = <Text name="reason" label="Reason for change" max={300} />;
export function LessonDesk({
  account,
  role,
  open,
  ai,
}: {
  account: string;
  role: string;
  open: Open;
  ai: boolean;
}) {
  const [expanded, show] = useState(false),
    [data, set] = useState<Desk>(),
    [chosen, choose] = useState(""),
    [branch, site] = useState(""),
    [duty, filter] = useState(""),
    [busy, wait] = useState(false),
    [message, tell] = useState(""),
    [error, fail] = useState("");
  const pending = useRef(false),
    sequence = useRef(0);
  async function load(input?: Command) {
    if (pending.current) return;
    pending.current = true;
    const current = ++sequence.current;
    wait(true);
    fail("");
    tell("");
    try {
      const result = await request<Desk>(
        "/api/lessons",
        input ? "POST" : "GET",
        input,
        { accountId: account, timeoutMs: 20000 },
      );
      if (current === sequence.current) {
        set(result);
        if (input) tell("Saved. Classroom records refreshed.");
      }
    } catch (e) {
      if (current === sequence.current) {
        fail((e as Error).message);
        set(undefined);
      }
    } finally {
      if (current === sequence.current) {
        pending.current = false;
        wait(false);
      }
    }
  }
  useEffect(() => {
    if (!expanded) return;
    const refresh = () => {
      if (!document.hidden) void load();
    };
    refresh();
    const interval = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      sequence.current++;
      pending.current = false;
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [account, expanded]);
  const rooms =
    data?.rooms.filter(
      (r) =>
        (!branch || r.branchId === branch) && (!duty || r.scopes.includes(duty)),
    ) ?? [];
  const r = rooms.find((r) => r.id === chosen) ?? rooms[0];
  const center = role === "center";
  const approvals = branch ? data?.branches.find(b=>b.id===branch)?.pending : data?.pending;
  return (
    <details
      className="card lesson-desk"
      onToggle={(e) => show(e.currentTarget.open)}
    >
      <summary>
        {center
          ? "Branch operations"
          : role === "student"
            ? "Class updates and group requests"
            : "Teaching queue and lesson tools"}
      </summary>
      {expanded && (
        <>
          <button
            type="button"
            className="btn ghost small"
            disabled={busy}
            onClick={() => load()}
          >
            Refresh classroom records
          </button>
          {busy && <p role="status">Checking classroom access…</p>}
          {error && <p role="alert">{error}</p>}
          {message && <p role="status">{message}</p>}
          {data && (
            <fieldset disabled={busy}>
              <div className="lesson-grid">
                {center && (
                  <>
                    <label>
                      Branch
                      <select
                        value={branch}
                        onChange={(e) => site(e.target.value)}
                      >
                        <option value="">All authorized branches</option>
                        {data.branches.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}
                        {branch && !approvals && <option value={branch}>No longer available</option>}
                      </select>
                    </label>
                    <label>
                      Duty
                      <select
                        value={duty}
                        onChange={(e) => filter(e.target.value)}
                      >
                        <option value="">All duties</option>
                        {[
                          "enrollment",
                          "schedule",
                          "attendance",
                          "reporting",
                        ].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                <label>
                  Classroom
                  <select
                    value={r?.id ?? ""}
                    onChange={(e) => choose(e.target.value)}
                  >
                    {rooms.map((i) => (
                      <option value={i.id} key={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {center && (
                <p>
                  {!duty && (
                    <>
                      Awaiting instructor confirmation ·{" "}
                      {approvals?.join(", ") || "None"}
                      <br />
                    </>
                  )}
                  {
                    new Set(rooms.flatMap((r) => r.members.map((m) => m.id)))
                      .size
                  }{" "}
                  unique learners ·{" "}
                  {rooms.reduce((n, r) => n + r.members.length, 0)} visible
                  memberships
                </p>
              )}
              {!r ? (
                <p>No classes match this view.</p>
              ) : (
                <Records
                  key={r.id + r.revision}
                  r={r}
                  ai={ai}
                  open={open}
                  run={(c) => load({ ...c, room: r.id, revision: r.revision })}
                />
              )}
              {r && r.role!=="applicant" && <CenterNotices key={account+r.id} accountId={account} roomId={r.id}/>}
            </fieldset>
          )}
        </>
      )}
    </details>
  );
}
function Records({
  r,
  run,
  open,
  ai,
}: {
  r: DeskRoom;
  run: Run;
  open: Open;
  ai: boolean;
}) {
  const t = r.role === "teacher",
    s = r.role === "student",
    enroll = r.scopes.includes("enrollment"),
    schedule = r.scopes.includes("schedule"),
    attendance = r.scopes.includes("attendance");
  const [present, setPresent] = useState(false);
  const today = day(new Date()),
    unmarked = r.members.filter(
      (m) =>
        !r.attendanceRows.some((a) => a.studentId === m.id && a.date === today),
    );
  const next = r.events
    .filter((e) => Date.parse(e.start) > Date.now())
    .sort((a, b) => a.start.localeCompare(b.start))[0];
  const overdue = r.tasks.filter((a) => a.overdue);
  const late = r.tasks.filter((a) => a.late);
  const feedback = r.reviews.filter((x) => !x.published);
  if (r.role === "applicant")
    return (
      <Form
        run={run}
        action="acceptOffer"
        label="Accept offered seat"
        confirm="Join this classroom using your confirmed enrollment request?"
      >
        {r.name} · {r.teacher}
      </Form>
    );
  const who = (a: string) => r.members.find((m) => m.id === a)?.name;
  const attachment = (file: DeskRoom["files"][number]) => (
    <a
      key={file.id}
      href={
        "/api/classrooms/" +
        r.id +
        "/files/" +
        file.id +
        (file.revision ? "?revision=" + file.revision : "")
      }
      download={file.name}
    >
      {file.name}
    </a>
  );
  const eventPick = (
    <Pick
      name="event"
      label="Session"
      items={r.events
        .filter((e) => e.kind === "lesson" && e.end && Date.parse(e.start) > Date.now())
        .map((e) => ({
          id: e.id,
          name: e.title + " · " + when(e.start),
        }))}
    />
  );
  return (
    <>
      <h3>
        {r.name} · {r.teacher}
      </h3>
      {t && (
        <>
          <p>{r.priority || "Choose your next teaching priority."}</p>
          <div className="lesson-grid">
            {(
              [
                ["enrollment", r.pending.length + " requests"],
                [
                  "calendar",
                  next
                    ? next.title + " · " + when(next.start)
                    : "Open schedule",
                ],
                [
                  "overdue",
                  overdue.length + " past-due activities with missing work",
                  overdue.length === 1 ? overdue[0].id : undefined,
                ],
                [
                  "late",
                  late.reduce((n, a) => n + (a.late ?? 0), 0) +
                    " late submissions",
                  late.length === 1 ? late[0].id : undefined,
                ],
                ["feedback", feedback.length + " awaiting feedback"],
                ["compose", "Resume assignment draft"],
              ] as const
            ).map(([section, label, assignment]) => (
              <button
                key={section + label}
                className="btn secondary"
                onClick={() => open(r.id, assignment, section)}
              >
                {label}
              </button>
            ))}
          </div>
          {ai && (
            <p>
              Suggested next step ·{" "}
              {r.pending.length
                ? "Review enrollment first because pending students cannot access materials."
                : feedback.length
                  ? "Open feedback because submitted work is awaiting review."
                  : "Check upcoming sessions for missing lesson materials."}
            </p>
          )}
          <Form run={run} action="priority" label="Set priority">
            <Text name="text" label="Priority for this class" />
          </Form>
        </>
      )}
      {r.posts
        .slice()
        .reverse()
        .map((p) => (
          <p key={p.id}>
            <b>{p.title}</b> · {when(p.when)}
            <br />
            {p.body}
          </p>
        ))}
      {r.pins.map(attachment)}
      {attendance && (
        <details>
          <summary>Today’s register · {unmarked.length} unmarked</summary>
          {unmarked.map((m) => (
            <p key={m.id}>{m.name} · Unmarked</p>
          ))}
        </details>
      )}
      {r.events.map((e) => (
        <article key={e.id}>
          <strong>
            {e.office ? "Office hours · " : ""}
            {e.title}
          </strong>{" "}
          · {when(e.start)}
          {e.link && (
            <a href={e.link} target="_blank" rel="noreferrer">
              Join meeting
            </a>
          )}
          {e.file && attachment(e.file)}
          {e.poll && <p>{e.poll}</p>}
          {t && e.poll && (
            <p>{e.totals.map((x) => x.label + " " + x.count).join(" · ")}</p>
          )}
          {s &&
            e.poll &&
            (e.voted ? (
              <p>Response received</p>
            ) : (
              <Form
                action="vote"
                label="Submit poll"
                run={run}
                values={{ event: e.id }}
              >
                <label>
                  Response
                  <select name="vote">
                    <option>Yes</option>
                    <option>No</option>
                    <option>Unsure</option>
                  </select>
                </label>
              </Form>
            ))}
          {schedule && e.managed && (
            <details>
              <summary>Change this session</summary>
              {["reschedule", "cancel"].map((action) => (
                <Form
                  key={action}
                  action={action}
                  label={action === "cancel" ? "Cancel session" : "Change time"}
                  values={{ event: e.id }}
                  run={run}
                  confirm={
                    "Notify all enrolled learners in " +
                    r.name +
                    " about this change?"
                  }
                >
                  {action === "reschedule" && (
                    <>
                      <Text name="start" type="moment" label="New start" />
                      <Text
                        name="minutes"
                        type="number"
                        label="Length in minutes"
                      />
                    </>
                  )}
                  <label>
                    <input name="series" type="checkbox" /> Apply to the entire
                    series
                  </label>
                </Form>
              ))}
            </details>
          )}
        </article>
      ))}
      {schedule && (
        <details>
          <summary>Schedule a lesson or online session</summary>
          <Form
            action="session"
            label="Schedule and notify"
            run={run}
            confirm={"Share with all enrolled learners in " + r.name + "?"}
          >
            <Text name="title" label="Session name" />
            <Text name="start" type="moment" label="Local start" />
            <label>
              Duration (minutes)
              <input
                type="number"
                name="minutes"
                min="1"
                max="720"
                defaultValue="60"
              />
            </label>
            <label>
              Weekly occurrences
              <input
                type="number"
                name="repeat"
                min="1"
                max="12"
                defaultValue="1"
              />
            </label>
            <Text
              name="link"
              type="url"
              optional
              label="HTTPS meeting link"
              max={350}
            />
            {t && (
              <>
                <Pick
                  name="file"
                  label="Shared material"
                  items={r.files}
                  optional
                />
                <Text
                  name="question"
                  label="Class poll (aggregate results)"
                  optional
                  max={250}
                />
              </>
            )}
            <label>
              <input type="checkbox" name="office" /> Office hours
            </label>
          </Form>
        </details>
      )}
      {t && (
        <>
          <details>
            <summary>Materials and communication</summary>
            <Form action="pin" label="Pin or unpin" run={run}>
              <Pick name="file" label="Class file" items={r.files} />
            </Form>
            {["notice", "guardian"].map((action) => (
              <Form
                key={action}
                action={action}
                label={
                  action === "notice"
                    ? "Publish class notice"
                    : "Send guardian update"
                }
                run={run}
              >
                {action === "guardian" && (
                  <Pick
                    name="student"
                    label="Learner with authorized guardians"
                    items={r.members}
                  />
                )}
                <Text name="title" label="Subject" />
                <Text name="text" label="Message" max={800} />
                <Text
                  type="moment"
                  name="when"
                  label="Publish at (blank for now)"
                  optional
                />
              </Form>
            ))}
          </details>
          <button
            className="btn secondary"
            type="button"
            onClick={() => setPresent(!present)}
          >
            {present ? "End presentation" : "Present Geometry Lab"}
          </button>
          {present && <Presentation />}
          <Review r={r} run={run} />
        </>
      )}
      {(s || enroll) && <Groups r={r} run={run} />}
      {s &&
        r.tasks.map((a) => (
          <article key={a.id}>
            <strong>{a.title}</strong> · {a.state}{" "}
            {a.form && " · Form " + a.form} {a.held && " · Review held"}
            {a.starts && <p>Opens {when(a.starts)}</p>}
            <button
              type="button"
              className="btn secondary"
              onClick={() => open(r.id, a.id)}
            >
              Open activity
            </button>
            {a.retry && (
              <Form
                run={run}
                action="retry"
                label="Start another attempt"
                values={{ assignment: a.id }}
                confirm="Archive your previous attempt and reopen this assignment?"
              />
            )}
          </article>
        ))}
      {schedule && attendance && (
        <details>
          <summary>Makeup sessions</summary>
          <p>Choosing a different session replaces any pending offer for that absence.</p>
          <Form action="makeup" label="Offer replacement" run={run}>
            <Pick name="student" label="Learner" items={r.members} />
            <Text name="date" type="day" label="Original absence" />
            {eventPick}
            <Text type="number" name="capacity" label="Replacement capacity" />
          </Form>
        </details>
      )}
      {r.replacements.map((m) => (
        <article key={m.student + m.date}>
          {who(m.student)} · Makeup for {m.date} ·{" "}
          {r.events.find((e) => e.id === m.event)?.title} ·{" "}
          {m.accepted ? "Accepted" : "Offered"}
          {s && !m.accepted && (
            <Form
              run={run}
              action="makeupAccept"
              values={{ event: m.event, date: m.date }}
              label="Accept replacement"
            />
          )}
        </article>
      ))}
      {t && (
        <details>
          <summary>Adjustment history</summary>
          {r.changes.map((c, i) => (
            <p key={i}>
              {when(c.at)} · {c.action} · {c.record} · {c.before} → {c.after} ·{" "}
              {c.reason}
            </p>
          ))}
        </details>
      )}
    </>
  );
}
function Preferred({ slot }: { slot: string }) {
  const [time, change] = useState(
    day(new Date(slot)) + "T" + new Date(slot).toTimeString().slice(0, 5),
  );
  return (
    <DateInput name="time" required withTime value={time} onChange={change} />
  );
}
function Groups({ r, run }: { r: DeskRoom; run: Run }) {
  const [student, select] = useState(""),
    [group, choose] = useState(""),
    [rows, setRows] = useState("");
  const g = r.groups.find((x) => x.id === group),
    s = r.role === "student";
  const preview = importPreview(rows, r.members, r.pending);
  const impact = (id: string, target: string) => (
    <p>
      Move {r.members.find((x) => x.id === id)?.name} from{" "}
      {r.groups
        .filter((x) => x.members.includes(id))
        .map((x) => x.name)
        .join(", ") || "no group"}{" "}
      to {r.groups.find((x) => x.id === target)?.name}. New time ·{" "}
      {when(r.groups.find((x) => x.id === target)?.slot ?? "")}. Published tasks
      and attempts stay assigned. Future group access changes.
    </p>
  );
  return (
    <details>
      <summary>Groups, enrollment and transfers</summary>
      {!s && (
        <p>
          {r.pending.length} pending requests ·{" "}
          {new Set(r.groups.flatMap((g) => g.members)).size} unique group members
        </p>
      )}
      {r.pending.map((m) => (
        <p key={m.id}>
          {m.name} · Pending · {m.id}
          {m.offeredUntil && <> · Seat offered until {when(new Date(m.offeredUntil).toISOString())}</>}
        </p>
      ))}
      {r.groups.map((g) => (
        <p key={g.id}>
          {g.name} · {when(g.slot)} · {g.size}/{g.capacity}{" "}
          {s && g.members.length ? "· Your group" : ""}
        </p>
      ))}
      {!s && (
        <Form action="group" label="Create group" run={run}>
          <Text name="name" label="Group name" />
          <Text name="slotTime" label="Group start" type="moment" />
          <Text name="capacity" label="Capacity" type="number" />
          <Pick
            label="Initial members"
            name="members"
            items={r.members}
            optional
            multiple
          />
        </Form>
      )}
      {!s && (
        <Pick
          label="Student to move"
          items={r.members}
          name="learner"
          change={select}
          value={student}
        />
      )}
      <Pick
        label="New group"
        items={r.groups}
        name="target"
        change={choose}
        value={group}
      />
      {g &&
        (s ? (
          <Form
            action="switch"
            label="Request switch"
            run={run}
            values={{ group }}
          >
            <label>
              Preferred start
              <Preferred key={group} slot={g.slot} />
            </label>
          </Form>
        ) : (
          student && (
            <>
              {impact(student, group)}
              <Form
                action="move"
                label="Move learner"
                run={run}
                values={{ group, student }}
                confirm="Apply the reviewed transfer?"
              >
                {reason}
              </Form>
              {r.role === "center" && (
                <Form
                  action="placement"
                  label="Request academic review"
                  run={run}
                  values={{ student, group }}
                >
                  <Text name="evidence" label="Placement evidence" />
                  <Text name="missing" label="Missing evidence or none" />
                </Form>
              )}
            </>
          )
        ))}
      {r.requests.map((q) => (
        <article key={q.id}>
          {when(q.time)} · {q.status}
          {!s && q.status === "pending" && (
            <>
              {impact(q.student, q.group)}
              <Form
                action="resolve"
                values={{ request: q.id }}
                run={run}
                label="Resolve request"
                confirm="Confirm the transfer decision?"
              >
                <label>
                  Decision
                  <select name="decision">
                    <option value="approve">Accept</option>
                    <option value="deny">Reject</option>
                  </select>
                </label>
                {reason}
              </Form>
            </>
          )}
        </article>
      ))}
      {r.suggestions.map((x) => (
        <article key={x.student}>
          {impact(x.student, x.group)}Evidence · {x.evidence} · Missing ·{" "}
          {x.missing}
          {r.role === "teacher" && !x.reviewed && (
            <Form
              action="reviewPlacement"
              label="Record academic decision"
              values={{ student: x.student }}
              run={run}
            >
              <label>
                Decision
                <select name="decision">
                  <option value="approve">Approve</option>
                  <option value="deny">Decline</option>
                </select>
              </label>
              {reason}
            </Form>
          )}
        </article>
      ))}
      {r.role === "center" && (
        <Form
          action="offer"
          label="Offer available seats"
          run={run}
          confirm="Reserve seats for valid pending learners for 24 hours? Learners must accept."
        >
          <label>
            Roster import · one student ID and name per line, separated by a
            comma
            <textarea
              name="rows"
              maxLength={16000}
              required
              value={rows}
              onChange={(e) => setRows(e.target.value)}
            />
          </label>
          {rows &&
            preview.map((p, i) => (
              <p key={i}>
                {p.name} · {p.status}
              </p>
            ))}
        </Form>
      )}
    </details>
  );
}
function Review({ r, run }: { r: DeskRoom; run: Run }) {
  const [submission, pick] = useState(""),
    [q, question] = useState(""),
    [choice, key] = useState(0);
  const row = r.reviews.find((x) => x.id === submission),
    item = row?.items.find((x) => x.id === q);
  const student = <Pick name="student" label="Student" items={r.members} />,
    assignment = (
      <Pick
        name="assignment"
        label="Assignment"
        items={r.tasks.map((t) => ({ id: t.id, name: t.title }))}
      />
    );
  return (
    <details>
      <summary>Review, feedback and corrections</summary>
      <details>
        <summary>Preview as a learner · draft classroom</summary>
        <h3>{r.name}</h3>
        {r.files.map((f) => (
          <p key={f.id}>{f.name}</p>
        ))}
        {r.tasks.map((t) => (
          <p key={t.id}>
            {t.title} · {t.due ? when(t.due) : "No deadline"} ·{" "}
            {t.held ? "Review held" : "Review available after submission"}
          </p>
        ))}
      </details>
      {r.tasks
        .filter((a) => a.ticket)
        .map((a) => (
          <p key={a.id}>
            Exit ticket · {a.title} · {a.submitted} submitted · {a.missing}{" "}
            missing
          </p>
        ))}
      <Form
        run={run}
        action="extendAudience"
        label="Add recipient"
        confirm="Keep all existing learners and their attempts?"
      >
        {assignment}
        {student}
      </Form>
      <Form run={run} action="status" label="Record decision">
        {assignment}
        {student}
        <label>
          Work state
          <select name="state">
            {["excused", "incomplete", "ungraded", "missing", "normal"].map(
              (v) => (
                <option key={v}>{v}</option>
              ),
            )}
          </select>
        </label>
        {reason}
      </Form>
      <Form action="template" label="Save reusable template" run={run}>
        <label>
          Template language
          <select name="language">
            <option>English</option>
            <option>Arabic</option>
          </select>
        </label>
        <label>
          Generic feedback without student details
          <textarea dir="auto" name="text" required maxLength={800} />
        </label>
      </Form>
      <Pick
        name="review"
        label="Submission"
        items={r.reviews.map((x) => ({ id: x.id, name: x.title }))}
        value={submission}
        change={(v) => {
          pick(v);
          question("");
        }}
      />
      {row && (
        <div key={row.id}>
          <Form
            run={run}
            action="draft"
            values={{ submission }}
            label="Save private draft"
          >
            <Pick
              items={r.templates.map((x) => ({
                id: x.id,
                name: x.language + " · " + x.body,
              }))}
              name="template"
              label="Replace text with a template"
              optional
            />
            <label>
              Feedback draft
              <textarea dir="auto" name="text" defaultValue={row.draft} />
            </label>
          </Form>
          {row.draft && (
            <>
              <h4>Learner preview</h4>
              <blockquote dir="auto">{row.draft}</blockquote>
              {row.held ? (
                <p>Release answer reviews first.</p>
              ) : (
                <Form
                  action="release"
                  label="Release feedback"
                  values={{ submission }}
                  confirm="Publish this reviewed feedback to the learner?"
                  run={run}
                >
                  <Text
                    name="summary"
                    label="Optional guardian summary without answers"
                    optional
                    max={300}
                  />
                </Form>
              )}
            </>
          )}
          <Form
            run={run}
            action="score"
            label="Adjust score"
            values={{ submission }}
          >
            <label>
              Correct out of {row.total}
              <input
                type="number"
                name="correct"
                required
                min={0}
                max={row.total}
                defaultValue={row.score}
              />
            </label>
            {reason}
          </Form>
          <Pick
            name="key"
            label="Review answer key"
            value={q}
            items={row.items.map((i) => ({ id: i.id, name: i.prompt }))}
            change={(v) => {
              question(v);
              key(0);
            }}
          />
          {item && (
            <Form
              action="regrade"
              values={{
                question: q,
                assignment: row.assignment,
                index: choice,
              }}
              run={run}
              label="Apply revised key"
              confirm="Regrade the previewed submissions?"
            >
              <label>
                Correct response
                <select value={choice} onChange={(e) => key(+e.target.value)}>
                  {item.options.map((o, i) => (
                    <option value={i} key={i}>
                      {o}
                    </option>
                  ))}
                </select>
              </label>
              {r.reviews
                .filter((x) => x.assignment === row.assignment)
                .map((x) => {
                  const i = x.items.find((v) => v.id === q);
                  return i ? (
                    <p key={x.id}>
                      {x.title} · {x.score} →{" "}
                      {x.score -
                        Number(i.selected === i.correct) +
                        Number(i.selected === choice)}
                    </p>
                  ) : null;
                })}
              {reason}
            </Form>
          )}
        </div>
      )}
    </details>
  );
}
