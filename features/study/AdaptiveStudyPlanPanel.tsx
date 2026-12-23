"use client";

import { DateInput } from "@/components/molecules/DateInput";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, BookOpen, CalendarClock, CalendarDays, Check, CheckCircle2, ClipboardList, Clock3, Loader2, Target } from "lucide-react";
import { request } from "@/lib/client/api";
import type { EntitlementDecision, EntitlementSnapshot } from "@/lib/domain/entitlements";
import { diagnosticHighlights, latestDiagnostic } from "@/lib/domain/diagnostic";
import { displayDate } from "@/lib/client/format";
import type { Data } from "@/lib/core";
import { localDateKey, normalizeStudyPreferences, studyPreferences } from "@/lib/domain/study";
import {
  applyStudyPlan, proposeStudyPlan, studyPlanChanges, studyPlanIsApplied,
  studyPlanSourceRevision, type StudyPlanProposal,
} from "@/lib/domain/study-planning";
import type { useStudyCommitments } from "./useStudyCommitments";
import type { OpenStudyClassroom } from "./CourseworkList";
import styles from "./AdaptiveStudyPlanPanel.module.css";

type Props = {
  accountId: string | null;
  access?: EntitlementDecision;
  data: Data;
  coursework: ReturnType<typeof useStudyCommitments>;
  cloudConflict: string | null;
  evidenceLoading: boolean;
  evidenceError: string | null;
  onChange: (update: (previous: Data) => Data) => void;
  onToast: (message: string, error?: boolean) => void;
  onOpenClassroom: OpenStudyClassroom;
  onOpenCalendar?: () => void;
};

type Stage = "setup" | "review" | "done";
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const stages = [
  { id: "setup", label: "Availability", detail: "Set your study time" },
  { id: "review", label: "Preview plan", detail: "Review your schedule" },
  { id: "done", label: "Scheduled", detail: "Apply to your planner" },
] as const;
const presets = [30, 60, 90, 120, 180, 240];
const duration = (minutes: number) => minutes >= 60
  ? Math.floor(minutes / 60) + "h" + (minutes % 60 ? " " + minutes % 60 + "m" : "")
  : minutes + "m";
const dateAt = (date: string) => new Date(date + "T12:00:00");
const sumDays = (proposal: StudyPlanProposal, key: "available" | "reserved" | "proposed") =>
  proposal.days.reduce((sum, day) => sum + day[key], 0);

function BudgetBar({ available, reserved, proposed }: StudyPlanProposal["days"][number]) {
  const scale = Math.max(1, available, reserved + proposed);
  return <div className={styles.budgetTrack} role="img"
    aria-label={reserved + " minutes committed, " + proposed + " minutes proposed, " + Math.max(0, available - reserved - proposed) + " minutes free"}>
    <span className={styles.committed} style={{ width: 100 * reserved / scale + "%" }} />
    <span className={styles.proposed} style={{ width: 100 * proposed / scale + "%" }} />
  </div>;
}

export function AdaptiveStudyPlanPanel({
  accountId, access, data, coursework, cloudConflict, evidenceLoading, evidenceError,
  onChange, onToast, onOpenClassroom, onOpenCalendar,
}: Props) {
  const preferences = studyPreferences(data);
  const diagnostic = latestDiagnostic(data.practices);
  const review = diagnostic && diagnosticHighlights(diagnostic).review;
  const [minutes, setMinutes] = useState(preferences.weekdayMinutes.map(String));
  const [invalidDate, setInvalidDate] = useState(false);
  const [targetDate, setTargetDate] = useState(preferences.targetDate ?? "");
  const [stage, setStage] = useState<Stage>("setup");
  const [proposal, setProposal] = useState<StudyPlanProposal | null>(null);
  const [selectedDay, setSelectedDay] = useState("");
  const [pendingApply, setPendingApply] = useState<StudyPlanProposal | null>(null);
  const [applied, setApplied] = useState<StudyPlanProposal | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dataRef = useRef(data);
  const previousMinutes = useRef(preferences.weekdayMinutes.map(value => value || 60));
  const stageHeading = useRef<HTMLHeadingElement>(null);
  const stageChanged = useRef(false);
  dataRef.current = data;
  const savedAvailability = preferences.weekdayMinutes.join(",");
  const unsavedPreferences = minutes.some((value, index) =>
    value.trim() === "" || Number(value) !== preferences.weekdayMinutes[index])
    || targetDate !== (preferences.targetDate ?? "");

  useEffect(() => {
    setMinutes(savedAvailability.split(","));
    setTargetDate(data.studyPreferences?.targetDate ?? "");
  }, [savedAvailability, data.studyPreferences?.targetDate]);

  useEffect(() => {
    if (stageChanged.current) stageHeading.current?.focus({ preventScroll: true });
  }, [stage]);

  const today = localDateKey();
  const validDraft = minutes.every(value => value.trim() !== "" && Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 240);
  const weeklyBudget = validDraft ? minutes.reduce((sum, value) => sum + Number(value), 0) : null;
  const studyDays = validDraft ? minutes.filter(value => Number(value) > 0).length : null;
  const sourceRevision = studyPlanSourceRevision(data, coursework.items, today);
  const stale = Boolean(proposal && proposal.sourceRevision !== sourceRevision);
  const changes = proposal ? studyPlanChanges(data, proposal) : null;
  const alreadyApplied = Boolean(proposal && studyPlanIsApplied(data, proposal));
  const waiting = busy || Boolean(pendingApply);
  const locked = waiting || Boolean(cloudConflict);
  const previewBlocked = locked || !access?.allowed || evidenceLoading || Boolean(evidenceError) || coursework.loading;
  const applyBlocked = previewBlocked || Boolean(coursework.error) || unsavedPreferences || stale || alreadyApplied;

  function moveTo(next: Stage) {
    stageChanged.current = true;
    setStage(next);
  }

  useEffect(() => {
    if (!pendingApply) return;
    if (studyPlanIsApplied(data, pendingApply)) {
      setApplied(pendingApply);
      setPendingApply(null);
      setProposal(null);
      moveTo("done");
      onToast("Study plan applied. Your workspace save status shows when the changes are synchronized.");
    } else {
      setPendingApply(null);
      setError("Your study data changed while the plan was being applied. Preview it again before continuing.");
    }
  }, [data, pendingApply, sourceRevision, onToast]);

  function readDraft() {
    const value = normalizeStudyPreferences({
      weekdayMinutes: minutes.map(value => value.trim() === "" ? Number.NaN : Number(value)),
      ...(targetDate ? { targetDate } : {}),
    });
    if (!value) {
      setError("Choose 0–240 whole minutes for each day and a valid target date.");
      return null;
    }
    if (value.targetDate && value.targetDate < localDateKey()) {
      setError("Choose today or a future target date.");
      return null;
    }
    return value;
  }

  function saveAvailability() {
    if (locked) return;
    setError("");
    const value = readDraft();
    if (!value) return;
    onChange(previous => ({ ...previous, studyPreferences: value }));
    onToast("Study availability saved in your workspace. Account save pending.");
  }

  // Recheck before suggesting or applying a schedule. The revisioned
  // workspace write independently authorizes and meters new generated tasks.
  async function checkPlanningAccess() {
    if (!accountId) throw Error("Sign in to generate a study plan.");
    const result = await request<EntitlementSnapshot>(
      "/api/account/entitlements", "GET", undefined, { accountId, timeoutMs: 12000 },
    );
    if (!result.features["study.adaptive"].allowed)
      throw Error("Adaptive planning is unavailable. Check My Plan or add tasks manually.");
  }

  async function generatePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (previewBlocked) return;
    setError("");
    const value = readDraft();
    if (!value) return;
    setBusy(true);
    try {
      // Generate against the approved draft and the latest available evidence.
      // Save the preference separately; no task is changed by previewing.
      const commitments = await coursework.reload();
      await checkPlanningAccess();
      const next = proposeStudyPlan({ ...dataRef.current, studyPreferences: value }, commitments, localDateKey());
      onChange(previous => ({ ...previous, studyPreferences: value }));
      setProposal(next);
      setSelectedDay(next.tasks[0]?.scheduledFor ?? next.days[0]?.date ?? "");
      setApplied(null);
      moveTo("review");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not prepare a study plan.");
    } finally {
      setBusy(false);
    }
  }

  async function applyProposal() {
    if (!proposal || applyBlocked) return;
    const approved = proposal;
    setBusy(true);
    setError("");
    try {
      const commitments = await coursework.reload();
      await checkPlanningAccess();
      const day = localDateKey();
      const now = new Date().toISOString();
      applyStudyPlan(dataRef.current, approved, commitments, day, now);
      onChange(previous => {
        try {
          // Preserve archived exam evidence for the revision check; only task
          // changes are written back into the bounded workspace cache.
          const currentEvidence = { ...dataRef.current, ...previous, mockExams: dataRef.current.mockExams };
          const updated = applyStudyPlan(currentEvidence, approved, commitments, day, now);
          return { ...previous, tasks: updated.tasks };
        } catch {
          return previous;
        }
      });
      setPendingApply(approved);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not apply the study plan.");
    } finally {
      setBusy(false);
    }
  }

  function setDayMinutes(index: number, value: string) {
    const number = Number(value);
    if (value.trim() && Number.isInteger(number) && number > 0 && number <= 240) previousMinutes.current[index] = number;
    setMinutes(previous => previous.map((item, at) => at === index ? value : item));
  }

  function editAvailability() {
    setError("");
    setProposal(null);
    moveTo("setup");
  }

  const activeIndex = stages.findIndex(item => item.id === stage);
  const activeDay = proposal?.days.find(day => day.date === selectedDay) ?? proposal?.days[0];
  const activeTasks = proposal?.tasks.filter(task => task.scheduledFor === activeDay?.date) ?? [];

  return <section className={`card analytics-card student-adaptive-planner ${styles.planner}`} aria-label="Adaptive study planner">
    <header className={styles.heading}>
      <div className={styles.heading} style={{ justifyContent: "flex-start", flexWrap: "nowrap" }}>
        <span className={styles.icon}><CalendarClock size={23} aria-hidden="true" /></span>
        <div><h3>Adaptive study plan</h3><p>Build a personal seven-day SAT schedule around your real commitments.</p></div>
      </div>
    </header>

    <div className={styles.steps} aria-label="Study plan stages">
      {stages.map((item, index) => <div key={item.id} className={styles.step}
        aria-current={stage === item.id ? "step" : undefined}
        data-active={stage === item.id} data-complete={index < activeIndex}>
        <span className={styles.stepNumber}>{index < activeIndex ? <Check size={15} aria-hidden="true" /> : index + 1}</span>
        <div><strong>{item.label}</strong><small>{item.detail}</small></div>
      </div>)}
    </div>

    {(error || cloudConflict || coursework.error || evidenceLoading || evidenceError || coursework.loading) && <div className={styles.alert}
      data-tone={error || cloudConflict || coursework.error || evidenceError ? "warning" : undefined}
      role={error || cloudConflict || coursework.error || evidenceError ? "alert" : "status"}>
      {error && <p>{error}</p>}
      {cloudConflict && <p>Resolve the workspace sync conflict before saving or applying a plan.</p>}
      {coursework.error && <p>{coursework.error} <button type="button" className="btn ghost small" onClick={coursework.refresh} disabled={waiting || coursework.loading}>Retry coursework</button></p>}
      {coursework.loading && <p>Checking classroom commitments…</p>}
      {(evidenceLoading || evidenceError) && <p>Complete exam history is required to generate or apply a plan. {evidenceError ? "Use the history retry control above." : "Loading your saved results…"}</p>}
    </div>}

    {access && !access.allowed && stage !== "done" && <div className={styles.alert} role="status">
      <p>{access.reason === "usage_limit" ? "You’ve used your adaptive planning allowance." : "Your plan doesn’t include adaptive planning."} You can still save availability and add tasks manually.</p>
      <a href="/?view=billing">Check My Plan</a>
    </div>}

    {stage === "setup" && <form key="setup" className={styles.stage} onSubmit={generatePlan}>
      <div className={styles.sectionTitle}>
        <div><h4 ref={stageHeading} tabIndex={-1}>Set your availability</h4><p className={styles.muted}>Choose your study minutes for each day. Rest days stay free of new practice.</p></div>
      </div>
      {diagnostic && <aside className={styles.alert} aria-label="Latest diagnostic">
        <strong>Latest diagnostic · {diagnostic.correct} of {diagnostic.total} correct</strong>
        {review && <p>Review {review.category} · {review.correct} of {review.total} correct in this sample.</p>}
        {access?.allowed && <p>Check your minutes below. Generate a preview to see how your results and commitments shape the week. Only apply it if the schedule works for you.</p>}
      </aside>}
      <div className={styles.setupGrid}>
        <section className={styles.panel} aria-label="Daily study availability">
          <div className={styles.sectionTitle}><h4>Daily study time</h4><span className={styles.muted}>Minutes per day</span></div>
          <div className={styles.presetRow} role="group" aria-label="Apply the same availability to every day">
            {presets.map(value => <button key={value} className={styles.preset} type="button" disabled={locked}
              aria-pressed={minutes.every(item => item.trim() !== "" && Number(item) === value)}
              onClick={() => {
                previousMinutes.current = weekdays.map(() => value);
                setMinutes(weekdays.map(() => String(value)));
              }}>{duration(value)}</button>)}
          </div>
          <div className={styles.dayList}>
            {weekdays.map((day, index) => {
              const isRest = minutes[index].trim() !== "" && Number(minutes[index]) === 0;
              return <div className={styles.availabilityDay} key={day}>
                <label htmlFor={"adaptive-minutes-" + index}>{day}</label>
                <input type="range" aria-label={day + " " + "study minutes slider"} min={0} max={240} step={1}
                  disabled={locked} value={Math.max(0, Math.min(240, Number(minutes[index]) || 0))}
                  onChange={event => setDayMinutes(index, event.target.value)} />
                <input id={"adaptive-minutes-" + index} type="number" min={0} max={240} step={1} required
                  disabled={locked} value={minutes[index]} onChange={event => setDayMinutes(index, event.target.value)} />
                <button className={styles.rest} type="button" disabled={locked} aria-label={(isRest ? "Restore study time for" : "Set rest day on") + " " + day}
                  aria-pressed={isRest} onClick={() => setDayMinutes(index, isRest ? String(previousMinutes.current[index] || 60) : "0")}>{isRest ? "Resting" : "Rest"}</button>
              </div>;
            })}
          </div>
        </section>
        <aside className={styles.summaryPanel} aria-label="Availability summary">
          <div><p className={styles.muted}>Weekly availability</p><p className={styles.bigValue}>{weeklyBudget === null ? "—" : duration(weeklyBudget)}</p></div>
          <dl className={styles.summaryRows}>
            <div><dt>Study days</dt><dd>{studyDays ?? "—"} / 7</dd></div>
            <div><dt>Rest days</dt><dd>{studyDays === null ? "—" : 7 - studyDays}</dd></div>
            <div><dt>Target score</dt><dd>{data.target}</dd></div>
          </dl>
          <div className={styles.divider} />
          <label className={`field ${styles.targetField}`}><span>Target SAT date (optional)</span>
            <DateInput min={today} max="2200-12-31" disabled={locked} value={targetDate} onChange={setTargetDate} onInvalidChange={setInvalidDate} />
          </label>
          <p className={styles.muted}>The plan will prioritize weaker topics, consider classroom deadlines, and stop before your target exam date.</p>
          <div className={styles.divider} />
          <p className={styles.muted}>{!data.studyPreferences ? "Availability has not been saved yet." : unsavedPreferences ? "You have unsaved availability changes." : "Your availability is saved."}</p>
        </aside>
      </div>
      <footer className={styles.actions}>
        <small className={styles.muted}>Generating a preview saves your availability, but does not schedule tasks.</small>
        <button type="button" className="btn secondary" disabled={locked || invalidDate || !validDraft || (!unsavedPreferences && Boolean(data.studyPreferences))} onClick={saveAvailability}>Save availability</button>
        <button type="submit" className="btn primary" disabled={previewBlocked || !validDraft}>
          {busy ? <><Loader2 size={16} aria-hidden="true" /> Generating…</> : <>Generate my plan <ArrowRight size={16} aria-hidden="true" /></>}
        </button>
      </footer>
    </form>}

    {stage === "review" && proposal && <div key="review" className={styles.stage}>
      <div className={styles.reviewTop}>
        <div><h4 ref={stageHeading} tabIndex={-1}>Your personalized schedule</h4><p className={styles.muted}>{displayDate(proposal.startsOn)} – {displayDate(proposal.days.at(-1)?.date ?? proposal.endsOn)}</p></div>
        <button type="button" className="btn secondary small" disabled={waiting} onClick={editAvailability}><ArrowLeft size={15} aria-hidden="true" /> Edit availability</button>
      </div>
      {(stale || unsavedPreferences) && <div className={styles.alert} data-tone="warning" role="alert">Saved results, commitments, or availability changed. Generate a fresh preview before applying.</div>}
      {proposal.warnings.length > 0 && <div className={styles.alert} data-tone="warning">
        <p><strong>Planning notes</strong></p>
        {proposal.warnings.map(warning => <p key={warning}>{warning}</p>)}
      </div>}
      {proposal.tasks[0] && <section className={styles.alert} aria-label="First proposed activity">
        <strong>Start with {proposal.tasks[0].title} · {displayDate(proposal.tasks[0].scheduledFor)}</strong>
        <p>Choose any day to see why each activity was suggested. Edit availability to adjust your week before you apply it.</p>
      </section>}
      <div className={styles.dayStrip} role="group" aria-label="Choose a day in the proposed study plan">
        {proposal.days.map(day => {
          const taskCount = proposal.tasks.filter(task => task.scheduledFor === day.date).length;
          return <button key={day.date} type="button" className={styles.dayChoice}
            aria-pressed={activeDay?.date === day.date}
            aria-label={displayDate(day.date) + ", " + taskCount + " proposed tasks, " + day.proposed + " proposed minutes"}
            onClick={() => setSelectedDay(day.date)}>
            <small>{dateAt(day.date).toLocaleDateString("en-US", { weekday: "short" })}</small>
            <strong>{dateAt(day.date).getDate()}</strong>
            <span>{taskCount} {taskCount === 1 ? "task" : "tasks"}</span>
            <BudgetBar {...day} />
            <small>{day.proposed} / {day.available} min</small>
          </button>;
        })}
      </div>
      <div className={styles.previewGrid}>
        <section className={styles.dayPanel} aria-label="Selected day's proposed activities">
          <div className={styles.dayHeading}>
            <div><h4>{activeDay ? displayDate(activeDay.date) : "No planning days remaining"}</h4><p className={styles.muted}>{activeTasks.length} proposed activities</p></div>
            {activeDay && <strong>{duration(activeDay.proposed)}</strong>}
          </div>
          {activeDay && <>
            <BudgetBar key={activeDay.date} {...activeDay} />
            <div className={styles.legend}>
              <span><i className={styles.committed} />{activeDay.reserved}m committed</span>
              <span><i className={styles.proposed} />{activeDay.proposed}m proposed</span>
              <span><i className={styles.free} />{Math.max(0, activeDay.available - activeDay.reserved - activeDay.proposed)}m free</span>
            </div>
            {activeDay.reserved + activeDay.proposed > activeDay.available && <p className={styles.muted}>Existing commitments exceed this day's availability.</p>}
          </>}
          <div className={styles.taskList}>
            {activeTasks.length ? activeTasks.map(task => <article className={styles.taskCard} key={task.key}>
              <span className={styles.taskIcon}>{task.kind === "assignment" ? <ClipboardList size={18} aria-hidden="true" /> : <BookOpen size={18} aria-hidden="true" />}</span>
              <div><h5>{task.title}</h5>
                <div className={styles.taskMeta}><span>{task.kind === "assignment" ? "Classroom assignment" : task.category}</span><Clock3 size={13} aria-hidden="true" /><span>{task.estimatedMinutes} min</span></div>
                <p className={styles.taskReason}>{task.reason}</p>
                {task.kind === "assignment" && task.roomId && task.assignmentId && <button type="button" className="btn ghost small" onClick={() => onOpenClassroom(task.roomId!, task.assignmentId, "activities")}>Open source assignment <ArrowRight size={14} aria-hidden="true" /></button>}
              </div>
            </article>) : <p className={styles.muted}>{activeDay?.available === 0 ? "Rest day — no new study tasks proposed." : "No additional activities proposed for this date."}</p>}
          </div>
        </section>
        <aside className={styles.summaryPanel} aria-label="Proposed plan summary">
          <div><p className={styles.muted}>Proposed study time</p><p className={styles.bigValue}>{duration(sumDays(proposal, "proposed"))}</p></div>
          <dl className={styles.summaryRows}>
            <div><dt>Proposed tasks</dt><dd>{proposal.tasks.length}</dd></div>
            <div><dt>Available time</dt><dd>{duration(sumDays(proposal, "available"))}</dd></div>
            <div><dt>Existing commitments</dt><dd>{duration(sumDays(proposal, "reserved"))}</dd></div>
            <div><dt>Practice sessions</dt><dd>{proposal.tasks.filter(task => task.kind === "practice").length}</dd></div>
            <div><dt>Assignment sessions</dt><dd>{proposal.tasks.filter(task => task.kind === "assignment").length}</dd></div>
          </dl>
          <div className={styles.divider} />
          <div className={styles.sectionTitle}><h4><Target size={16} aria-hidden="true" /> SAT goal</h4><strong>{proposal.targetScore}</strong></div>
          <p className={styles.muted}>{proposal.recordedScore === null ? "No recorded SAT score yet. Practice evidence is used where available." : "Latest recorded score: " + proposal.recordedScore + " · " + proposal.scoreGap + " points to target."} No score gain is predicted.</p>
          <div className={styles.divider} />
          <h4 style={{ margin: 0, fontSize: 14 }}>Changes if applied</h4>
          <div className={styles.changeGrid}>
            <div><strong>{changes?.added ?? 0}</strong><small>New</small></div>
            <div><strong>{changes?.updated ?? 0}</strong><small>Replaced</small></div>
            <div><strong>{changes?.removed ?? 0}</strong><small>Removed</small></div>
          </div>
          <p className={styles.muted}>Manual, completed, and manually rescheduled tasks are preserved. Completing a planner task does not submit a classroom assignment.</p>
        </aside>
      </div>
      <details className="analytics-trend__data">
        <summary>View complete weekly schedule</summary>
        <div className="table-wrapper" style={{ marginTop: 10 }}>
          <table className="data-table">
            <thead><tr><th>Day</th><th>Available</th><th>Committed</th><th>Proposed</th><th>Free</th></tr></thead>
            <tbody>{proposal.days.map(day => <tr key={day.date}><td>{displayDate(day.date)}</td><td>{day.available}m</td><td>{day.reserved}m</td><td>{day.proposed}m</td><td>{Math.max(0, day.available - day.reserved - day.proposed)}m</td></tr>)}</tbody>
          </table>
          <table className="data-table" style={{ marginTop: 12 }}>
            <thead><tr><th>Activity</th><th>Date</th><th>Duration</th></tr></thead>
            <tbody>{proposal.tasks.map(task => <tr key={task.key}><td>{task.title}</td><td>{displayDate(task.scheduledFor)}</td><td>{task.estimatedMinutes}m</td></tr>)}</tbody>
          </table>
        </div>
      </details>
      <footer className={styles.actions}>
        <small className={styles.muted}>{access?.usage && !alreadyApplied && `Applying this schedule uses one of your ${access.usage.remaining} remaining adaptive planning uses. `}{alreadyApplied ? "No new schedule changes are needed." : "Review every day before applying. Only unfinished, automatically generated tasks in scope may be replaced."}</small>
        <button type="button" className="btn secondary" disabled={waiting} onClick={editAvailability}>Keep current plan</button>
        <button type="button" className="btn primary" disabled={applyBlocked} onClick={() => void applyProposal()}>
          {waiting ? <><Loader2 size={16} aria-hidden="true" /> Applying…</> : alreadyApplied ? "No changes needed" : <>Apply study plan <Check size={16} aria-hidden="true" /></>}
        </button>
      </footer>
    </div>}

    {stage === "done" && applied && <div key="done" className={styles.stage}>
      <div className={styles.confirmation}>
        <span className={styles.icon}><CheckCircle2 size={27} aria-hidden="true" /></span>
        <h4 ref={stageHeading} tabIndex={-1}>Your study plan is scheduled</h4>
        <p className={styles.muted}>{applied.tasks.length} planned {applied.tasks.length === 1 ? "task" : "tasks"} · {duration(sumDays(applied, "proposed"))} of proposed study time. Your schedule is updated in the workspace; check the save status in the header.</p>
        <div className={styles.actions}>
          <button type="button" className="btn secondary" onClick={editAvailability}>Build another plan</button>
          {onOpenCalendar && <button type="button" className="btn primary" onClick={onOpenCalendar}><CalendarDays size={16} aria-hidden="true" /> Open study calendar</button>}
        </div>
      </div>
    </div>}
  </section>;
}
