"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calculator,
  ChartNoAxesCombined,
  ClipboardList,
  X,
} from "lucide-react";
import { DesmosTools } from "@/features/calculator/DesmosTools";
import { graphEvaluate } from "@/lib/graph";

export type ExamToolTab = "calculator" | "reference";
type Props = {
  tab: ExamToolTab | null;
  onChange: (tab: ExamToolTab) => void;
  onClose: () => void;
};

/** Uses the same allowlisted math parser as the existing Math Graphing Lab.
 * No eval, external requests, answer-key access or official SAT calculator claims.
 */
function useGraphPreview(expression: string, scale: number) {
  return useMemo(() => {
    try {
      const segments: string[] = [];
      let path = "";
      for (let index = 0; index <= 200; index++) {
        const x = (index / 100 - 1) * scale;
        const y = graphEvaluate(expression, x);
        if (!Number.isFinite(y) || Math.abs(y) > scale * 2) {
          if (path) {
            segments.push(path);
            path = "";
          }
          continue;
        }
        const px = 180 + (x / scale) * 152;
        const py = 116 - (y / scale) * 100;
        path += (path ? " L" : "M") + px.toFixed(1) + " " + py.toFixed(1);
      }
      if (path) segments.push(path);
      return { segments, error: "" };
    } catch (error) {
      return {
        segments: [],
        error: error instanceof Error ? error.message : "Invalid expression",
      };
    }
  }, [expression, scale]);
}
const references = [
  ["Circle area", "A = πr²"],
  ["Circle circumference", "C = 2πr"],
  ["Triangle area", "A = ½bh"],
  ["Rectangle area", "A = lw"],
  ["Pythagorean theorem", "a² + b² = c²"],
  ["Cylinder volume", "V = πr²h"],
  ["Rectangular prism volume", "V = lwh"],
  ["Sphere volume", "V = 4πr³/3"],
];
export function ExamMathToolbox({ tab, onChange, onClose }: Props) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [expression, setExpression] = useState("x^2 - 3*x + 2");
  const [calculation, setCalculation] = useState("sqrt(49) + 3");
  const [scale, setScale] = useState(8);
  const graph = useGraphPreview(expression, scale);
  const answer = useMemo(() => {
    try {
      const value = graphEvaluate(calculation, 0);
      if (!Number.isFinite(value))
        return { value: "", error: "Expression has no finite value." };
      return { value: String(Number(value.toPrecision(10))), error: "" };
    } catch (error) {
      return {
        value: "",
        error: error instanceof Error ? error.message : "Invalid expression",
      };
    }
  }, [calculation]);

  const open = tab !== null;
  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement;
    // The exam timer rerenders every second. Focus only on opening the tool,
    // then keep keyboard focus inside the drawer while it is visible.
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const controls = Array.from(
        drawerRef.current?.querySelectorAll<HTMLElement>(
          "button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], iframe",
        ) ?? [],
      ).filter((el) => el.getClientRects().length);
      if (!controls?.length) return;
      const first = controls[0],
        last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true });
    };
  }, [open]);
  return (
    <div
      className="exam-tool-overlay"
      style={open ? undefined : { display: "none" }}
    >
      <button
        type="button"
        className="exam-tool-backdrop"
        aria-label="Close Math tools"
        onClick={onClose}
      />
      <aside
        ref={drawerRef}
        className="exam-tool-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="SAT Studio Math tools"
      >
        <header className="exam-tool-heading">
          <div>
            <span>MATH MODULE / UTILITIES</span>
            <h2>Math tools</h2>
          </div>
          <button
            ref={closeButton}
            className="exam-tool-close"
            type="button"
            aria-label="Close Math tools"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </header>
        <div
          className="exam-tool-tabs"
          role="group"
          aria-label="Choose Math tool"
        >
          <button
            type="button"
            aria-pressed={tab === "calculator"}
            className={tab === "calculator" ? "active" : ""}
            onClick={() => onChange("calculator")}
          >
            <Calculator size={16} /> Calculator
          </button>
          <button
            type="button"
            aria-pressed={tab === "reference"}
            className={tab === "reference" ? "active" : ""}
            onClick={() => onChange("reference")}
          >
            <ClipboardList size={16} /> Reference
          </button>
        </div>
        {tab === "reference" && (
          <div className="exam-reference-body">
            <h3>Common Math formulas</h3>
            <p>
              Study reference for this independent SAT-style practice exam. Not
              an official College Board reference sheet.
            </p>
            <div className="exam-formula-grid">
              {references.map(([title, formula]) => (
                <div key={title}>
                  <span>{title}</span>
                  <strong>{formula}</strong>
                </div>
              ))}
            </div>
            <div className="exam-reference-hint">
              <strong>Symbols</strong>
              <p>
                <em>r</em> = radius, <em>h</em> = height, <em>b</em> = base,
                <em> l</em> = length, <em>w</em> = width.
              </p>
            </div>
          </div>
        )}
        <div hidden={tab !== "calculator"}>
          <DesmosTools active={tab === "calculator"} onEscape={onClose}>
            <div className="exam-calculator-body">
              <div className="exam-tool-field">
                <label htmlFor="exam-calculate-input">
                  Calculate an expression
                </label>
                <input
                  id="exam-calculate-input"
                  spellCheck={false}
                  value={calculation}
                  onChange={(event) => setCalculation(event.target.value)}
                  placeholder="sqrt(49) + 3"
                  maxLength={120}
                />
                <div role="status" className="exam-calculation-result">
                  {answer.error ? (
                    <span>{answer.error}</span>
                  ) : (
                    <>
                      <small>RESULT</small>
                      <strong>{answer.value}</strong>
                    </>
                  )}
                </div>
              </div>
              <div className="exam-tool-field">
                <label htmlFor="exam-graph-input">
                  <ChartNoAxesCombined size={16} /> Graph y = f(x)
                </label>
                <input
                  id="exam-graph-input"
                  spellCheck={false}
                  value={expression}
                  onChange={(event) => setExpression(event.target.value)}
                  placeholder="x^2 - 3*x + 2"
                  maxLength={120}
                />
                <label htmlFor="exam-graph-scale" className="exam-tool-scale">
                  Graph range
                  <select
                    id="exam-graph-scale"
                    value={scale}
                    onChange={(event) => setScale(Number(event.target.value))}
                  >
                    {[3, 5, 8, 12, 20].map((value) => (
                      <option key={value} value={value}>
                        ±{value}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="exam-tool-graph">
                <svg
                  role="img"
                  aria-label={"Graph of y = " + expression}
                  viewBox="0 0 360 232"
                  preserveAspectRatio="xMidYMid meet"
                >
                  {[0, 1, 2, 3, 4].map((n) => (
                    <g key={n}>
                      <line
                        x1={28 + n * 76}
                        x2={28 + n * 76}
                        y1="12"
                        y2="220"
                        stroke="#dce3ef"
                      />
                      <line
                        x1="18"
                        x2="342"
                        y1={16 + n * 50}
                        y2={16 + n * 50}
                        stroke="#dce3ef"
                      />
                    </g>
                  ))}
                  <line
                    x1="180"
                    x2="180"
                    y1="9"
                    y2="224"
                    stroke="#6c7e9b"
                    strokeWidth="1.5"
                  />
                  <line
                    x1="14"
                    x2="346"
                    y1="116"
                    y2="116"
                    stroke="#6c7e9b"
                    strokeWidth="1.5"
                  />
                  {graph.segments.map((path, index) => (
                    <path
                      key={index}
                      d={path}
                      fill="none"
                      stroke="#4f66ec"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                    />
                  ))}
                  <text x="334" y="110" fontSize="11" fill="#65728a">
                    x
                  </text>
                  <text x="186" y="20" fontSize="11" fill="#65728a">
                    y
                  </text>
                </svg>
              </div>
              {graph.error && (
                <p role="alert" className="exam-tool-error">
                  {graph.error}
                </p>
              )}
              <p className="exam-tool-caption">
                Use explicit multiplication (2*x). Supports powers (^),
                parentheses, sin, cos, tan, sqrt, abs, log, pi and e.
              </p>
            </div>
          </DesmosTools>
        </div>
      </aside>
    </div>
  );
}
