"use client";
import { TeachingEvidence } from "@/features/classrooms/TeachingEvidence";
import { useTabDraft } from "@/features/studio/useTabDraft";
import { useEffect, useState, type FormEvent } from "react";
import { DateInput } from "@/components/molecules/DateInput";
import { useScopedResource } from "@/features/connections/useScopedResource";
import { displayDateTime, dateToday } from "@/lib/client/format";
import {
  reviewReasons,
  reminderTime,
  teachingActions,
  teachingScopes,
  type PermissionsView,
  type ReviewItem,
  type TeachingView,
  type Window,
} from "@/lib/domain/permissions";
import { RUBRIC_CRITERIA } from "@/lib/domain/teacher-rubric";
import { ATTENDANCE_STATUSES } from "@/lib/domain/classroom-attendance";
import styles from "./Permissions.module.css";

export function readDates(form: FormData) {
  const timestamp = (key: string) =>
    form.get(key) ? new Date(String(form.get(key))).getTime() : undefined;
  return {
    startsAt: timestamp("start"),
    expiresAt: timestamp("until"),
    reviewAt: timestamp("review"),
  };
}
export function GrantDates({
  start = true,
  temporary = false,
}: {
  start?: boolean;
  temporary?: boolean;
}) {
  return (
    <div className={styles.grid}>
      {start && (
        <label className="field">
          Start (local time)
          <DateInput
            withTime
            name="start"
            placeholder={temporary ? "On confirmation" : "On acceptance"}
          />
        </label>
      )}
      <label className="field">
        Access expires (local time)
        <DateInput
          withTime
          name="until"
          required={temporary}
          placeholder={temporary ? "Required" : "No earlier deadline"}
        />
      </label>
      <label className="field">
        Review on (local time)
        <DateInput
          withTime
          name="review"
          placeholder="90 days if still active"
        />
      </label>
    </div>
  );
}
export function timing(g: Window) {
  return [
    g.startsAt ? "Starts " + displayDateTime(g.startsAt) : "Starts on approval",
    g.expiresAt
      ? "Expires " + displayDateTime(g.expiresAt)
      : "No set expiration",
    g.reviewAt
      ? "Review " + displayDateTime(g.reviewAt)
      : "Review in 90 days if still active",
  ].join(" · ");
}
export function useDeadlines(
  serverTime: number | undefined,
  grants: Window[],
  refresh: () => Promise<boolean>,
  hasWork = false,
) {
  useEffect(() => {
    if (!hasWork) return;
    const poll = window.setInterval(() => void refresh(), 3000);
    return () => window.clearInterval(poll);
  }, [hasWork, refresh]);
  const [now, setNow] = useState(serverTime ?? 0);
  useEffect(() => {
    if (serverTime) setNow(serverTime);
  }, [serverTime]);
  const clock = Math.max(serverTime ?? 0, serverTime ? now : Date.now());
  const next = Math.min(
    ...grants
      .flatMap((g) => [g.startsAt, g.expiresAt, reminderTime(g), g.reviewAt])
      .filter((n): n is number => !!n && n > clock),
  );
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const step = Math.min(next - clock + 1, 2147483647);
    const timeout = window.setTimeout(() => {
      setNow(clock + step);
      void refresh();
    }, step);
    return () => clearTimeout(timeout);
  }, [next, clock, refresh]);
  return clock;
}
type Save = (input: object) => Promise<boolean>;
const values = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return new FormData(e.currentTarget);
};
export function Review({
  grant: g,
  busy,
  save,
  now,
}: {
  grant: ReviewItem;
  busy: boolean;
  save: Save;
  now: number;
}) {
  const [decision, choose] = useState("revoke");
  const due = g.remindedAt !== undefined && g.remindedAt === g.reviewAt;
  const started = g.accepted && (!g.startsAt || g.startsAt <= now);
  return (
    <details className={styles.block}>
      <summary>
        {due && (g.reviewAt! > now ? "Upcoming review · " : "Review due · ")}
        {g.roomName} · {g.recipient} · {g.kind} ·{" "}
        {started ? "Active" : g.accepted ? "Scheduled" : "Awaiting acceptance"}
      </summary>
      <p>
        {g.scopes.join(", ")} ·{" "}
        {g.startsAt && "From " + displayDateTime(g.startsAt)}{" "}
        {g.expiresAt && " through " + displayDateTime(g.expiresAt)}
      </p>
      {g.reviewAt && <p>Review on {displayDateTime(g.reviewAt)}</p>}
      <form
        onSubmit={(e) => {
          const form = values(e);
          if (
            !confirm(
              "Record this decision for " +
                g.recipient +
                " in " +
                g.roomName +
                "?",
            )
          )
            return;
          void save({
            action: "review",
            decision,
            grantId: g.id,
            roomId: g.roomId,
            expectedReview: g.reviewAt ?? null,
            reviewVersion: g.reviewVersion,
            expiresAt: readDates(form).expiresAt,
            reason: form.get("reason"),
            reviewAt: readDates(form).reviewAt,
            scopes: form.getAll("scope"),
          });
        }}
      >
        <div className={styles.grid}>
          <label className="field">
            Decision
            <select value={decision} onChange={(e) => choose(e.target.value)}>
              <option value="revoke">Revoke access</option>
              {started && <option value="retain">Retain access</option>}
              {started && (
                <option value="modify">Reduce duties or shorten access</option>
              )}
            </select>
          </label>
          <label className="field">
            Review reason
            <select required name="reason" defaultValue="">
              <option value="">Select a reason</option>
              {reviewReasons.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          {decision === "modify" && (
            <label className="field">
              Earlier expiration (local time)
              <DateInput withTime name="until" />
            </label>
          )}
          {decision !== "revoke" && (
            <label className="field">
              Next review (local time)
              <DateInput
                name="review"
                withTime
                placeholder="90 days if still active"
              />
            </label>
          )}
        </div>
        {decision === "modify" && (
          <fieldset>
            <legend>Responsibilities to keep</legend>
            {g.scopes.map((s) => (
              <label className="checkline" key={s}>
                <input type="checkbox" name="scope" defaultChecked value={s} />
                {s}
              </label>
            ))}
          </fieldset>
        )}
        {decision !== "retain" && g.kind === "Management" && (
          <p>
            Changing management ends existing staff duties for this classroom.
          </p>
        )}
        <button className="btn secondary small" disabled={busy}>
          Record decision
        </button>
      </form>
    </details>
  );
}
function Duty({
  accountId,
  d,
  busy,
  save,
}: {
  d: TeachingView;
  accountId: string;
  busy: boolean;
  save: Save;
}) {
  const w = d.work;
  const notes=useTabDraft<Record<string,Record<string,string>>>("delegated:"+d.id+":"+d.roomId);
  function fields(id:string) {
    return (event:FormEvent<HTMLFormElement>)=>{
      const data=new FormData(event.currentTarget);
      const drafts=notes.read()??{};
      drafts[id]=Object.fromEntries(Array.from(data.entries()).map(([k,v])=>[k,String(v)]));
      notes.write(drafts);
    };
  }
  function clear(id:string){
    const drafts=notes.read()??{};
    delete drafts[id]; notes.write(drafts);
  }
  const act = (action: string, extra = {}) =>
    save({
      action,
      roomId: d.roomId,
      grantId: d.id,
      expectedRevision: w?.revision,
      ...extra,
    });
  return (
    <details className={styles.block}>
      <summary>
        {d.name} · {d.instructor} · {d.scopes.join(", ")}
      </summary>
      <p>{timing(d)}</p>
      {d.scopes.map((scope) => (
        <p key={scope}>{teachingActions[scope]}</p>
      ))}
      <div className={styles.row}>
        {!d.accepted && (
          <button
            className="btn primary small"
            disabled={busy}
            onClick={() => void act("accept")}
          >
            Accept teaching duties
          </button>
        )}
        <button
          className="btn secondary small"
          disabled={busy}
          onClick={() => {
            if (confirm("End these teaching duties?")) void act("decline");
          }}
        >
          {d.accepted ? "Leave teaching duties" : "Decline teaching duties"}
        </button>
      </div>
      {d.accepted && !w && (
        <p>Accepted. Access begins at the scheduled start.</p>
      )}
      {w && (
        <div key={w.revision}>
          {w.posts && (
            <form
              onChange={fields("post")}
              onSubmit={(e) => {
                const f = values(e);
                void act("post", {
                  title: f.get("title"),
                  body: f.get("body"),
                }).then(ok=>{if(ok)clear("post")});
              }}
            >
              <h4>Class announcements</h4>
              {w.posts.map((p, i) => (
                <p key={i}>
                  <strong>{p.title}</strong> · {p.body}
                </p>
              ))}
              <label className="field">
                Announcement title
                <input name="title" defaultValue={notes.read()?.post?.title} required minLength={3} maxLength={100} />
              </label>
              <label className="field">
                Message to the class
                <textarea name="body" defaultValue={notes.read()?.post?.body} required minLength={4} maxLength={1500} />
              </label>
              <button className="btn primary small" disabled={busy}>
                Publish announcement
              </button>
            </form>
          )}
          {w.members && (
            <form
              onSubmit={(e) => {
                const f = values(e);
                void act("mark", {
                  studentId: f.get("member"),
                  date: f.get("day"),
                  status: f.get("status"),reason:f.get("reason"),
                });
              }}
            >
              <h4>Attendance</h4>
              <div className={styles.grid}>
                <label className="field">
                  Enrolled learner
                  <select name="member" required>
                    {w.members.map((m) => (
                      <option value={m.id} key={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">Correction reason<input name="reason" maxLength={300}/></label>
                <label className="field">
                  Class date
                  {d.expiresAt===undefined?<DateField />:<input readOnly name="day" value={new Date().toISOString().slice(0,10)}/>}
                </label>
                <label className="field">
                  Mark
                  <select name="status">
                    {ATTENDANCE_STATUSES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                disabled={busy || !w.members.length}
                className="btn primary small"
              >
                Save attendance
              </button>
              <details>
                <summary>Previous marks</summary>
                {w.marks?.map((m) => (
                  <p key={m.studentId + m.date}>
                    {w.members?.find((s) => s.id === m.studentId)?.name} ·{" "}
                    {m.date} · {m.status}
                  </p>
                ))}
              </details>
            </form>
          )}
          {w.submissions && (
            <>
              <TeachingEvidence audience="grader" roomId={d.roomId} accountId={accountId}/>
              <h4>Rubric grading</h4>
              {!w.submissions.length && <p>No submissions yet.</p>}
              {w.submissions.map((s) => (
                <details key={s.id}>
                  <summary>
                    {s.studentName} · {s.title} · {s.correct}/{s.total}
                  </summary>
                  {s.answers.map((a, i) => (
                    <p key={i}>
                      {a.prompt}
                      <br />
                      <strong>{a.answer}</strong>
                    </p>
                  ))}
                  <form
                    onChange={fields(s.id)}
                    onSubmit={(e) => {
                      const f = values(e);
                      void act("grade", {
                        submissionId: s.id,
                        expectedRubricRevision: f.get("base") || null,
                        comment: f.get("comment"),
                        scores: Object.fromEntries(
                          RUBRIC_CRITERIA.map((k) => [k, Number(f.get(k))]),
                        ),
                      }).then(ok=>{if(ok)clear(s.id)});
                    }}
                  >
                    <input type="hidden" name="base" defaultValue={notes.read()?.[s.id]?.base??s.teacherRubric?.revision??""}/>
                    {notes.read()?.[s.id] && notes.read()?.[s.id]?.base!==(s.teacherRubric?.revision??"") &&
                      <p role="alert">The saved grade changed. Copy your draft before reloading.
                        <button type="button" className="btn secondary" onClick={()=>{clear(s.id);location.reload()}}>Discard draft and reload</button>
                      </p>}
                    <div className={styles.grid}>
                      {RUBRIC_CRITERIA.map((k) => (
                        <label className="field" key={k}>
                          {k} (0–4)
                          <input
                            type="number"
                            min="0"
                            max="4"
                            name={k}
                            required
                            defaultValue={notes.read()?.[s.id]?.[k]??s.teacherRubric?.scores[k]}
                          />
                        </label>
                      ))}
                    </div>
                    <label className="field">
                      Rubric comments
                      <textarea
                        name="comment"
                        maxLength={600}
                        defaultValue={notes.read()?.[s.id]?.comment??s.teacherRubric?.comment}
                      />
                    </label>
                    <button className="btn primary small" disabled={busy}>
                      Save rubric
                    </button>
                  </form>
                </details>
              ))}
            </>
          )}
        </div>
      )}
    </details>
  );
}
function DateField() {
  const [date, change] = useState(dateToday);
  return <DateInput name="day" required value={date} onChange={change} />;
}
export function PermissionPanel({
  accountId,
  center = false,
}: {
  accountId: string;
  center?: boolean;
}) {
  const { value, error, busy, update } = useScopedResource<PermissionsView>(
    accountId,
    "/api/permissions",
  );
  const now = useDeadlines(
    value?.serverTime,
    [...(value?.incoming ?? []), ...(value?.issued ?? [])],
    update,
    value?.incoming.some((g) => !!g.work),
  );
  useEffect(() => {
    const reload = () => void update();
    window.addEventListener("sat-permissions-changed", reload);
    return () => window.removeEventListener("sat-permissions-changed", reload);
  }, [update]);
  const [message, setMessage] = useState("");
  const [formKey, reset] = useState(0);
  const save: Save = async (input) => {
    setMessage("");
    const ok = await update(input);
    if (ok) {
      setMessage("Change saved.");
      if ("action" in input && input.action === "review")
        window.dispatchEvent(new Event("sat-review-saved"));
    }
    return ok;
  };
  const issued =
    value?.issued.filter((g) => !g.expiresAt || g.expiresAt > now) ?? [];
  const due = issued.filter((g) => g.remindedAt && g.remindedAt === g.reviewAt);
  return (
    <section
      className={"card " + styles.panel}
      aria-label="Classroom permissions"
    >
      <h3>
        {center
          ? "Staff permission reviews"
          : "Teaching duties & permission reviews"}
      </h3>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <p role="status">{!value ? "Checking permissions…" : message}</p>
      )}
      <button
        type="button"
        className="btn secondary small"
        disabled={busy}
        onClick={() => void update()}
      >
        Reload permissions
      </button>
      {!!due.length && (
        <p className={styles.note} role="status">
          {due.length}{" "}
          {due.length === 1 ? "permission needs" : "permissions need"} review.
          Open the marked records below.
        </p>
      )}
      <p className="muted">
        Reviews appear seven days in advance, or on activation for shorter
        assignments.
      </p>
      {issued.map((g) => (
        <Review
          grant={g}
          key={g.id + String(g.reviewVersion)}
          save={save}
          busy={busy}
          now={now}
        />
      ))}
      {value && !issued.length && <p>No permissions to review.</p>}
      {!center && value && (
        <>
          {value.incoming
            .filter((d) => !d.expiresAt || d.expiresAt > now)
            .map((d) => (
              <Duty accountId={accountId} key={d.id} d={d} busy={busy} save={save} />
            ))}
          <details className={styles.block}>
            <summary>Invite an instructor</summary>
            <p>
              Grant only the selected duties in one classroom. The instructor
              can accept in Center Invitations. A replacement invitation ends
              the old grant.
            </p>
            {!value.rooms.length ? (
              <p>Create a classroom first.</p>
            ) : (
              <form
                key={formKey}
                onSubmit={async (e) => {
                  const form = e.currentTarget;
                  const data = values(e),
                    scopes = data.getAll(
                      "scope",
                    ) as (typeof teachingScopes)[number][];
                  const room = value.rooms.find(
                    (r) => r.id === data.get("room"),
                  );
                  if (!room || !scopes.length) {
                    setMessage("Choose a classroom and at least one duty.");
                    return;
                  }
                  const dates = readDates(data);
                  const email = String(data.get("email"));
                  if (
                    !confirm(
                      [
                        email + " · " + room.name,
                        ...scopes.map((s) => teachingActions[s]),
                        timing(dates),
                        "No exports, private messages or other classrooms. Send invitation?",
                      ].join("\n"),
                    )
                  )
                    return;
                  if (
                    await save({
                      action: "invite",
                      roomId: room.id,
                      expectedRevision: room.revision,
                      scopes,
                      email,
                      ...dates,
                    })
                  )
                    reset((k) => k + 1);
                }}
              >
                <div className={styles.grid}>
                  <label className="field">
                    Your classroom
                    <select name="room" required>
                      {value.rooms.map((r) => (
                        <option value={r.id} key={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Instructor email
                    <input type="email" required name="email" maxLength={180} />
                  </label>
                </div>
                <fieldset>
                  <legend>Teaching responsibilities</legend>
                  {teachingScopes.map((k) => (
                    <label className="checkline" key={k}>
                      <input name="scope" type="checkbox" value={k} />
                      {k} · {teachingActions[k]}
                    </label>
                  ))}
                </fieldset>
                <GrantDates />
                <button className="btn primary small" disabled={busy}>
                  Preview invitation
                </button>
              </form>
            )}
          </details>
        </>
      )}
    </section>
  );
}
