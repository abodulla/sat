import { ChevronDown } from "lucide-react";
import { displayDate } from "@/lib/client/format";
import { sumScore, type TestRecord } from "@/lib/core";

export type ChartMode = "total" | "sections";
const shortDate = (value: string) => displayDate(value).replace(/, \d{4}$/, "");
const rwColor = "var(--analytics-violet)";
const mathColor = "var(--analytics-teal)";
const totalColor = "var(--v2-accent)";

export function ScoreTrend({
  records,
  target,
  mode,
}: {
  records: TestRecord[];
  target: number;
  mode: ChartMode;
}) {
  const W = 680,
    H = 260,
    left = 65,
    right = 651,
    top = 22,
    bottom = 222;
  const min = mode === "total" ? 400 : 200;
  const max = mode === "total" ? 1600 : 800;
  const x = (index: number) =>
    records.length === 1
      ? (left + right) / 2
      : left + (index * (right - left)) / (records.length - 1);
  const y = (value: number) =>
    bottom - ((value - min) / (max - min)) * (bottom - top);
  const series =
    mode === "total"
      ? [{ label: "Total", color: totalColor, values: records.map(sumScore) }]
      : [
          {
            label: "Reading & Writing",
            color: rwColor,
            values: records.map((t) => t.rw),
          },
          {
            label: "Math",
            color: mathColor,
            values: records.map((t) => t.math),
          },
        ];
  const ticks =
    mode === "total" ? [400, 700, 1000, 1300, 1600] : [200, 350, 500, 650, 800];
  const labelIndexes = Array.from(
    new Set([0, Math.floor((records.length - 1) / 2), records.length - 1]),
  );
  return (
    <div className="analytics-trend">
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "8px 18px",
          marginBottom: 8,
        }}
      >
        {series.map((s) => (
          <span
            key={s.label}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: 12,
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 11,
                height: 11,
                borderRadius: 3,
                background: s.color,
              }}
            />
            {s.label}
          </span>
        ))}
        {mode === "total" && (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: 12,
              color: "var(--v2-muted)",
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 15,
                borderTop: "2px dashed var(--analytics-amber)",
              }}
            />
            Target {target}
          </span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={
          mode === "total"
            ? "Recorded total SAT scores and target, ordered by test date"
            : "Recorded Reading and Writing and Math scores, ordered by test date"
        }
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              className="analytics-trend__grid"
              x1={left}
              x2={right}
              y1={y(tick)}
              y2={y(tick)}
            />
            <text x={left - 9} y={y(tick) + 4} textAnchor="end">
              {tick}
            </text>
          </g>
        ))}
        {mode === "total" && target >= min && target <= max && (
          <line
            x1={left}
            x2={right}
            y1={y(target)}
            y2={y(target)}
            stroke="var(--analytics-amber)"
            strokeWidth="1.5"
            strokeDasharray="6 5"
          />
        )}
        {series.map((s) => (
          <g
            key={
              s.label +
              ":" +
              records.map((t) => t.id).join(",") +
              ":" +
              s.values.join(",")
            }
          >
            {records.length > 1 && (
              <>
                {mode === "total" && (
                  <path
                    className="analytics-trend__area"
                    d={`M ${x(0)} ${bottom} L ${s.values.map((value, i) => x(i) + " " + y(value)).join(" L ")} L ${x(records.length - 1)} ${bottom} Z`}
                  />
                )}
                <polyline
                  className="analytics-trend__line sat-chart-draw"
                  pathLength="100"
                  style={{ stroke: s.color }}
                  points={s.values
                    .map((value, i) => x(i) + "," + y(value))
                    .join(" ")}
                />
              </>
            )}
            {s.values.map((value, i) => (
              <circle
                key={records[i].id}
                className="analytics-trend__point sat-chart-point"
                style={{
                  fill: s.color,
                  animationDelay: Math.min(i * 55, 500) + "ms",
                }}
                cx={x(i)}
                cy={y(value)}
                r={records.length > 20 ? 3 : 4.5}
              >
                <title>
                  {displayDate(records[i].date)} · {s.label}: {value}
                </title>
              </circle>
            ))}
          </g>
        ))}
        {labelIndexes.map((i) => (
          <text
            key={i}
            x={x(i)}
            y={H - 12}
            textAnchor={
              records.length === 1
                ? "middle"
                : i === 0
                  ? "start"
                  : i === records.length - 1
                    ? "end"
                    : "middle"
            }
          >
            {shortDate(records[i].date)}
          </text>
        ))}
      </svg>
      <p className="analytics-note">
        Each point is one recorded test, spaced by attempt.
      </p>
      <details className="analytics-trend__data">
        <summary>
          View chart data <ChevronDown size={15} aria-hidden="true" />
        </summary>
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>R&W</th>
                <th>Math</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {[...records].reverse().map((t) => (
                <tr key={t.id}>
                  <td>{displayDate(t.date)}</td>
                  <td>{t.rw}</td>
                  <td>{t.math}</td>
                  <td>
                    <strong>{sumScore(t)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
