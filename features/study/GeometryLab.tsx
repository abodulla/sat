"use client";
import { useCallback, useEffect, useState } from "react";
import {
  geometryProof,
  startGeometry,
  type GeometryState,
  type Part,
} from "@/lib/domain/geometry";
import styles from "./GeometryLab.module.css";

export function GeometryLab({
  value,
  save,
  practice,
  tutor,
}: {
  value?: GeometryState;
  save: (next: GeometryState) => void;
  practice: (skill: string) => void;
  tutor: (draft: string) => void;
}) {
  const state = value ?? startGeometry;
  const { shape, part, step, explored } = state;
  const square = shape === "square";
  const { a, b, c, angle, area, proof, skill } = geometryProof(state);
  const [playing, play] = useState(false);

  const names: Record<Part, string> = {
    base: "Base",
    height: "Height",
    angle: "Angle",
    area: "Area",
    diagonal: square ? "Diagonal" : "Hypotenuse",
  };
  const update = (next: Partial<GeometryState>) => {
    play(false);
    save({ ...state, step: 0, ...next });
  };
  const show = useCallback(
    (n: number) =>
      save({
        ...state,
        step: n,
        explored:
          n === 2 && !explored.includes(shape)
            ? [...explored, shape]
            : explored,
      }),
    [save, state, explored, shape],
  );
  useEffect(() => {
    if (!playing) return;
    if (step === 2) {
      play(false);
      return;
    }
    const timer = window.setTimeout(() => show(step + 1), 1800);
    return () => window.clearTimeout(timer);
  }, [playing, step, show]);
  const scale = 200 / Math.max(a, b);
  const w = scale * a,
    h = scale * b;
  const x = (320 - w) / 2,
    y = (246 + h) / 2;
  const mark = (id: Part) => ({
    onClick: () => update({ part: id }),
    className: part === id ? styles.selected : styles.edge,
  });
  return (
    <details
      className={styles.lab + " card"}
      onToggle={(e) => {
        if (!e.currentTarget.open) play(false);
      }}
    >
      <summary>
        Geometry Lab · {explored.length}
        /2
      </summary>
      <div dir="ltr" lang="en">
        <div className={styles.actions}>
          <button
            type="button"
            aria-pressed={!square}
            onClick={() => update({ shape: "triangle" })}
          >
            Right triangle
          </button>
          <button
            type="button"
            aria-pressed={square}
            onClick={() => update({ shape: "square" })}
          >
            Square
          </button>
        </div>
        <div className={styles.grid}>
          <div>
            <svg
              viewBox="0 0 320 258"
              style={{ direction: "ltr" }}
              role="img"
              aria-label={
                "Base, height, hypotenuse, angle and area" +
                " " +
                [a, b, c, angle, area].join(", ")
              }
            >
              <g transform={`translate(${x} ${y})`}>
                <polygon
                  points={`0,0 0,${-h} ${w},0`}
                  fill="currentColor"
                  opacity={part === "area" ? 0.32 : 0.13}
                  onClick={() => update({ part: "area" })}
                />
                {(square || (part === "area" && step > 0)) && (
                  <polygon
                    className={styles.copy}
                    points={`0,${-h} ${w},${-h} ${w},0`}
                    stroke="currentColor"
                    fill="currentColor"
                    opacity=".35"
                  />
                )}
                <path d="M 0 -10 H 10 V 0" fill="none" stroke="currentColor" />
                <path d={`M0 0 H${w}`} {...mark("base")} />
                <path d={`M0 0 V${-h}`} {...mark("height")} />
                <path d={`M0 ${-h} L${w} 0`} {...mark("diagonal")} />
                <path
                  d={`M${w - 14} 0 A14 14 0 0 1 ${w - (14 * a) / Math.hypot(a, b)} ${(-14 * b) / Math.hypot(a, b)}`}
                  {...mark("angle")}
                />
                <g fill="currentColor" fontSize="14" textAnchor="middle">
                  <text x={w / 2} y="21">
                    a = {a}
                  </text>
                  <text x="-30" y={-h / 2}>
                    b = {b}
                  </text>
                  <text x={w / 2 + 14} y={-h / 2 - 10}>
                    c
                  </text>
                  <text x={w + 14} y="2">
                    θ
                  </text>
                </g>
              </g>
            </svg>
            {(["base", "height"] as const).map((key) =>
              key === "height" && square ? null : (
                <label key={key}>
                  {names[key]} · <bdi>{state[key]} cm</bdi>
                  <input
                    type="range"
                    min={1}
                    max={12}
                    value={state[key]}
                    onChange={(e) => update({ [key]: Number(e.target.value) })}
                  />
                </label>
              ),
            )}
          </div>
          <div>
            <div className={styles.actions}>
              {(Object.keys(names) as Part[]).map((id) => (
                <button
                  type="button"
                  key={id}
                  aria-pressed={part === id}
                  onClick={() => update({ part: id })}
                >
                  {names[id]}
                </button>
              ))}
            </div>
            <p>{proof[0]}</p>
            <ol dir="ltr" aria-live="polite">
              {proof.slice(1, step + 2).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
            <div className={styles.actions}>
              <button
                type="button"
                onClick={() => {
                  if (step === 2) show(0);
                  play(!playing);
                }}
              >
                {playing ? "Pause" : "Play proof"}
              </button>
              <button
                type="button"
                onClick={() => {
                  play(false);
                  show(step === 2 ? 0 : step + 1);
                }}
              >
                {step === 2 ? "Start over" : "Next step"}
              </button>
              <button
                type="button"
                onClick={() => {
                  play(false);
                  show(2);
                }}
              >
                Show all steps
              </button>
              <button
                type="button"
                onClick={() => update({ ...startGeometry, explored })}
              >
                Reset figure
              </button>
            </div>
            <div className={styles.actions}>
              <button type="button" onClick={() => practice(skill)}>
                Try fresh questions
              </button>
              <button
                type="button"
                onClick={() =>
                  tutor(
                    "Help me understand this geometry step: " +
                      proof[1] +
                      ", " +
                      proof[2],
                  )
                }
              >
                Ask Tutor
              </button>
            </div>
          </div>
        </div>
      </div>
    </details>
  );
}
