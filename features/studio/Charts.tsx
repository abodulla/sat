"use client";
import { Empty, buttonIcon } from "@/components/ui/StudioUI";
import { displayDate } from "@/lib/client/format";
import type { TestRecord } from "@/lib/core";
import { RW_CATEGORIES, sumScore } from "@/lib/core";
import { ArrowRight, Trash2 } from "lucide-react";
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
      <table className="data-table">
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
                    aria-label={`Delete test from ${t.date}`}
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
  const draw = (vals: number[], color: string) => (
    <g key={color+":"+vals.join(",")}>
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
          stroke="#111829"
          strokeWidth="2"
        >
          <title>
            {n} points on {displayDate(tests[i].date)}
          </title>
        </circle>
      ))}
    </g>
  );
  return (
    <div className="chart-box">
      <svg
        className="chart-svg"
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label="Score progression graph showing total, Reading and Writing, and Math scores by test date"
      >
        {[400, 800, 1200, 1600].map((n) => (
          <g key={n}>
            <line
              x1={axisL}
              y1={y(n)}
              x2={w - axisR}
              y2={y(n)}
              stroke="#33415b"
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
        {draw(
          tests.map((t) => sumScore(t)),
          "var(--appearance-chart-total, #b8ff88)",
        )}
        {draw(
          tests.map((t) => t.rw),
          "var(--appearance-chart-rw, #a599ff)",
        )}
        {draw(
          tests.map((t) => t.math),
          "var(--appearance-chart-math, #75baff)",
        )}
        {tests.map((t, i) => (
          <text
            key={t.id}
            x={x(i)}
            y={h - 9}
            textAnchor="middle"
            className="graph-label"
          >
            {displayDate(t.date).replace(/, \d{4}/, "")}
          </text>
        ))}
      </svg>
      <div
        className="legend"
        style={{ justifyContent: "center", marginTop: 10 }}
      >
        <span>Total</span>
        <span>Reading & Writing</span>
        <span>Math</span>
      </div>
    </div>
  );
}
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
            style={{ height: 9, margin: 0, background: "#28334c" }}
          >
            <span
              style={{
                width: `${Math.max(wrong ? 3 : 0, (100 * wrong) / max)}%`,
                background: wrong === max ? "var(--lime)" : "#7c87ba",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
