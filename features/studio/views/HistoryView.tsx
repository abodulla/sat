"use client";

import { useStudentTrendWidth } from "./useStudentTrendWidth";
import { useMemo, useState } from "react";
import {
  ArrowRight, BookOpen, Calculator, ChevronDown, FileCheck2, Plus,
  Target, TrendingUp, Trophy, ChartNoAxesCombined,
} from "lucide-react";
import { Empty } from "@/components/ui/StudioUI";
import { TestsTable } from "@/features/studio/Charts";
import { displayDate } from "@/lib/client/format";
import { formatMinutes, sumScore, validScore, type TestRecord } from "@/lib/core";
import { studentAnalytics } from "@/lib/domain/student-analytics";
import type { StudioViewProps } from "../useStudioController";

type ChartMode = "total" | "sections";
type ChartRange = "all" | "5" | "10";
const signed = (value: number) => value > 0 ? "+" + value : String(value);
const shortDate = (value: string) => displayDate(value).replace(/, \d{4}$/, "");
const rwColor = "var(--appearance-chart-rw, var(--analytics-violet))";
const mathColor = "var(--appearance-chart-math, var(--analytics-teal))";
const totalColor = "var(--appearance-chart-total, var(--v2-accent))";

function ScoreTrend({ records, target, mode, ai }: {
  records: TestRecord[]; target: number; mode: ChartMode; ai: boolean;
}) {
  const { ref, width: W } = useStudentTrendWidth(ai, 680);
  const H = 260, left = 49, right = W - 29, top = 22, bottom = 222;
  const min = mode === "total" ? 400 : 200;
  const max = mode === "total" ? 1600 : 800;
  const x = (index: number) => records.length === 1
    ? (left + right) / 2 : left + index * (right - left) / (records.length - 1);
  const y = (value: number) => bottom - (value - min) / (max - min) * (bottom - top);
  const series = mode === "total"
    ? [{ key: "total", label: "Total", color: totalColor, values: records.map(sumScore) }]
    : [
      { key: "reading", label: "Reading & Writing", color: rwColor, values: records.map(t => t.rw) },
      { key: "math", label: "Math", color: mathColor, values: records.map(t => t.math) },
    ];
  const ticks = mode === "total" ? [400, 700, 1000, 1300, 1600] : [200, 350, 500, 650, 800];
  const labelIndexes = Array.from(new Set(W < 360
    ? [0, records.length - 1]
    : [0, Math.floor((records.length - 1) / 2), records.length - 1]));
  return <div className="analytics-trend" ref={ref}>
    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 18px", marginBottom: 8 }}>
      {series.map(s => <span data-series={s.key} key={s.label} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
        <span aria-hidden="true" style={{ width: 11, height: 11, borderRadius: 3, background: s.color }} />{s.label}
      </span>)}
      {mode === "total" && <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--v2-muted)" }}>
        <span aria-hidden="true" style={{ width: 15, borderTop: "2px dashed var(--analytics-amber)" }} />Target {target}
      </span>}
    </div>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={mode === "total" ? "Recorded total SAT scores and target, ordered by test date" : "Recorded Reading and Writing and Math scores, ordered by test date"}>
      {ticks.map(tick => <g key={tick}>
        <line className="analytics-trend__grid" x1={left} x2={right} y1={y(tick)} y2={y(tick)} />
        <text x={left - 9} y={y(tick) + 4} textAnchor="end">{tick}</text>
      </g>)}
      {mode === "total" && target >= min && target <= max &&
        <line x1={left} x2={right} y1={y(target)} y2={y(target)} stroke="var(--analytics-amber)" strokeWidth="1.5" strokeDasharray="6 5" />}
      {series.map(s => <g data-series={s.key} key={s.label + ":" + records.map(t => t.id).join(",") + ":" + s.values.join(",")}>
        {records.length > 1 && <>
          {mode === "total" && <path className="analytics-trend__area" d={`M ${x(0)} ${bottom} L ${s.values.map((value, i) => x(i) + " " + y(value)).join(" L ")} L ${x(records.length - 1)} ${bottom} Z`} />}
          <polyline className="analytics-trend__line sat-chart-draw" pathLength="100" style={{ stroke: s.color }}
            points={s.values.map((value, i) => x(i) + "," + y(value)).join(" ")} />
        </>}
        {s.values.map((value, i) => <circle key={records[i].id} className="analytics-trend__point sat-chart-point"
          style={{ fill: s.color, animationDelay: Math.min(i * 55, 500) + "ms" }}
          cx={x(i)} cy={y(value)} r={records.length > 20 ? 3 : 4.5}>
          <title>{displayDate(records[i].date)} · {s.label}: {value}</title>
        </circle>)}
      </g>)}
      {labelIndexes.map(i => <text key={i} x={x(i)} y={H - 12} textAnchor={records.length === 1 ? "middle" : i === 0 ? "start" : i === records.length - 1 ? "end" : "middle"}>{shortDate(records[i].date)}</text>)}
    </svg>
    <p className="analytics-note">Each point is one recorded test, spaced by attempt.</p>
    <details className="analytics-trend__data">
      <summary>View chart data <ChevronDown size={15} aria-hidden="true" /></summary>
      <div className="table-wrapper" role="region" aria-label="Score chart data" tabIndex={0}>
        <table className="data-table">
          <thead><tr><th>Date</th><th>R&W</th><th>Math</th><th>Total</th></tr></thead>
          <tbody>{[...records].reverse().map(t => <tr key={t.id}><td>{displayDate(t.date)}</td><td>{t.rw}</td><td>{t.math}</td><td><strong>{sumScore(t)}</strong></td></tr>)}</tbody>
        </table>
      </div>
    </details>
  </div>;
}

function GoalRing({ score, target }: { score: number | null; target: number }) {
  const ratio = score === null ? 0 : Math.max(0, Math.min(100, 100 * score / target));
  return <svg className="analytics-donut" viewBox="0 0 180 180" role="img"
    aria-label={score === null ? "No recorded score for target comparison" : `${score} of ${target} target points`}>
    <circle cx="90" cy="90" r="69" fill="none" stroke="var(--student-track, var(--v2-border))" strokeWidth="13" />
    {score !== null && <circle key={score + ":" + target} cx="90" cy="90" r="69" fill="none"
      className="analytics-donut__arc sat-chart-arc" strokeWidth="13" strokeLinecap="round"
      pathLength="100" strokeDasharray={ratio + " 100"} transform="rotate(-90 90 90)" />}
    <text className="analytics-donut__number" x="90" y="89" textAnchor="middle">{score ?? "—"}</text>
    <text className="analytics-donut__label" x="90" y="110" textAnchor="middle">of {target} target</text>
  </svg>;
}

export function HistoryView({
  workspaceExperience, navigate, setHistoryFilter, historyFilter, data, tests, deleteTest, openReview,
}: Pick<StudioViewProps, "workspaceExperience" | "navigate" | "setHistoryFilter" | "historyFilter" | "data" | "tests" | "deleteTest" | "openReview">) {
  const [mode, setMode] = useState<ChartMode>("total");
  const [range, setRange] = useState<ChartRange>("all");
  const records = useMemo(() => tests.filter(t =>
    validScore(t.rw) && validScore(t.math) && Number.isFinite(Date.parse(t.date))
  ), [tests]);
  const sessions = useMemo(() => studentAnalytics(data).sessions.slice().reverse(), [data]);
  const latest = records.at(-1);
  const first = records[0];
  const previous = records.at(-2);
  const current = latest ? sumScore(latest) : null;
  const best = records.reduce<TestRecord | undefined>((best, t) => !best || sumScore(t) >= sumScore(best) ? t : best, undefined);
  const change = latest && previous ? sumScore(latest) - sumScore(previous) : null;
  const improvement = latest && first && records.length > 1 ? sumScore(latest) - sumScore(first) : null;
  const remaining = current === null ? null : Math.max(0, data.target - current);
  const shown = range === "all" ? records : records.slice(-Number(range));
  const practiceById = useMemo(() => new Map(data.practices.map(p => [p.id, p])), [data.practices]);
  const metrics = [
    { label: "Latest SAT score", value: current ?? "—", detail: change === null ? latest ? displayDate(latest.date) : "No score recorded" : signed(change) + " pts vs. previous test", Icon: ChartNoAxesCombined, tone: "teal" },
    { label: "Personal best", value: best ? sumScore(best) : "—", detail: best ? displayDate(best.date) : "Record your first score", Icon: Trophy, tone: "amber" },
    { label: "Change since first test", value: improvement === null ? "—" : signed(improvement), detail: records.length > 1 ? "First to latest recorded test" : "Requires two recorded scores", Icon: TrendingUp, tone: "violet" },
    { label: "Points to target", value: remaining ?? "—", detail: remaining === 0 ? "Target achieved" : "Goal: " + data.target, Icon: Target, tone: "teal" },
  ];
  return <div className="student-analytics score-progress">
    <header className="analytics-header">
      <div><h2>Score progress</h2><p>Track your SAT scores, compare both sections and see how close you are to your goal.</p></div>
      <button type="button" className="btn primary" onClick={() => navigate("add-test")}><Plus size={17} /> Log a score</button>
    </header>
    <section className="analytics-metrics" aria-label="Score summary">
      {metrics.map(({ label, value, detail, Icon, tone }) => <article className="card analytics-metric" data-tone={tone} key={label}>
        <span className="analytics-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></span>
        <div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
      </article>)}
    </section>
    <div className="analytics-chart-grid">
      <section className="card analytics-card" aria-label="SAT score trend">
        <div className="analytics-card-heading"><span className="analytics-icon"><TrendingUp size={21} aria-hidden="true" /></span>
          <div><h3>Score trajectory</h3><p>Student-entered scores only · {records.length} recorded {records.length === 1 ? "test" : "tests"}</p></div>
        </div>
        {records.length ? <>
          <div className="analytics-controls">
            <div className="analytics-segment" role="group" aria-label="Score series">
              {([["total", "Total"], ["sections", "Sections"]] as const).map(([id, label]) =>
                <button type="button" key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>{label}</button>)}
            </div>
            <label className="analytics-source"><span>Tests</span><span><select aria-label="Chart test range" value={range} onChange={event => setRange(event.target.value as ChartRange)}>
              <option value="all">All tests</option><option value="5">Last 5 tests</option><option value="10">Last 10 tests</option>
            </select><ChevronDown size={15} aria-hidden="true" /></span></label>
          </div>
          <ScoreTrend ai={workspaceExperience === "ai"} records={shown} target={data.target} mode={mode} />
        </> : <div className="analytics-chart-empty"><TrendingUp size={32} aria-hidden="true" /><p>Log a scored SAT or Bluebook practice test to start your score history.</p>
          <button type="button" className="btn secondary" onClick={() => navigate("add-test")}>Record first score <ArrowRight size={15} /></button>
        </div>}
      </section>
      <section className="card analytics-card" aria-label="SAT target progress">
        <div className="analytics-card-heading"><span className="analytics-icon"><Target size={21} aria-hidden="true" /></span><div><h3>Your SAT goal</h3><p>Latest reported score compared with your target</p></div></div>
        <div style={{ display: "grid", justifyItems: "center", gap: 10 }}>
          <GoalRing score={current} target={data.target} />
          <strong style={{ fontSize: 17, textAlign: "center" }}>{remaining === null ? "Start with a baseline" : remaining === 0 ? "Target reached!" : remaining + " points to go"}</strong>
          <p className="analytics-note" style={{ textAlign: "center" }}>{current === null ? "Record your first SAT score to track your goal." : "Based on your latest recorded test, not a predicted score."}</p>
        </div>
        <button type="button" className="btn secondary analytics-wide" onClick={() => navigate("settings")}>Edit target <ArrowRight size={15} aria-hidden="true" /></button>
      </section>
    </div>
    <section className="card analytics-card" aria-label="Section score comparison">
      <div className="analytics-card-heading"><span className="analytics-icon"><BookOpen size={21} aria-hidden="true" /></span><div><h3>Section breakdown</h3><p>Latest Reading & Writing and Math scores out of 800</p></div></div>
      <div className="analytics-subjects">
        {([{ key: "rw", label: "Reading & Writing", Icon: BookOpen }, { key: "math", label: "Math", Icon: Calculator }] as const).map(({ key, label, Icon }) => {
          const score = latest?.[key];
          const delta = latest && previous ? latest[key] - previous[key] : null;
          const high = records.length ? records.reduce((max, t) => Math.max(max, t[key]), 200) : null;
          return <article className="analytics-subject" data-subject={key} key={key}>
            <div><span className="analytics-icon"><Icon size={21} aria-hidden="true" /></span><h4>{label}</h4><strong>{score ?? "—"}</strong></div>
            <progress max={800} value={score ?? 0} aria-label={label + " score out of 800"} />
            <p>{delta === null ? "No previous score to compare" : signed(delta) + " pts vs. previous test"} · Best: {high ?? "—"}</p>
          </article>;
        })}
      </div>
      <p className="analytics-note">Scaled section scores range from 200 to 800. Section bests may come from different tests; the personal best above uses one actual test.</p>
    </section>
    <section className="card analytics-card" aria-label="Score and activity history">
      <div className="analytics-card-heading"><span className="analytics-icon"><FileCheck2 size={21} aria-hidden="true" /></span><div><h3>Result history</h3><p>Recorded score reports and completed learning activity</p></div></div>
      <div className="analytics-segment" role="group" aria-label="History filter">
        {([["all", "All activity"], ["tests", "Score reports"], ["practice", "Practice & exams"]] as const).map(([id, label]) =>
          <button type="button" key={id} aria-pressed={historyFilter === id} onClick={() => setHistoryFilter(id)}>{label}</button>)}
      </div>
      {historyFilter !== "practice" && <div>
        <div className="card-title"><h3>Recorded SAT tests</h3><span className="tag">{tests.length} TESTS</span></div>
        <TestsTable tests={[...tests].reverse()} onDelete={deleteTest} />
      </div>}
      {historyFilter !== "tests" && <div>
        <div className="card-title"><h3>Completed practice & exams</h3><span className="tag">{sessions.length} SESSIONS</span></div>
        <p className="analytics-note" style={{ marginBottom: 12 }}>Raw question results are not scaled SAT scores and do not affect your score trajectory.</p>
        {sessions.length === 0 ? <Empty title="No completed sessions yet" detail="Complete practice questions or an SAT exam to see your results here." /> :
          <div className="table-wrapper" role="region" aria-label="Practice and exam results" tabIndex={0}><table className="data-table">
            <thead><tr><th>Date</th><th>Activity</th><th>Correct</th><th>Accuracy</th><th>Duration</th><th>Review</th></tr></thead>
            <tbody>{sessions.map(session => {
              const practice = session.source === "practice" ? practiceById.get(session.id) : undefined;
              return <tr key={session.source + ":" + session.id} data-practice-id={practice?.id}>
                <td>{displayDate(session.date)}</td><td><strong>{session.source === "sat-exam" ? "SAT exam" : practice?.kind === "diagnostic" ? "SAT diagnostic" : practice?.category ?? "Practice"}</strong></td>
                <td>{session.correct} / {session.total}</td><td>{Math.round(100 * session.correct / session.total)}%</td><td>{formatMinutes(session.seconds)}</td>
                <td>{session.source === "sat-exam" ? <button type="button" className="btn ghost small" onClick={() => navigate("exams")}>Exam history <ArrowRight size={14} /></button> :
                  <button type="button" className="btn ghost small" disabled={!practice?.review?.length} onClick={() => { if (practice) openReview(practice); }}>Answers &amp; replay <ArrowRight size={14} /></button>}</td>
              </tr>;
            })}</tbody>
          </table></div>}
      </div>}
    </section>
    <p className="analytics-note">Scores are based on your recorded test reports. Use <button type="button" className="btn ghost small" onClick={() => navigate("insights")}>Analytics <ArrowRight size={14} /></button> for detailed question-level performance.</p>
  </div>;
}
