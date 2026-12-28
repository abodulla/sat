"use client";
import { memo } from "react";
import { Empty, buttonIcon } from "@/components/ui/StudioUI";
import { displayDate } from "@/lib/client/format";
import type { TestRecord } from "@/lib/core";
import { RW_CATEGORIES, sumScore } from "@/lib/core";
import { ArrowRight, Trash2, ChevronDown } from "lucide-react";
export function TestsTable({
  tests,
  onDelete,
  compact,
}: {
  tests: TestRecord[];
  onDelete?: (id: string) => void;
  compact?: boolean;
}) {
  if (!tests.length)
    return (
      <Empty
        title="No tests recorded"
        detail="Your results appear here after you log a practice test."
      />
    );
  return (
    <div className="table-wrapper" role="region" aria-label="Recorded scores" tabIndex={0}>
      <table className="data-table" aria-label="Recorded SAT results">
        <thead>
          <tr>
            <th>Date</th>
            <th>Reading & Writing</th>
            <th>Math</th>
            <th>Total</th>
            {!compact && <th>Source</th>}
            {onDelete && <th>Action</th>}
          </tr>
        </thead>
        <tbody>
          {tests.map((t) => (
            <tr key={t.id}>
              <td>{displayDate(t.date)}</td>
              <td>{t.rw}</td>
              <td>{t.math}</td>
              <td>
                <strong>{sumScore(t)}</strong>
              </td>
              {!compact && (
                <td>
                  <span className="pill">{t.source}</span>
                </td>
              )}
              {onDelete && (
                <td>
                  <button
                    className="text-btn danger"
                    aria-label={`Delete test from ${displayDate(t.date)}`}
                    onClick={() => onDelete(t.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function ScoreChart({
  tests,
  onAdd,
}: {
  tests: TestRecord[];
  onAdd: () => void;
}) {
  if (!tests.length)
    return (
      <div style={{ minHeight: 240 }}>
        <Empty
          title="Your graph starts with one test"
          detail="Log a Reading & Writing and Math score to see your progress over time."
        />
        <div style={{ textAlign: "center" }}>
          <button className="btn ghost small" onClick={onAdd}>
            Log first test {buttonIcon(ArrowRight)}
          </button>
        </div>
      </div>
    );
  return <RecordedScoreChart tests={tests} />;
}

// The empty state needs the current navigation callback. The populated chart
// only depends on the records, even as the shell changes theme or drawer state.
const RecordedScoreChart = memo(function RecordedScoreChart({ tests }: { tests: TestRecord[] }) {
  const dates = tests.map(test => displayDate(test.date));
  const w = 700,
    h = 278,
    axisL = 50,
    axisR = 18,
    top = 18,
    bottom = 36,
    plotW = w - axisL - axisR,
    plotH = h - top - bottom,
    min = 200,
    max = 1600;
  const x = (i: number) =>
    axisL + (tests.length === 1 ? plotW / 2 : (i / (tests.length - 1)) * plotW);
  const y = (n: number) => top + plotH - ((n - min) / (max - min)) * plotH;
  const series = [
    {key: "total", name: "Total", values: tests.map(sumScore), color: "var(--appearance-chart-total, var(--v2-accent))"},
    {key: "reading", name: "Reading & Writing", values: tests.map(test => test.rw), color: "var(--appearance-chart-rw, var(--score-reading))"},
    {key: "math", name: "Math", values: tests.map(test => test.math), color: "var(--appearance-chart-math, var(--score-math))"},
  ];
  const latest = tests.at(-1)!;
  const draw = ({key, name, values: vals, color}: typeof series[number]) => (
    <g data-series={key} key={color+":"+vals.join(",")}>
      <polyline
        className="sat-chart-draw"
        pathLength="100"
        fill="none"
        stroke={color}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={vals.map((n, i) => `${x(i)},${y(n)}`).join(" ")}
      />
      {vals.map((n, i) => (
        <circle
          key={i}
          className="sat-chart-point"
          style={{animationDelay:Math.min(i*55,500)+"ms"}}
          cx={x(i)}
          cy={y(n)}
          r="4.5"
          fill={color}
          stroke="var(--v2-surface)"
          strokeWidth="2"
        >
          <title>
            {name} · {n} points on {dates[i]}
          </title>
        </circle>
      ))}
    </g>
  );
  return (
    <div className="chart-box score-chart">
      <svg
        className="chart-svg"
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label={`Score progression over ${tests.length} recorded tests. Latest on ${dates.at(-1)}, ${sumScore(latest)} total, ${latest.rw} Reading and Writing and ${latest.math} Math.`}
      >
        {[400, 800, 1200, 1600].map((n) => (
          <g key={n}>
            <line
              x1={axisL}
              y1={y(n)}
              x2={w - axisR}
              y2={y(n)}
              stroke="var(--v2-border)"
              strokeDasharray="4 5"
            />
            <text
              x={axisL - 10}
              y={y(n) + 4}
              textAnchor="end"
              className="graph-label"
            >
              {n}
            </text>
          </g>
        ))}
        {series.map(draw)}
        {[...new Set([0, Math.floor((tests.length-1)/2), tests.length-1])].map(i => (
          <text key={tests[i].id} x={x(i)} y={h-9}
            textAnchor={tests.length === 1 ? "middle" : !i ? "start" : i === tests.length-1 ? "end" : "middle"}
            className="graph-label">
            {dates[i].replace(/, \d{4}/, "")}
          </text>
        ))}
      </svg>
      <div className="score-chart__key">
        {series.map(({key, name, color, values}) => <span data-series={key} key={name}>
          <i aria-hidden="true" style={{background:color}} />{name} <strong>{values.at(-1)}</strong>
        </span>)}
      </div>
      <details>
        <summary>View score data <ChevronDown size={16} aria-hidden /></summary>
        <TestsTable tests={[...tests].reverse()} compact />
      </details>
    </div>
  );
});
export function MistakeChart({
  totals,
}: {
  totals: Record<string, { wrong: number; seen: number; right: number }>;
}) {
  const entries = RW_CATEGORIES.map((c) => ({
      name: c,
      wrong: totals[c]?.wrong ?? 0,
    })),
    max = Math.max(1, ...entries.map((e) => e.wrong));
  if (entries.every((e) => e.wrong === 0))
    return (
      <div style={{ minHeight: 246 }}>
        <Empty
          title="No mistake patterns yet"
          detail="Log category mistakes or complete a practice session to reveal your focus areas."
        />
      </div>
    );
  return (
    <div style={{ padding: "12px 0 10px" }}>
      {entries.map(({ name, wrong }) => (
        <div key={name} style={{ marginBottom: 19 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 10,
              marginBottom: 8,
              fontSize: 12,
            }}
          >
            <span>{name}</span>
            <strong>{wrong} mistakes</strong>
          </div>
          <div
            className="goalbar"
            style={{ height: 9, margin: 0, background: "var(--v2-border)" }}
          >
            <span
              style={{
                width: `${(100 * wrong) / max}%`,
                background: wrong === max ? "var(--v2-accent)" : "var(--v2-muted)",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
