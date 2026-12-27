"use client";

import { useRef, useState } from "react";
import {
  defaultCamera,
  parts,
  shapes,
  type Camera,
  type GeometryState,
  type Part,
} from "@/lib/domain/geometry";
import styles from "./GeometryLab.module.css";

type Point = [number, number, number];
type Face = { corners: Point[]; tone: number };
const radians = Math.PI / 180;
const circle = (r: number, y: number): Point[] =>
  Array.from({ length: 24 }, (_, i) => {
    const t = (i * Math.PI) / 12;
    return [r * Math.cos(t), y, r * Math.sin(t)];
  });
function surface(shape: string, r: number, h: number) {
  // Model-space vertices. A cone tapers to a point and a sphere uses latitude rings.
  const cube = (y: number): Point[] => [
    [-r, y, r],
    [r, y, r],
    [r, y, -r],
    [-r, y, -r],
  ];
  const rings =
    shape === "cube"
      ? [cube(-r), cube(r)]
      : shape === "sphere"
        ? Array.from({ length: 13 }, (_, i) => {
            const t = ((i - 6) * Math.PI) / 12;
            return circle(r * Math.cos(t), r * Math.sin(t));
          })
        : [circle(r, -h), circle(shape === "cone" ? 0 : r, h)];
  const faces: Face[] = [];
  rings.slice(1).forEach((top, j) => {
    const base = rings[j];
    top.forEach((p, i) => {
      const n = (i + 1) % top.length;
      faces.push({
        corners: [p, top[n], base[n], base[i]],
        tone:
          0.14 + (0.32 * (Math.cos((2 * Math.PI * i) / top.length) + 1)) / 2,
      });
    });
  });
  if (shape !== "sphere") {
    faces.push({ corners: rings[0], tone: 0.4 });
    if (shape !== "cone") faces.push({ corners: rings[1], tone: 0.19 });
  }
  return faces;
}

export function GeometrySolid({
  state,
  save,
  select,
}: {
  state: GeometryState;
  save: (next: GeometryState) => void;
  select: (part: Part) => void;
}) {
  const { shape, base, height, step, part } = state;
  const [preview, setPreview] = useState<Camera>();
  const start = useRef<{ x: number; y: number; camera: Camera } | null>(null);
  const camera = preview ?? state.camera ?? defaultCamera;
  const yaw = camera.yaw * radians,
    pitch = camera.pitch * radians;
  const r = shape === "cube" ? base / 2 : base;
  const h = shape === "cube" || shape === "sphere" ? r : height / 2;
  const scale =
    camera.zoom /
    (shape === "sphere" ? r : Math.hypot(r, h, shape === "cube" ? r : 0));
  function project([x, y, z]: Point) {
    const side = x * Math.cos(yaw) + z * Math.sin(yaw);
    const depth = z * Math.cos(yaw) - x * Math.sin(yaw);
    return {
      point:
        160 +
        scale * side +
        "," +
        (125 - scale * (y * Math.cos(pitch) - depth * Math.sin(pitch))),
      z: y * Math.sin(pitch) + depth * Math.cos(pitch),
    };
  }
  const faces = surface(shape, r, h)
    .map(({ corners, tone }) => {
      const projected = corners.map(project);
      return {
        points: projected.map((p) => p.point).join(" "),
        z: projected.reduce((sum, p) => sum + p.z, 0) / corners.length,
        tone,
      };
    })
    .sort((a, b) => a.z - b.z);
  const bottom = shape === "sphere" ? 0 : -h;
  const lines: Partial<Record<Part, Point[]>> = {
    radius: [
      [0, bottom, 0],
      [r, bottom, 0],
    ],
    diameter: [
      [-r, 0, 0],
      [r, 0, 0],
    ],
    height: [
      [0, -h, 0],
      [0, h, 0],
    ],
    slant: [
      [0, h, 0],
      [r, -h, 0],
    ],
    base: [
      [-r, -h, r],
      [r, -h, r],
    ],
    face: [
      [-r, -h, r],
      [r, -h, -r],
    ],
    diagonal: [
      [-r, -h, r],
      [r, h, -r],
    ],
  };
  const sliceHeight = step === 1 ? 0 : h / 2;
  const sliceRadius =
    shape === "cone"
      ? (r * (h - sliceHeight)) / (2 * h)
      : shape === "sphere"
        ? Math.sqrt(r * r - sliceHeight ** 2)
        : r;
  const section: Point[] =
    shape === "cube"
      ? [
          [-r, sliceHeight, r],
          [r, sliceHeight, r],
          [r, sliceHeight, -r],
          [-r, sliceHeight, -r],
        ]
      : circle(sliceRadius, sliceHeight);
  const path = (points: Point[]) =>
    points.map((p) => project(p).point).join(" ");
  const linesShown = (Object.keys(lines) as Part[]).filter(
    (id) =>
      parts[shape][id] &&
      (id === part ||
        id === "base" ||
        id === "radius" ||
        id === "height" ||
        part === "angle" ||
        (part === "area" && id === "slant") ||
        (step > 0 && part === "diagonal" && id === "face")),
  );
  const rotation = (x: number, y: number) => {
    const s = start.current;
    if (!s) return;
    const dx = x - s.x,
      dy = y - s.y;
    if (Math.hypot(dx, dy) < 3) return;
    return {
      ...s.camera,
      yaw: ((((Math.round(s.camera.yaw + dx) + 540) % 360) + 360) % 360) - 180,
      pitch: Math.max(-90, Math.min(90, Math.round(s.camera.pitch + dy))),
    };
  };
  const change = (value: Camera) => save({ ...state, camera: value });
  const caption =
    shape === "cube"
      ? "Edge " + base + " cm"
      : "Radius " +
        base +
        " cm" +
        (shape === "sphere" ? "" : ", height " + height + " cm");
  return (
    <>
      <svg
        viewBox="0 0 320 258"
        role="img"
        aria-label={
          shapes[shape] +
          ". " +
          caption +
          ". " +
          parts[shape][part] +
          " selected."
        }
        className={styles.solid}
        onPointerDown={(e) => {
          if (!e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = { x: e.clientX, y: e.clientY, camera };
        }}
        onPointerMove={(e) => {
          if (start.current && e.isPrimary)
            setPreview(rotation(e.clientX, e.clientY));
        }}
        onPointerUp={(e) => {
          if (!e.isPrimary || !start.current) return;
          // The release can arrive before React has painted the final move.
          const final = rotation(e.clientX, e.clientY);
          if (final) change(final);
          else {
            const id = document
              .elementFromPoint(e.clientX, e.clientY)
              ?.getAttribute("data-dimension") as Part | null;
            if (id && parts[shape][id]) select(id);
          }
          start.current = null;
          setPreview(undefined);
        }}
        onPointerCancel={() => {
          start.current = null;
          setPreview(undefined);
        }}
      >
        {faces.map(({ points, tone }, i) => (
          <polygon
            key={i}
            points={points}
            stroke="currentColor"
            strokeOpacity={shape === "cube" ? 0.8 : 0.2}
            fill="#398dd5"
            fillOpacity={part === "area" && step === 2 ? tone * 1.6 : tone}
          />
        ))}
        {part === "volume" && step > 0 && (
          <polygon
            points={path(section)}
            stroke="currentColor"
            fill="#138676"
            fillOpacity=".55"
          />
        )}
        {part === "angle" && (
          <polygon
            points={path([
              [0, h, 0],
              [0, h * 0.35, 0],
              [r * 0.325, h * 0.35, 0],
            ])}
            fill="#138676"
          />
        )}
        {step > 0 && part === "diagonal" && (
          <polyline
            points={path([
              [r, h, -r],
              [r, -h, -r],
            ])}
            stroke="currentColor"
            strokeDasharray="4 3"
          />
        )}
        {linesShown.map((id) => (
          <polyline
            key={id}
            data-dimension={id}
            points={path(lines[id]!)}
            className={part === id ? styles.selected : styles.edge}
          />
        ))}
      </svg>
      <small>Drag to rotate or use the three view controls.</small>
      <div className={styles.controls}>
        {(["yaw", "pitch", "zoom"] as const).map((id, i) => (
          <label key={id}>
            {["Rotate", "Tilt", "Zoom"][i]} · {camera[id]}
            {id === "zoom" ? "%" : "°"}
            <input
              type="range"
              min={[-180, -90, 60][i]}
              max={[180, 90, 160][i]}
              value={camera[id]}
              onChange={(e) =>
                change({ ...camera, [id]: Number(e.target.value) })
              }
            />
          </label>
        ))}
      </div>
      <button
        className="btn ghost small"
        type="button"
        onClick={() => change(defaultCamera)}
      >
        Reset view
      </button>
    </>
  );
}
