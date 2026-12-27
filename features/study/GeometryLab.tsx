"use client";
import { useCallback, useEffect, useState } from "react";
import {
  geometryProof,
  shapes,
  parts,
  type Shape,
  startGeometry,
  type GeometryState,
  type Part,
} from "@/lib/domain/geometry";
import { GeometrySolid } from "./GeometrySolid";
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

  const names = parts[shape];
  const solid = Boolean(names.volume);
  const rectangle = square || shape === "rectangle";
  const editableHeight = Boolean(names.height) && !square;
  const baseLabel = names.radius ?? names.base;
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
        Geometry Lab · {explored.length}/{Object.keys(shapes).length}
      </summary>
      <div dir="ltr" lang="en">
        <div className={styles.actions}>
          {(Object.keys(shapes) as Shape[]).map((id) => (
            <button
              type="button"
              key={id}
              aria-pressed={shape === id}
              onClick={() =>
                update({
                  shape: id,
                  part: parts[id].volume
                    ? "volume"
                    : id === "circle"
                      ? "area"
                      : "diagonal",
                })
              }
            >
              {shapes[id]}
            </button>
          ))}
        </div>
        <div className={styles.grid}>
          <div>
            {solid ? (
              <GeometrySolid
                state={state}
                save={save}
                select={(part) => update({ part })}
              />
            ) : shape === "circle" ? (
              <svg
                viewBox="0 0 320 258"
                role="img"
                aria-label={`Circle with radius ${a} cm and area about ${area} square centimeters`}
              >
                <g transform="translate(160 125)">
                  <circle
                    r={40 + 6 * a}
                    fill="currentColor"
                    opacity=".13"
                    onClick={() => update({ part: "area" })}
                  />
                  <circle r={40 + 6 * a} {...mark("circumference")} />
                  {step > 0 &&
                    part === "area" &&
                    Array.from({ length: step * 8 }, (_, i) => (
                      <path
                        key={i}
                        d={`M0 0 H${40 + 6 * a}`}
                        transform={`rotate(${(360 * i) / (step * 8)})`}
                        stroke="currentColor"
                      />
                    ))}
                  <path
                    d={`M${-40 - 6 * a} 0 H${40 + 6 * a}`}
                    {...mark("diameter")}
                  />
                  <path d={`M0 0 H${40 + 6 * a}`} {...mark("radius")} />
                  <circle r="4" fill="currentColor" />
                  <text x="5" y="-10" fill="currentColor" fontSize="14">
                    r = {a}
                  </text>
                </g>
              </svg>
            ) : (
              <svg
                viewBox="0 0 320 258"
                style={{ direction: "ltr" }}
                role="img"
                aria-label={
                  shapes[shape] +
                  ". Base, height, " +
                  names.diagonal +
                  ", angle and area" +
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
                  {(rectangle || (part === "area" && step > 0)) && (
                    <polygon
                      className={styles.copy}
                      onClick={
                        rectangle ? () => update({ part: "area" }) : undefined
                      }
                      points={`0,${-h} ${w},${-h} ${w},0`}
                      stroke="currentColor"
                      fill="currentColor"
                      opacity={rectangle && part !== "area" ? 0.13 : 0.35}
                    />
                  )}
                  {step > 0 && part === "area" && rectangle && (
                    <g stroke="currentColor" strokeOpacity=".35">
                      {Array.from({ length: b - 1 }, (_, j) => (
                        <path key={j} d={`M0 ${-(j + 1) * scale} H${w}`} />
                      ))}
                      {step === 2 &&
                        Array.from({ length: a - 1 }, (_, j) => (
                          <path
                            key={"column-" + j}
                            d={`M${(j + 1) * scale} 0 V${-h}`}
                          />
                        ))}
                    </g>
                  )}
                  <path
                    d="M 0 -10 H 10 V 0"
                    fill="none"
                    stroke="currentColor"
                  />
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
            )}
            {(["base", "height"] as const).map((key) =>
              key === "height" && !editableHeight ? null : (
                <label key={key}>
                  {key === "base" ? baseLabel : names.height} ·{" "}
                  <bdi>{state[key]} cm</bdi>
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
            <p>
              <strong>{shapes[shape]}</strong> · {baseLabel} {a} cm
              {editableHeight ? " · Height " + b + " cm" : ""}
            </p>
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
                onClick={() => {
                  play(false);
                  save({ ...startGeometry, explored });
                }}
              >
                Reset figure
              </button>
            </div>
            <ShapeCheck key={shape + "-" + a + "-" + b} state={state} />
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

function ShapeCheck({ state }: { state: GeometryState }) {
  const [question, next] = useState(0);
  const [feedback, answer] = useState("");
  const { shape } = state;
  const names = parts[shape];
  const base = ((state.base + question) % 12) + 1;
  const height = ((state.height + 2 * question) % 12) + 1;
  const part = names.volume ? "volume" : "area";
  const expected = geometryProof({ ...state, part, base, height })[part];
  return (
    <form
      className={styles.quiz}
      key={question}
      onSubmit={(event) => {
        event.preventDefault();
        const value = Number(new FormData(event.currentTarget).get("estimate"));
        answer(
          value === expected
            ? "Correct. Try another set of dimensions."
            : "Try again. Substitute the new dimensions into the " +
                part +
                " rule above.",
        );
      }}
    >
      <strong>Quick check · {shapes[shape]}</strong>
      <p>
        {names.radius ?? names.base} {base} cm
        {names.height && shape !== "square"
          ? " · Height " + height + " cm"
          : ""}
        . Round to the nearest hundredth.
      </p>
      <label>
        {names[part]} ({part === "area" ? "cm²" : "cm³"})
        <input
          type="number"
          name="estimate"
          inputMode="decimal"
          required
          step="any"
          min="0"
          onChange={() => answer("")}
        />
      </label>
      <div className={styles.actions}>
        <button type="submit">Check result</button>
        <button
          type="button"
          onClick={() => {
            answer("");
            next(question + 1);
          }}
        >
          New dimensions
        </button>
      </div>
      <p role="status">{feedback}</p>
    </form>
  );
}
