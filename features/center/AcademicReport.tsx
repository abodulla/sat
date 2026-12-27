"use client";
import { useEffect, useRef, useState } from "react";
import type { AcademicReport } from "@/lib/domain/center-academic";
import type { summary } from "@/lib/domain/course-feedback";
import type { MeetingGroup } from "@/lib/server/center-academic";
import { request } from "@/lib/client/api";
import { fileDownload } from "@/lib/client/download";
import { useScopedResource } from "../connections/useScopedResource";
import { Form, Text } from "../classrooms/LessonDesk";
import { CenterAssistant } from "./CenterAssistant";
import { ReviewMeetings } from "./ReviewMeetings";
import styles from "./AcademicReport.module.css";

type Model = MeetingGroup & {
  revision: string;
  report: AcademicReport;
  forms: ReturnType<typeof summary>[];
};
function ratio(n?: number | null, d?: number | null) {
  return n != null && d
    ? n + " / " + d + " (" + Math.round((n * 100) / d) + "%)"
    : "Unavailable";
}
function Results({
  r,
  title,
}: {
  r: AcademicReport["current"];
  title: string;
}) {
  const f = r.followUp,
    p = r.performance,
    a = r.attendance;
  return (
    <section className={styles.period}>
      <h4>{title}</h4>
      <p>
        {r.from} – {r.to} UTC
      </p>
      <dl>
        {Object.entries({
          Assignments: r.assignments,
          "Submitted assignments": r.submissions,
          Participation: ratio(r.participants, r.population),
          Completion: ratio(r.completed, r.assigned),
          "Released points": ratio(p?.earned, p?.possible),
          "Instructor responses": ratio(r.responses, r.released),
          "Attendance marks": a.recorded,
          "Present / late": a.present + " / " + a.late,
          "Absent / excused": a.absent + " / " + a.excused,
          "Corrective lessons completed": ratio(f?.completed, f?.assigned),
          "Original answers now correct": f?.corrected ?? "Unavailable",
          "Fresh independent checks": ratio(
            f?.checks?.correct,
            f?.checks?.total,
          ),
          "Delayed checks": ratio(f?.delayed?.correct, f?.delayed?.total),
          "Standard mastery": ratio(f?.standard?.verified, f?.standard?.total),
          "Advanced mastery": ratio(f?.advanced?.verified, f?.advanced?.total),
        }).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <h5>Sections and skills</h5>
      {!r.breakdown.length && <p>No eligible breakdown yet.</p>}
      {r.breakdown.map((g) => (
        <p key={g.label}>
          {g.label} · {g.learners} learners · {ratio(g.correct, g.total)} ·{" "}
          {g.total - g.correct} missed
          <meter
            aria-label={g.label + " accuracy"}
            min={0}
            max={g.total}
            value={g.correct}
          />
        </p>
      ))}
    </section>
  );
}
const endpoint = "/api/center/academic";
const day = (millis: number) => new Date(millis).toISOString().slice(0, 10);
export function AcademicReportPanel({
  account,
  branchId,
  classroomId,
}: {
  account: string;
  branchId: string;
  classroomId: string;
}) {
  const [dates, setDates] = useState(() => ({
    from: day(Date.now() - 29 * 86400000),
    to: day(Date.now()),
  }));
  const scope = { classroomId, branchId, ...dates };
  const url = endpoint + "?" + new URLSearchParams(scope);
  const {
    value: v,
    busy,
    update,
    error,
  } = useScopedResource<Model>(account, url);
  const [downloading, setDownload] = useState(false),
    [notice, tell] = useState("");
  const seq = useRef(0);
  useEffect(
    () => () => {
      seq.current++;
    },
    [url, account],
  );
  async function download() {
    if (!v || downloading) return;
    const token = ++seq.current;
    setDownload(true);
    tell("");
    try {
      const { csv } = await request<{ csv: string }>(
        endpoint,
        "POST",
        { ...scope, action: "export", revision: v.revision },
        { accountId: account },
      );
      const latest = await request<Model>(url, "GET", undefined, {
        accountId: account,
      });
      if (token !== seq.current || document.hidden) return;
      if (latest.revision !== v.revision)
        throw Error("Results changed. Refresh before downloading.");
      fileDownload("sat-academic-report.csv", csv, "text/csv;charset=utf-8");
      tell("Academic report downloaded.");
    } catch (e) {
      if (token === seq.current) {
        tell((e as Error).message);
        void update();
      }
    } finally {
      if (token === seq.current) setDownload(false);
    }
  }
  const run = async (input: Record<string, unknown>) => {
    tell("");
    if (await update({ ...scope, ...input }))
      tell("Classroom records updated.");
  };
  const forecast = v?.report.forecast;
  return (
    <section
      className={"card lesson-desk " + styles.panel}
      aria-label="Academic classroom report"
    >
      <h3>Academic follow-up</h3>
      <fieldset disabled={busy || downloading}>
        <Form
          action="period"
          label="Compare periods"
          run={(data) => {
            tell("");
            setDates({ from: String(data.from), to: String(data.to) });
          }}
        >
          <Text name="from" type="day" label="From (UTC)" />
          <Text name="to" type="day" label="Through (UTC)" />
        </Form>
        <button type="button" className="btn ghost" onClick={() => update()}>
          Refresh report
        </button>
        {notice && <p role="status">{notice}</p>}
        {error ? (
          <p role="alert">{error}</p>
        ) : !v ? (
          <p role="status">Checking classroom access…</p>
        ) : (
          <>
            <h4>
              {v.report.classroom} · {v.report.branch ?? "No branch assigned"} ·{" "}
              {v.report.current.students} currently enrolled
            </h4>
            <p>
              Each period includes assignments published in that window.
              A submission counts once per learner and assignment. Groups
              with fewer than three learners have limited results.
            </p>
            <div className={styles.periods}>
              <Results title="Selected period" r={v.report.current} />
              <Results title="Previous period" r={v.report.previous} />
            </div>
            <details>
              <summary>How to read these results</summary>
              <p>Participation counts learners who started or submitted work.
                Completion counts finished assignments per eligible learner.
                Attendance uses the date marked. Missing marks are never absences.</p>
              <p>Unavailable means there is too little shared evidence.
                Responses count released submissions with feedback or a rubric.
                Mastery measures verified lessons separately from homework grades.
                Guesses and assisted checks do not count. Delayed checks require at least 48 hours.</p>
            </details>
            <button className="btn secondary" type="button" onClick={download}>
              Download academic CSV
            </button>
            <CenterAssistant key={v.revision} account={account} scope={scope}/>
            <article>
              <h4>Group demand forecast</h4>
              {forecast ? (
                <>
                  <strong>
                    {forecast.lower} – {forecast.upper} seats
                  </strong>
                  <p>
                    {forecast.confirmed} enrolled now · {forecast.waiting}{" "}
                    distinct waiting requests, {forecast.requestedInPeriod} from
                    the selected period.
                  </p>
                  <p>
                    {forecast.capacity === null
                      ? "No explicit group capacity. Unmet demand is unknown."
                      : forecast.capacity +
                        " seats available in total · up to " +
                        forecast.unmet +
                        " additional seats needed."}
                  </p>
                  <p>
                    Assumes current learners stay and none to all waiting
                    learners join. Each person counts once in this course.
                    Cancellations and new demand can change the range. No seats
                    are reserved.
                  </p>
                </>
              ) : (
                <p>Enrollment access is needed to estimate demand.</p>
              )}
            </article>
            <details>
              <summary>Anonymous course feedback</summary>
              <p>
                Open one survey after a course period ends. Only current
                learners enrolled by its end can respond. Results are final
                after closing and need three responses. Suggestions need three
                votes.
              </p>
              {!v.forms.some((s) => !s.closed) && (
                <Form
                  run={run}
                  action="survey"
                  label="Open survey"
                  confirm="Invite eligible learners for the selected report period?"
                />
              )}
              {v.forms.map((s) => (
                <article key={s.id}>
                  <strong>
                    {s.from} – {s.to}
                  </strong>
                  {!s.closed ? (
                    <Form
                      action="close"
                      run={run}
                      values={{ survey: s.id }}
                      label="Close survey"
                      confirm="Close permanently and release eligible group results?"
                    />
                  ) : s.results ? (
                    <p>
                      {s.results.count} responses · Lesson clarity{" "}
                      {s.results.clarity}/5 · Pace {s.results.pacing}/5 ·{" "}
                      {s.results.suggestions.join(", ") ||
                        "No shared suggestion"}
                    </p>
                  ) : (
                    <p>Insufficient responses. Results remain private.</p>
                  )}
                </article>
              ))}
            </details>
            <details>
              <summary>Academic review meetings</summary>
              {!v.owners.length ? (
                <p>
                  Ask the instructor to approve scheduling for this classroom.
                </p>
              ) : (
                <>
                  <p>
                    Meet online with {v.teacher} for 30 minutes about the
                    selected period. No room is booked. Keep outcomes and tasks
                    about the group. Leave out personal details.
                  </p>
                  <Form
                    run={run}
                    action="schedule"
                    values={{ revision: v.revision }}
                    label="Schedule review"
                    confirm="Add this review to the instructor and center calendars?"
                  >
                    <Text
                      name="start"
                      label="Meeting starts (local time)"
                      type="moment"
                    />
                  </Form>
                  <ReviewMeetings group={v} admin run={run} />
                </>
              )}
            </details>
          </>
        )}
      </fieldset>
    </section>
  );
}
