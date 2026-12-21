"use client";
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  Undo2,
  Redo2,
  Eraser,
  PenLine,
  Square,
  Triangle,
  Circle,
  Minus,
  Type,
} from "lucide-react";
import {
  diagrams,
  ink,
  shapes,
  maxMarks,
  maxPoints,
  type Board,
  type Point,
  type Mark,
} from "@/lib/domain/personal-library";
import { BoardArtwork, MarkShape } from "./LibrarySnapshotView";
import styles from "./Library.module.css";

type Tool = Mark["tool"] | "Eraser";
const icons = {
  Pen: PenLine,
  Line: Minus,
  Rectangle: Square,
  Triangle,
  Ellipse: Circle,
  Text: Type,
  Eraser,
};
const clamp = (x: number, y: number): Point => [
  Math.max(0, Math.min(800, Math.round(x))),
  Math.max(0, Math.min(500, Math.round(y))),
];
const coordinates = (event: PointerEvent<SVGSVGElement>) => {
  const bounds = event.currentTarget.getBoundingClientRect();
  return clamp(
    ((event.clientX - bounds.left) * 800) / bounds.width,
    ((event.clientY - bounds.top) * 500) / bounds.height,
  );
};
function advance(mark: Mark, point: Point): Mark {
  if (mark.tool === "Text") return { ...mark, points: [point] };
  if (mark.tool !== "Pen") return { ...mark, points: [mark.points[0], point] };
  const [x, y] = mark.points[mark.points.length - 1];
  if ((point[0] === x && point[1] === y) || mark.points.length >= maxPoints)
    return mark;
  return { ...mark, points: [...mark.points, point] };
}

export function Whiteboard({
  board,
  prompt,
  onChange,
}: {
  board: Board;
  prompt: string;
  onChange: (b: Board) => void;
}) {
  const [tool, setTool] = useState<Tool>("Pen");
  const [color, setColor] = useState<Mark["color"]>("Midnight");
  const [width, setWidth] = useState(3);
  const [text, setText] = useState("");
  const [cursor, setCursor] = useState<Point>([400, 250]);
  const [focused, setFocused] = useState(false);
  const [warning, setWarning] = useState("");
  const [preview, setPreview] = useState<Mark>();
  const [undo, setUndo] = useState<Board[]>([]);
  const [redo, setRedo] = useState<Board[]>([]);
  const pending = useRef<{ pointer: number | null; mark: Mark } | null>(null);
  const hint = useId();
  const count = board.marks.reduce((n, m) => n + m.points.length, 0);
  function cancel() {
    pending.current = null;
    setPreview(undefined);
    setWarning("");
  }
  function commit(next: Board) {
    cancel();
    setUndo((list) => [board, ...list].slice(0, 60));
    setRedo([]);
    onChange(next);
  }
  function history(reverse: boolean) {
    cancel();
    const [next, ...rest] = reverse ? undo : redo;
    if (!next) return;
    setUndo(reverse ? rest : [board, ...undo]);
    setRedo(reverse ? [board, ...redo] : rest);
    onChange(next);
  }
  function erase(index: number) {
    if (board.marks[index])
      commit({ ...board, marks: board.marks.filter((_, i) => i !== index) });
  }
  function start(point: Point, pointer: number | null) {
    cancel();
    if (tool === "Eraser") return;
    if (tool === "Text" && !text.trim()) {
      setWarning("Enter a label before placing it on the board.");
      return;
    }
    if (board.marks.length >= maxMarks || count >= maxPoints) {
      setWarning("Board full. Erase an annotation first.");
      return;
    }
    const mark: Mark = {
      tool,
      color,
      width,
      points: [point],
      ...(tool === "Text" ? { text: text.trim() } : {}),
    };
    pending.current = { pointer, mark };
    setPreview(mark);
  }
  function move(point: Point, pointer: number | null) {
    if (pending.current?.pointer !== pointer) return;
    const next = advance(pending.current.mark, point);
    if (next.points.length + count > maxPoints) {
      setWarning("Board full. Erase an annotation first.");
      return;
    }
    pending.current.mark = next;
    setPreview(next);
  }
  function finish(point: Point, pointer: number | null) {
    if (pending.current?.pointer !== pointer) return;
    move(point, pointer);
    const { mark } = pending.current;
    cancel();
    const [a, b] = mark.points;
    if (
      mark.tool !== "Pen" &&
      mark.tool !== "Text" &&
      (!b ||
        (mark.tool === "Line"
          ? a[0] === b[0] && a[1] === b[1]
          : a[0] === b[0] || a[1] === b[1]))
    ) {
      setWarning("Drag across the board to draw a shape.");
      return;
    }
    commit({ ...board, marks: [...board.marks, mark] });
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    if (tool === "Eraser") {
      const hit = (e.target as Element).closest("[data-ink]");
      if (hit) erase(Number(hit.getAttribute("data-ink")));
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setFocused(false);
    start(coordinates(e), e.pointerId);
  }
  function key(e: KeyboardEvent<SVGSVGElement>) {
    const step = e.shiftKey ? 1 : 10;
    const dx =
      e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
    const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
    const mod = e.metaKey || e.ctrlKey;
    if (dx || dy) {
      const point = clamp(cursor[0] + dx, cursor[1] + dy);
      setCursor(point);
      move(point, null);
    } else if (e.key === " " || e.key === "Enter") {
      if (!e.repeat) {
        if (tool === "Eraser")
          setWarning("Choose an annotation from the list below to erase it.");
        else if (pending.current) finish(cursor, null);
        else {
          start(cursor, null);
          if (tool === "Text") finish(cursor, null);
        }
      }
    } else if (e.key === "Escape") cancel();
    else if (mod && e.key.toLowerCase() === "z") history(!e.shiftKey);
    else if (mod && e.key.toLowerCase() === "y") history(false);
    else return;
    e.preventDefault();
    e.stopPropagation();
    setFocused(true);
  }
  return (
    <div className={styles.board}>
      <div className={styles.actions} role="group" aria-label="Drawing tools">
        {([...shapes, "Eraser"] as const).map((name) => {
          const Icon = icons[name];
          return (
            <button
              key={name}
              type="button"
              aria-pressed={name === tool}
              onClick={() => {
                cancel();
                setTool(name);
              }}
            >
              <Icon size={16} aria-hidden />
              {name}
            </button>
          );
        })}
      </div>
      <div className={styles.grid}>
        <label>
          Diagram
          <select
            value={board.diagram}
            onChange={(e) =>
              commit({ ...board, diagram: e.target.value as Board["diagram"] })
            }
          >
            {diagrams.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label>
          Ink color
          <select
            value={color}
            onChange={(e) => setColor(e.target.value as Mark["color"])}
          >
            {Object.keys(ink).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Thickness · {width}
          <input
            type="range"
            min={1}
            max={10}
            value={width}
            onChange={(e) => setWidth(Number(e.target.value))}
          />
        </label>
      </div>
      {tool === "Text" && (
        <div>
          <label>
            Math or text label
            <input
              type="text"
              maxLength={100}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="x² + y² = 25"
            />
          </label>
          <div className={styles.actions}>
            {["²", "³", "√", "π", "θ", "°", "±", "×", "÷", "≤", "≥", "≠"].map(
              (symbol) => (
                <button
                  type="button"
                  key={symbol}
                  onClick={() => setText((t) => (t + symbol).slice(0, 100))}
                >
                  {symbol}
                </button>
              ),
            )}
          </div>
        </div>
      )}
      <div className={styles.actions}>
        <button
          type="button"
          onClick={() => history(true)}
          disabled={!undo.length}
        >
          <Undo2 size={16} aria-hidden />
          Undo
        </button>
        <button
          type="button"
          onClick={() => history(false)}
          disabled={!redo.length}
        >
          <Redo2 size={16} aria-hidden />
          Redo
        </button>
        <button
          type="button"
          onClick={() => commit({ ...board, marks: [] })}
          disabled={!board.marks.length}
        >
          Clear annotations
        </button>
      </div>
      <p id={hint}>
        Drag to draw. Use arrow keys to move, Shift for fine adjustments, Enter
        to start and finish, and Escape to cancel. Erase by tapping a mark or
        using the list.
      </p>
      <svg
        viewBox="0 0 800 500"
        tabIndex={0}
        role="application"
        aria-label="Whiteboard drawing area"
        aria-describedby={hint}
        className={styles.sheet}
        data-editing="true"
        data-erasing={tool === "Eraser"}
        onPointerDown={down}
        onPointerMove={(e) => move(coordinates(e), e.pointerId)}
        onPointerUp={(e) => finish(coordinates(e), e.pointerId)}
        onPointerCancel={cancel}
        onKeyDown={key}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          if (pending.current?.pointer === null) cancel();
        }}
      >
        <BoardArtwork board={board} prompt={prompt} />
        {preview && <MarkShape mark={preview} />}
        {focused && (
          <circle
            cx={cursor[0]}
            cy={cursor[1]}
            r={8}
            fill="#ffbd3c"
            stroke="#142443"
            strokeWidth={2}
            pointerEvents="none"
          />
        )}
      </svg>
      {warning && <p role="alert">{warning}</p>}
      <span role="status">
        {board.marks.length} annotations
        {focused
          ? " · Cursor " + cursor.join(", ") + (preview ? " · Drawing" : "")
          : ""}
      </span>
      {board.marks.length > 0 && (
        <details open={tool === "Eraser" ? true : undefined}>
          <summary>Erase individual annotations</summary>
          <div className={styles.actions}>
            {board.marks.map((m, i) => (
              <button key={i} type="button" onClick={() => erase(i)}>
                Erase {i + 1} · {m.color} {m.tool}{" "}
                {m.text || "at " + m.points[0].join(", ")}
              </button>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
