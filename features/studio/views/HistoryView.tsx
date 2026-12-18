"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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

function ScoreTrend({ records, target, mode }: {
  records: TestRecord[]; target: number; mode: ChartMode;
}) {
  const { t: ui } = useInterfaceLanguage();
  const W = 680, H = 260, left = 49, right = 651, top = 22, bottom = 222;
  const min = mode === "total" ? 400 : 200;
  const max = mode === "total" ? 1600 : 800;
  const x = (index: number) => records.length === 1
    ? (left + right) / 2 : left + index * (right - left) / (records.length - 1);
  const y = (value: number) => bottom - (value - min) / (max - min) * (bottom - top);
  const series = mode === "total"
    ? [{ label: "Total", color: totalColor, values: records.map(sumScore) }]
    : [
      { label: "Reading & Writing", color: rwColor, values: records.map(t => t.rw) },
      { label: "Math", color: mathColor, values: records.map(t => t.math) },
    ];
  const ticks = mode === "total" ? [400, 700, 1000, 1300, 1600] : [200, 350, 500, 650, 800];
  const labelIndexes = Array.from(new Set([0, Math.floor((records.length - 1) / 2), records.length - 1]));
  return <div className="analytics-trend">
    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 18px", marginBottom: 8 }}>
      {series.map(s => <span key={s.label} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
        <span aria-hidden="true" style={{ width: 11, height: 11, borderRadius: 3, background: s.color }} />{ui(s.label)}
      </span>)}
      {mode === "total" && <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--v2-muted)" }}>
        <span aria-hidden="true" style={{ width: 15, borderTop: "2px dashed var(--analytics-amber)" }} />{ui("Target")} {target}
      </span>}
    </div>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={mode === "total" ? ui("Recorded total SAT scores and target, ordered by test date") : ui("Recorded Reading and Writing and Math scores, ordered by test date")}>
      {ticks.map(tick => <g key={tick}>
        <line className="analytics-trend__grid" x1={left} x2={right} y1={y(tick)} y2={y(tick)} />
        <text x={left - 9} y={y(tick) + 4} textAnchor="end">{tick}</text>
      </g>)}
      {mode === "total" && target >= min && target <= max &&
        <line x1={left} x2={right} y1={y(target)} y2={y(target)} stroke="var(--analytics-amber)" strokeWidth="1.5" strokeDasharray="6 5" />}
      {series.map(s => <g key={s.label + ":" + records.map(t => t.id).join(",") + ":" + s.values.join(",")}>
        {records.length > 1 && <>
          {mode === "total" && <path className="analytics-trend__area" d={`M ${x(0)} ${bottom} L ${s.values.map((value, i) => x(i) + " " + y(value)).join(" L ")} L ${x(records.length - 1)} ${bottom} Z`} />}
          <polyline className="analytics-trend__line sat-chart-draw" pathLength="100" style={{ stroke: s.color }}
            points={s.values.map((value, i) => x(i) + "," + y(value)).join(" ")} />
        </>}
        {s.values.map((value, i) => <circle key={records[i].id} className="analytics-trend__point sat-chart-point"
          style={{ fill: s.color, animationDelay: Math.min(i * 55, 500) + "ms" }}
          cx={x(i)} cy={y(value)} r={records.length > 20 ? 3 : 4.5}>
          <title>{displayDate(records[i].date)} · {ui(s.label)}: {value}</title>
        </circle>)}
      </g>)}
      {labelIndexes.map(i => <text key={i} x={x(i)} y={H - 12} textAnchor={records.length === 1 ? "middle" : i === 0 ? "start" : i === records.length - 1 ? "end" : "middle"}>{shortDate(records[i].date)}</text>)}
    </svg>
    <p className="analytics-note">{ui("Each point is one recorded test, spaced by attempt.")}</p>
    <details className="analytics-trend__data">
      <summary>{ui("View chart data")} <ChevronDown size={15} aria-hidden="true" /></summary>
      <div className="table-wrapper" role="region" aria-label={ui("Score chart data")} tabIndex={0}>
        <table className="data-table">
          <thead><tr><th>{ui("Date")}</th><th>{ui("R&W")}</th><th>{ui("Math")}</th><th>{ui("Total")}</th></tr></thead>
          <tbody>{[...records].reverse().map(t => <tr key={t.id}><td>{displayDate(t.date)}</td><td>{t.rw}</td><td>{t.math}</td><td><strong>{sumScore(t)}</strong></td></tr>)}</tbody>
        </table>
      </div>
    </details>
  </div>;
}

function GoalRing({ score, target }: { score: number | null; target: number }) {
  const { t: ui } = useInterfaceLanguage();
  const ratio = score === null ? 0 : Math.max(0, Math.min(100, 100 * score / target));
  return <svg className="analytics-donut" viewBox="0 0 180 180" role="img"
    aria-label={score === null ? ui("No recorded score for target comparison") : `${score} of ${target} target points`}>
    <circle cx="90" cy="90" r="69" fill="none" stroke="var(--student-track, var(--v2-border))" strokeWidth="13" />
    {score !== null && <circle key={score + ":" + target} cx="90" cy="90" r="69" fill="none"
      className="analytics-donut__arc sat-chart-arc" strokeWidth="13" strokeLinecap="round"
      pathLength="100" strokeDasharray={ratio + " 100"} transform="rotate(-90 90 90)" />}
    <text className="analytics-donut__number" x="90" y="89" textAnchor="middle">{score ?? "—"}</text>
    <text className="analytics-donut__label" x="90" y="110" textAnchor="middle">{ui("of")} {target} {ui("target")}</text>
  </svg>;
}

export function HistoryView({
  navigate, setHistoryFilter, historyFilter, data, tests, deleteTest, openReview,
}: Pick<StudioViewProps, "navigate" | "setHistoryFilter" | "historyFilter" | "data" | "tests" | "deleteTest" | "openReview">) {
  const { t: ui } = useInterfaceLanguage();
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
    { label: "Total improvement", value: improvement === null ? "—" : signed(improvement), detail: records.length > 1 ? "First to latest recorded test" : "Requires two recorded scores", Icon: TrendingUp, tone: "violet" },
    { label: "Points to target", value: remaining ?? "—", detail: remaining === 0 ? "Target achieved" : "Goal: " + data.target, Icon: Target, tone: "teal" },
  ];
  return <div className="student-analytics score-progress">
    <header className="analytics-header">
      <div><h2>{ui("Score progress")}</h2><p>{ui("Track your SAT scores, compare both sections and see how close you are to your goal.")}</p></div>
      <button type="button" className="btn primary" onClick={() => navigate("add-test")}><Plus size={17} /> {ui("Log a score")}</button>
    </header>
    <section className="analytics-metrics" aria-label={ui("Score summary")}>
      {metrics.map(({ label, value, detail, Icon, tone }) => <article className="card analytics-metric" data-tone={tone} key={label}>
        <span className="analytics-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></span>
        <div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
      </article>)}
    </section>
    <div className="analytics-chart-grid">
      <section className="card analytics-card" aria-label={ui("SAT score trend")}>
        <div className="analytics-card-heading"><span className="analytics-icon"><TrendingUp size={21} aria-hidden="true" /></span>
          <div><h3>{ui("Score trajectory")}</h3><p>{ui("Reported scores only ·")} {records.length} {ui("recorded")} {records.length === 1 ? ui("test") : ui("tests")}</p></div>
        </div>
        {records.length ? <>
          <div className="analytics-controls">
            <div className="analytics-segment" role="group" aria-label={ui("Score series")}>
              {([["total", "Total"], ["sections", "Sections"]] as const).map(([id, label]) =>
                <button type="button" key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>{label}</button>)}
            </div>
            <label className="analytics-source"><span>{ui("Tests")}</span><span><select aria-label={ui("Chart test range")} value={range} onChange={event => setRange(event.target.value as ChartRange)}>
              <option value="all">{ui("All tests")}</option><option value="5">{ui("Last 5 tests")}</option><option value="10">{ui("Last 10 tests")}</option>
            </select><ChevronDown size={15} aria-hidden="true" /></span></label>
          </div>
          <ScoreTrend records={shown} target={data.target} mode={mode} />
        </> : <div className="analytics-chart-empty"><TrendingUp size={32} aria-hidden="true" /><p>{ui("Log a scored SAT or Bluebook practice test to start your score history.")}</p>
          <button type="button" className="btn secondary" onClick={() => navigate("add-test")}>{ui("Record first score")} <ArrowRight size={15} /></button>
        </div>}
      </section>
      <section className="card analytics-card" aria-label={ui("SAT target progress")}>
        <div className="analytics-card-heading"><span className="analytics-icon"><Target size={21} aria-hidden="true" /></span><div><h3>{ui("Your SAT goal")}</h3><p>{ui("Latest reported score compared with your target")}</p></div></div>
        <div style={{ display: "grid", justifyItems: "center", gap: 10 }}>
          <GoalRing score={current} target={data.target} />
          <strong style={{ fontSize: 17, textAlign: "center" }}>{remaining === null ? ui("Start with a baseline") : remaining === 0 ? ui("Target reached!") : remaining + " points to go"}</strong>
          <p className="analytics-note" style={{ textAlign: "center" }}>{current === null ? ui("Record your first SAT score to track your goal.") : ui("Based on your latest recorded test, not a predicted score.")}</p>
        </div>
        <button type="button" className="btn secondary analytics-wide" onClick={() => navigate("settings")}>{ui("Edit target")} <ArrowRight size={15} aria-hidden="true" /></button>
      </section>
    </div>
    <section className="card analytics-card" aria-label={ui("Section score comparison")}>
      <div className="analytics-card-heading"><span className="analytics-icon"><BookOpen size={21} aria-hidden="true" /></span><div><h3>{ui("Section breakdown")}</h3><p>{ui("Latest Reading & Writing and Math scores out of 800")}</p></div></div>
      <div className="analytics-subjects">
        {([{ key: "rw", label: "Reading & Writing", Icon: BookOpen }, { key: "math", label: "Math", Icon: Calculator }] as const).map(({ key, label, Icon }) => {
          const score = latest?.[key];
          const delta = latest && previous ? latest[key] - previous[key] : null;
          const high = records.length ? records.reduce((max, t) => Math.max(max, t[key]), 200) : null;
          return <article className="analytics-subject" data-subject={key} key={key}>
            <div><span className="analytics-icon"><Icon size={21} aria-hidden="true" /></span><h4>{label}</h4><strong>{score ?? "—"}</strong></div>
            <progress max={800} value={score ?? 0} aria-label={label + " score out of 800"} />
            <p>{delta === null ? ui("No previous score to compare") : signed(delta) + " pts vs. previous test"} {ui("· Best:")} {high ?? "—"}</p>
          </article>;
        })}
      </div>
      <p className="analytics-note">{ui("Scaled section scores range from 200 to 800. Section bests may come from different tests; the personal best above uses one actual test.")}</p>
    </section>
    <section className="card analytics-card" aria-label={ui("Score and activity history")}>
      <div className="analytics-card-heading"><span className="analytics-icon"><FileCheck2 size={21} aria-hidden="true" /></span><div><h3>{ui("Result history")}</h3><p>{ui("Recorded score reports and completed learning activity")}</p></div></div>
      <div className="analytics-segment" role="group" aria-label={ui("History filter")}>
        {([["all", "All activity"], ["tests", "Score reports"], ["practice", "Practice & exams"]] as const).map(([id, label]) =>
          <button type="button" key={id} aria-pressed={historyFilter === id} onClick={() => setHistoryFilter(id)}>{label}</button>)}
      </div>
      {historyFilter !== "practice" && <div>
        <div className="card-title"><h3>{ui("Recorded SAT tests")}</h3><span className="tag">{tests.length} {ui("TESTS")}</span></div>
        <TestsTable tests={[...tests].reverse()} onDelete={deleteTest} />
      </div>}
      {historyFilter !== "tests" && <div>
        <div className="card-title"><h3>{ui("Completed practice & exams")}</h3><span className="tag">{sessions.length} {ui("SESSIONS")}</span></div>
        <p className="analytics-note" style={{ marginBottom: 12 }}>{ui("Raw question results are not scaled SAT scores and do not affect your score trajectory.")}</p>
        {sessions.length === 0 ? <Empty title={ui("No completed sessions yet")} detail="Complete practice questions or an SAT exam to see your results here." /> :
          <div className="table-wrapper" role="region" aria-label={ui("Practice and exam results")} tabIndex={0}><table className="data-table">
            <thead><tr><th>{ui("Date")}</th><th>{ui("Activity")}</th><th>{ui("Correct")}</th><th>{ui("Accuracy")}</th><th>{ui("Duration")}</th><th>{ui("Review")}</th></tr></thead>
            <tbody>{sessions.map(session => {
              const practice = session.source === "practice" ? practiceById.get(session.id) : undefined;
              return <tr key={session.source + ":" + session.id}>
                <td>{displayDate(session.date)}</td><td><strong>{session.source === "sat-exam" ? ui("SAT exam") : practice?.kind === "diagnostic" ? ui("SAT diagnostic") : practice?.category ?? "Practice"}</strong></td>
                <td>{session.correct} / {session.total}</td><td>{Math.round(100 * session.correct / session.total)}%</td><td>{formatMinutes(session.seconds)}</td>
                <td>{session.source === "sat-exam" ? <button type="button" className="btn ghost small" onClick={() => navigate("exams")}>{ui("Exam history")} <ArrowRight size={14} /></button> :
                  <button type="button" className="btn ghost small" disabled={!practice?.review?.length} onClick={() => { if (practice) openReview(practice); }}>{ui("Answers")} <ArrowRight size={14} /></button>}</td>
              </tr>;
            })}</tbody>
          </table></div>}
      </div>}
    </section>
    <p className="analytics-note">{ui("Scores are based on your recorded test reports. Use")} <button type="button" className="btn ghost small" onClick={() => navigate("insights")}>{ui("Analytics")} <ArrowRight size={14} /></button> {ui("for detailed question-level performance.")}</p>
  </div>;
}
