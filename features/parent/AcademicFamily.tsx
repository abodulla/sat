"use client";
import { useEffect, useRef, useState } from "react";
import { useScopedResource } from "../connections/useScopedResource";
import { familyViewCurrent } from "../connections/useConsentLinks";
import type { ConsentLink } from "../connections/types";
import { displayDateTime } from "@/lib/client/format";
import { request } from "@/lib/client/api";
import { fileDownload } from "@/lib/client/download";
import {
  fraction,
  milestoneText,
  sectionName,
  type FamilyResults,
} from "@/lib/domain/family-results";
import styles from "./AcademicFamily.module.css";

type Props = { accountId: string; link: ConsentLink; student?: boolean };
type Monthly = {
  report?: string;
  version?: string;
  local?: boolean;
  status: string;
  history?: { at: number; status: string }[];
};
const currentMonth = () => new Date().toISOString().slice(0, 7);

const months = Array.from({ length: 12 }, (_, i) =>
  new Date(Date.UTC(2000, i, 1)).toLocaleDateString("en-US", {
    month: "long",
    timeZone: "UTC",
  }),
);
function Period({
  value,
  select,
  allowAll = false,
}: {
  value: string;
  select: (v: string) => void;
  allowAll?: boolean;
}) {
  const now = currentMonth();
  const year = (value || now).slice(0, 4);
  const label = allowAll ? "Evidence" : "Report";
  const change = (next: string) => select(next > now ? now : next);
  return (
    <div className={styles.row}>
      <label className="field">
        {label} month (UTC)
        <select
          value={value.slice(5)}
          onChange={(e) =>
            change(e.target.value ? year + "-" + e.target.value : "")
          }
        >
          {allowAll && <option value="">All months</option>}
          {months.map((name, i) => {
            const month = String(i + 1).padStart(2, "0");
            return (
              <option
                key={name}
                value={month}
                disabled={year + "-" + month > now}
              >
                {name}
              </option>
            );
          })}
        </select>
      </label>
      <label className="field">
        {label} year
        <select
          value={year}
          onChange={(e) =>
            change(e.target.value + "-" + (value.slice(5) || "01"))
          }
        >
          {Array.from({ length: Number(now.slice(0, 4)) - 1999 }, (_, i) => (
            <option key={i}>{Number(now.slice(0, 4)) - i}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function FamilyResultsPanel({ accountId, link }: Props) {
  const [month, setMonth] = useState("");
  const [section, setSection] = useState<"rw" | "math" | "both">("both");
  const query = new URLSearchParams({
    learner: link.id,
    consent: link.updatedAt!,
    month,
  });
  const { value, error, update } = useScopedResource<{ report: FamilyResults }>(
    accountId,
    "/api/family-results?" + query,
  );
  const report = value?.report;
  return (
    <section
      aria-label="Shared academic evidence"
      className={"card family-insight " + styles.panel}
    >
      <h3>Results and milestones</h3>
      <div className={styles.row}>
        <Period value={month} select={setMonth} allowAll />
        <button className="btn secondary small" onClick={() => void update()}>
          Refresh evidence
        </button>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !report ? (
        <p role="status">Checking shared results…</p>
      ) : (
        <>
          {report.estimates && (
            <>
              <h4>Practice estimates</h4>
              <p>
                Each range estimates accuracy on similar practice questions.
                A wider range means more uncertainty. These percentages do not
                predict SAT scores.
              </p>
              <details>
                <summary>Which answers count?</summary>
                <p>Each section needs at least eight fresh, independent answers.
                  Repeats, hints, guesses and flagged answers are excluded.
                  The range is a 95% Wilson confidence interval.</p>
              </details>
              <label className="field">
                Practice section
                <select
                  value={section}
                  onChange={(e) => setSection(e.target.value as typeof section)}
                >
                  <option value="both">Both sections</option>
                  <option value="rw">Reading and Writing</option>
                  <option value="math">Math</option>
                </select>
              </label>
              <div className={styles.grid}>
                {report.estimates
                  .filter((e) => section === "both" || section === e.section)
                  .map((e) => (
                    <div key={e.section}>
                      <strong>{sectionName[e.section]}</strong>
                      <p>
                        {fraction(e)} ·{" "}
                        {e.interval
                          ? e.interval.low +
                            "–" +
                            e.interval.high +
                            "% estimated accuracy"
                          : "At least eight independent answers needed"}
                      </p>
                      <div aria-hidden="true" className={styles.track}>
                        {e.interval && (
                          <span
                            style={{
                              left: e.interval.low + "%",
                              width: e.interval.high - e.interval.low + "%",
                            }}
                          />
                        )}
                        {e.total > 0 && (
                          <b
                            style={{ left: (e.correct * 100) / e.total + "%" }}
                          />
                        )}
                      </div>
                      <div aria-hidden="true" className={styles.scale}>
                        <span>0%</span>
                        <span>50%</span>
                        <span>100%</span>
                      </div>
                    </div>
                  ))}
              </div>
              {report.history ? (
                <details>
                  <summary>
                    Compare graded sessions ({report.history.length})
                  </summary>
                  <p>
                    All graded answers, including skips, count toward accuracy.
                    Some older records lack a section breakdown. Compare like
                    formats and sample sizes.
                  </p>
                  {report.history
                    .slice()
                    .reverse()
                    .map((s, i) => {
                      const counts =
                        section === "both" ? s : s.subjects[section];
                      return (
                        <p key={i}>
                          <strong>
                            {s.date.slice(0, 10)} ·{" "}
                            {s.source === "practice" ? "Practice" : "Mock exam"}
                          </strong>{" "}
                          · {fraction(counts)}
                          {counts.total > 0 && (
                            <progress
                              aria-hidden="true"
                              value={counts.correct}
                              max={counts.total}
                            />
                          )}
                        </p>
                      );
                    })}
                  {!report.history.length && (
                    <p>No graded sessions in this period.</p>
                  )}
                </details>
              ) : (
                <p>Dated practice sessions require activity sharing.</p>
              )}
              <details>
                <summary>Entered SAT results ({report.scores?.length})</summary>
                <p>
                  Recorded by the learner. Compare results from the same source.
                </p>
                {report.scores?.map((s, i) => (
                  <p key={i}>
                    <strong>
                      {s.date} · {s.source}
                    </strong>{" "}
                    · {s.math + s.rw} total · Reading and Writing {s.rw} · Math{" "}
                    {s.math}
                  </p>
                ))}
                {!report.scores?.length && (
                  <p>No scores entered for this period.</p>
                )}
              </details>
            </>
          )}
          {report.assignments && (
            <details>
              <summary>
                Shared classroom work ({report.assignments.length})
              </summary>
              {report.assignments.map((a, i) => (
                <p key={i}>
                  <strong>
                    {a.roomName} · {a.title}
                  </strong>{" "}
                  · {a.status}{" "}
                  {a.submittedAt
                    ? "· Submitted " + a.submittedAt.slice(0, 10)
                    : a.dueAt
                      ? "· Due " + a.dueAt.slice(0, 10)
                      : ""}{" "}
                  ·{" "}
                  {a.correct != null && a.total
                    ? fraction({ correct: a.correct, total: a.total })
                    : "No shared grade"}
                </p>
              ))}
              {!report.assignments.length && (
                <p>No assignments submitted or due in this period.</p>
              )}
            </details>
          )}
          <h4>Improvement milestones</h4>
          {report.milestones ? (
            <>
              <p>
                Fresh checks measure progress after a corrective lesson.
                Standard mastery requires two correct independent checks and
                advanced mastery requires five. Both require a successful
                delayed check at least 48 hours after the first success.
                Follow-up work never changes the homework grade.
              </p>
              {report.milestones.map((m, i) => (
                <div className={styles.paper} key={i}>
                  {milestoneText(m)}
                </div>
              ))}
              {!report.milestones.length && (
                <p>No eligible lesson or independent check in this period.</p>
              )}
            </>
          ) : (
            <p>
              Lesson milestones require shared scores, activity and assignments,
              plus access to mastery tools.
            </p>
          )}
        </>
      )}
    </section>
  );
}

export function MonthlyReports(props: Props) {
  const [opened, setOpened] = useState(false);
  const [month, setMonth] = useState(currentMonth);
  return (
    <details
      className={styles.panel}
      onToggle={(e) => setOpened(e.currentTarget.open)}
    >
      <summary>Monthly reports</summary>
      {opened && <Period value={month} select={setMonth} />}
      {opened && month ? (
        <Monthly key={month} {...props} month={month} />
      ) : (
        <p>Select a month to review.</p>
      )}
    </details>
  );
}

function Monthly({
  accountId,
  student,
  link,
  month,
}: Props & { month: string }) {
  const query = new URLSearchParams({
    learner: student ? accountId : link.id,
    guardian: student ? link.id : accountId,
    consent: link.updatedAt!,
    month,
  });
  const url = "/api/monthly-reports?" + query;
  const { value, error, update, busy } = useScopedResource<Monthly>(
    accountId,
    url,
  );
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const act = (action: string) => {
    if (
      window.confirm(
        "Confirm " + action + " for " + link.email + " for " + month + "?",
      )
    )
      void update({ action, version: value?.version });
  };
  async function download() {
    setProblem("");
    setSaving(true);
    try {
      const fresh = await request<Monthly>(
        url,
        "POST",
        { action: "download", version: value?.version },
        { accountId },
      );
      if (
        !fresh.report ||
        fresh.version !== value?.version ||
        !(await familyViewCurrent([link], accountId))
      )
        throw Error("Sharing changed. Refresh before downloading.");
      if (live.current)
        fileDownload(
          "SAT-Studio-" + month + ".txt",
          fresh.report,
          "text/plain;charset=utf-8",
        );
    } catch (e) {
      if (live.current) {
        setProblem((e as Error).message);
        void update();
      }
    } finally {
      if (live.current) setSaving(false);
    }
  }
  return (
    <>
      <button
        disabled={busy}
        className="btn secondary small"
        onClick={() => void update()}
      >
        Refresh report
      </button>
      {error ? (
        <p role="alert">{error}</p>
      ) : !value ? (
        <p role="status">Preparing report…</p>
      ) : value.status === "unavailable" ? (
        <p role="status">No approved report delivered for this month. Check the month and learner.
          Reports require the student’s approval for this recipient. Delivery is limited to local testing.</p>
      ) : (
        <>
          <p role="status">Report status · {value.status}</p>
          {student && (
            <p>
              Review the exact text below. Changes to sharing, results or
              recipient details require fresh approval.{" "}
              {value.local
                ? "Delivery adds one copy to the parent’s local inbox. No email is sent."
                : "Delivery is available only in isolated local testing."}
            </p>
          )}
          <div className={styles.paper}>{value.report}</div>
          {student && value.status !== "delivered" && (
            <div className={styles.row}>
              {value.status !== "approved" && (
                <button
                  disabled={busy}
                  className="btn primary small"
                  onClick={() => act("approve")}
                >
                  Approve this version
                </button>
              )}
              {value.status !== "rejected" && (
                <button
                  disabled={busy}
                  className="btn secondary small"
                  onClick={() => act("reject")}
                >
                  Reject report
                </button>
              )}
              {value.status === "approved" && value.local && (
                <button
                  disabled={busy}
                  className="btn primary small"
                  onClick={() => act("deliver")}
                >
                  Deliver to local inbox
                </button>
              )}
            </div>
          )}
          {student && !!value.history?.length && (
            <details>
              <summary>Report history</summary>
              {value.history.map((e, i) => (
                <p key={i}>
                  {displayDateTime(e.at)} · {e.status}
                </p>
              ))}
            </details>
          )}
          {!student && value.status === "delivered" && (
            <button
              className="btn secondary small"
              disabled={saving}
              onClick={() => void download()}
            >
              Download approved report
            </button>
          )}
          {problem && <p role="alert">{problem}</p>}
        </>
      )}
    </>
  );
}
