"use client";
import { useState } from "react";
import type { MeetingGroup } from "@/lib/server/center-academic";
import { useScopedResource } from "../connections/useScopedResource";
import { Form, Pick, Text, when } from "../classrooms/LessonDesk";
type Run = (i: Record<string, unknown>) => void;
export function ReviewMeetings({
  group,
  run,
  admin,
}: {
  group: MeetingGroup;
  run: Run;
  admin: boolean;
}) {
  return (
    <>
      {group.meetings.map((m) => {
        const values = {
          classroomId: group.classroomId,
          meeting: m.id,
          revision: m.revision,
        };
        const owner = (
          <Pick name="owner" label="Responsible staff" items={group.owners} />
        );
        return (
          <article key={m.id}>
            <h4>
              {group.classroom} · {when(new Date(m.start).toISOString())}
            </h4>
            <p>
              Online with {group.teacher} · 30 minutes · Whole class · Report
              for {m.from} – {m.to} UTC
            </p>
            {m.history.length > 0 && (
              <ol>
                {m.history.map((h, i) => (
                  <li key={i}>
                    {when(new Date(h.at).toISOString())} · {h.by} · {h.text}
                  </li>
                ))}
              </ol>
            )}
            <div key={m.revision}>
              {m.canDiscuss &&
                (m.start <= Date.now() ? (
                  <Form
                    run={run}
                    action="discuss"
                    values={values}
                    label="Record outcome"
                    confirm="Save this discussion outcome to the meeting history?"
                  >
                    <Text name="note" label="Discussion outcome" max={500} />
                  </Form>
                ) : (
                  <p>Record discussion outcomes once the meeting begins.</p>
                ))}
              {admin && (
                <Form
                  run={run}
                  action="task"
                  values={values}
                  label="Assign follow-up"
                  confirm="Share this task with the selected staff member?"
                >
                  <Text name="task" label="Follow-up task" max={240} />
                  {owner}
                  <Text name="due" type="day" label="Due date (UTC)" />
                </Form>
              )}
              {m.tasks.map((t) => (
                <section key={t.id}>
                  <p>
                    <strong>{t.result ? "Completed" : "Pending"}</strong> ·{" "}
                    {t.task} · {t.owner}
                    {!t.current && " (access ended)"} · Due {t.due}
                  </p>
                  {t.result ? (
                    <p>Result · {t.result}</p>
                  ) : (
                    <>
                      {admin && (
                        <Form
                          run={run}
                          action="reassign"
                          values={{ ...values, item: t.id }}
                          label="Change owner"
                          confirm="Transfer this task to the selected owner?"
                        >
                          {owner}
                        </Form>
                      )}
                      {t.canFinish && (
                        <Form
                          run={run}
                          action="complete"
                          values={{ ...values, item: t.id }}
                          label="Complete task"
                          confirm="Save this result and close the task?"
                        >
                          <Text
                            name="result"
                            label="Follow-up result"
                            max={500}
                          />
                        </Form>
                      )}
                    </>
                  )}
                </section>
              ))}
            </div>
          </article>
        );
      })}
    </>
  );
}
function Calendar({ account, admin }: { account: string; admin: boolean }) {
  const { value, busy, update, error } = useScopedResource<{
    groups: MeetingGroup[];
  }>(account, "/api/center/academic?calendar=1");
  return (
    <fieldset disabled={busy}>
      <button type="button" className="btn ghost" onClick={() => update()}>
        Refresh reviews
      </button>
      {error ? (
        <p role="alert">{error}</p>
      ) : !value ? (
        <p role="status">Checking your current assignments…</p>
      ) : value.groups.length ? (
        value.groups.map((g) => (
          <ReviewMeetings
            key={g.classroomId}
            group={g}
            admin={admin}
            run={(input) => void update(input)}
          />
        ))
      ) : (
        <p>
          No academic reviews are currently assigned.
          {admin && " Schedule one from a classroom in Reports."}
        </p>
      )}
    </fieldset>
  );
}
export function ReviewCalendar({
  account,
  admin,
}: {
  account: string;
  admin: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="card lesson-desk"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>Academic review meetings and follow-up</summary>
      {open && <Calendar account={account} admin={admin} />}
    </details>
  );
}
