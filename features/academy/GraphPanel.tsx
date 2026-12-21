"use client";
import { useTabDraft } from "@/features/studio/useTabDraft";
import { Calculator } from "lucide-react";
import { DesmosTools } from "@/features/calculator/DesmosTools";
import styles from "@/features/calculator/DesmosTools.module.css";
import { graphEvaluate } from "@/lib/graph";
import { useMemo, useState } from "react";
export function PracticeCalculator({ practiceId }: { practiceId?: string }) {
  const [opened, setOpened] = useState(false);
  return (
    <details
      className={styles.practice}
      onToggle={(e) => {
        if (e.currentTarget.open) setOpened(true);
      }}
    >
      <summary>
        <Calculator size={16} aria-hidden="true" /> Calculator
      </summary>
      {opened && <GraphPanel practiceId={practiceId} />}
    </details>
  );
}

export function GraphPanel({ practiceId }: { practiceId?: string }) {
  const draft = useTabDraft<{ expr: string; scale: number }>(
    practiceId ? "practice-graph:" + practiceId : "",
  );
  const [initial] = useState(() => draft.read());
  const [expr, setExpr] = useState(initial?.expr ?? "x^2 - 3*x + 2"),
    [scale, setScale] = useState(initial?.scale ?? 8);
  const [calculation, setCalculation] = useState("sqrt(49) + 3");
  const answer = useMemo(() => {
    if (!calculation.trim()) return "Enter an expression.";
    if (/x|=/i.test(calculation)) return "Use the graph below for functions of x.";
    try {
      const value = graphEvaluate(calculation, 0);
      return Number.isFinite(value) ? String(Number(value.toPrecision(12))) : "No finite result.";
    } catch (error) {
      return error instanceof Error ? error.message : "Check your expression.";
    }
  }, [calculation]);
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
  const ticks = [-3, -2, -1, 0, 1, 2, 3].map((n) => (n * scale) / 4);
  return (
    <section
      className="card sat-guide__graph"
      aria-labelledby="sat-graph-title"
    >
      <h3 id="sat-graph-title">Graphing Calculator</h3>
      <DesmosTools>
        <h4>Offline scientific calculator</h4>
        <label className="field">
          <span>Scientific expression</span>
          <input maxLength={120} spellCheck={false} value={calculation}
            onChange={event=>setCalculation(event.target.value)}/>
        </label>
        <p>Result · <output aria-label="Scientific result">{answer}</output></p>
        <p>Use pi, e, sqrt, sin, cos, tan, abs or log (base 10). Angles use radians.</p>
        <p>
          Enter a function of x. Use * for multiplication and ^ for powers.
          Angles are in radians.
        </p>
        <div className="academy-controls">
          <label className="field" style={{ flex: "1 1 300px", minWidth: 0 }}>
            <span>Enter y = f(x)</span>
            <input
              value={expr}
              onChange={(e) => {
                setExpr(e.target.value);
                draft.write({ expr: e.target.value, scale });
              }}
              spellCheck={false}
              maxLength={120}
              aria-label="Graph equation"
            />
          </label>
          <label className="field" style={{ maxWidth: 130 }}>
            <span>Zoom</span>
            <select
              value={scale}
              onChange={(e) => {
                const next = Number(e.target.value);
                setScale(next);
                draft.write({ expr, scale: next });
              }}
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
                      {t}
                    </text>
                    <text
                      x="216"
                      y={170 - (t * 150) / scale}
                      fill="#8da1c0"
                      fontSize="10"
                      textAnchor="end"
                    >
                      {t}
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
        {view.error && (
          <p className="notice" role="alert">
            {view.error}
          </p>
        )}
        <div className="academy-row academy-presets">
          <span className="muted">Try an example</span>
          {["2*x + 1", "x^2 - 3*x + 2", "sin(x)", "-0.5*x^2 + 4"].map((x) => (
            <button
              type="button"
              className="btn ghost small"
              key={x}
              onClick={() => setExpr(x)}
            >
              {x}
            </button>
          ))}
        </div>
        <p>
          Try sin, cos, tan, sqrt, abs or log. The graph samples points and may
          miss gaps or sharp turns. Check exact values algebraically.
        </p>
      </DesmosTools>
    </section>
  );
}
