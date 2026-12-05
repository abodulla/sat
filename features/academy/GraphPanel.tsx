"use client";
import { Head, Note } from "@/features/academy/shared";
import { graphEvaluate } from "@/lib/graph";
import { useEffect, useMemo, useState } from "react";
export function GraphPanel() {
  const [expr, setExpr] = useState("x^2 - 3*x + 2"),
    [scale, setScale] = useState(8),
    [error, setError] = useState("");
  const view = useMemo(() => {
    try {
      const n = 401,
        values = Array.from({ length: n }, (_, i) => {
          const x = ((i / (n - 1)) * 2 - 1) * scale;
          return { x, y: graphEvaluate(expr, x) };
        });
      const segments: string[] = [];
      let prev = "";
      for (const { x, y } of values) {
        if (!Number.isFinite(y) || Math.abs(y) > scale * 4) {
          if (prev) {
            segments.push(prev);
            prev = "";
          }
          continue;
        }
        const sx = 220 + (x * 200) / scale,
          sy = 170 - (y * 150) / scale;
        prev += (prev ? " " : "") + `${sx.toFixed(2)},${sy.toFixed(2)}`;
      }
      if (prev) segments.push(prev);
      return { segments, error: "" };
    } catch (e) {
      return { segments: [], error: (e as Error).message };
    }
  }, [expr, scale]);
  useEffect(() => {
    setError(view.error);
  }, [view.error]);
  const ticks = [-3, -2, -1, 0, 1, 2, 3].map((n) => (n * scale) / 4);
  return (
    <>
      <Head
        title="Graphing Calculator"
        description="Explore linear, quadratic, and trigonometric functions on a coordinate grid."
      />
      <section className="card">
        <div className="academy-controls">
          <label className="field" style={{ flex: "1 1 300px" }}>
            <span>Enter y = f(x)</span>
            <input
              value={expr}
              onChange={(e) => setExpr(e.target.value)}
              spellCheck={false}
              aria-label="Graph equation"
            />
          </label>
          <label className="field" style={{ maxWidth: 130 }}>
            <span>Zoom</span>
            <select
              value={scale}
              onChange={(e) => setScale(Number(e.target.value))}
            >
              {[3, 5, 8, 12, 20].map((v) => (
                <option key={v} value={v}>
                  ±{v}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="academy-graph">
          <svg
            viewBox="0 0 440 340"
            role="img"
            aria-label={`Graph of y = ${expr}`}
            preserveAspectRatio="xMidYMid meet"
          >
            {ticks.map((t, i) => (
              <g key={i}>
                <line
                  x1={220 + (t * 200) / scale}
                  x2={220 + (t * 200) / scale}
                  y1="15"
                  y2="325"
                  stroke="#28354f"
                />
                <line
                  x1="15"
                  x2="425"
                  y1={170 - (t * 150) / scale}
                  y2={170 - (t * 150) / scale}
                  stroke="#28354f"
                />
                {t !== 0 && (
                  <>
                    <text
                      x={220 + (t * 200) / scale}
                      y="184"
                      fill="#8da1c0"
                      fontSize="10"
                      textAnchor="middle"
                    >
                      {Number(t.toFixed(1))}
                    </text>
                    <text
                      x="216"
                      y={170 - (t * 150) / scale}
                      fill="#8da1c0"
                      fontSize="10"
                      textAnchor="end"
                    >
                      {Number(t.toFixed(1))}
                    </text>
                  </>
                )}
              </g>
            ))}
            <line
              x1="220"
              x2="220"
              y1="15"
              y2="325"
              stroke="#b4c0d8"
              strokeWidth="1.7"
            />
            <line
              x1="15"
              x2="425"
              y1="170"
              y2="170"
              stroke="#b4c0d8"
              strokeWidth="1.7"
            />
            <text x="410" y="164" fill="#a3afc7" fontSize="11">
              x
            </text>
            <text x="228" y="24" fill="#a3afc7" fontSize="11">
              y
            </text>
            {view.segments.map((seg, i) => (
              <polyline
                key={i}
                fill="none"
                stroke="#b8ff88"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={seg}
              />
            ))}
          </svg>
        </div>
        {error && (
          <p className="academy-error" role="alert">
            {error}
          </p>
        )}
        <div className="academy-row academy-presets">
          <span className="muted">Try an example:</span>
          {["2*x + 1", "x^2 - 3*x + 2", "sin(x)", "-0.5*x^2 + 4"].map((x) => (
            <button
              className="btn ghost small"
              key={x}
              onClick={() => setExpr(x)}
            >
              {x}
            </button>
          ))}
        </div>
        <Note>
          Use explicit multiplication (`2*x`). Supported: +, −, ×, ÷, powers
          (^), parentheses, sin, cos, tan, sqrt, abs, log, pi, and e. This is a
          learning graph, not the official Desmos SAT calculator.
        </Note>
      </section>
    </>
  );
}
