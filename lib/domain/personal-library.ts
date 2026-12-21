import { reject } from "../server/errors.ts";
import { SAT_SKILLS } from "./sat-skills.ts";

export const libraryKinds = [
  "handbook",
  "formula",
  "grammar",
  "board",
] as const;
export const ink = {
  Midnight: "#142443",
  Blue: "#1254c0",
  Red: "#aa2241",
  Green: "#00644a",
  Purple: "#7733a8",
};
export const shapes = [
  "Pen",
  "Line",
  "Rectangle",
  "Triangle",
  "Ellipse",
  "Text",
] as const;
export const diagrams = [
  "Blank",
  "Grid",
  "Axes",
  "Right triangle",
  "Circle",
] as const;
export type Point = [number, number];
export type Mark = {
  tool: (typeof shapes)[number];
  color: keyof typeof ink;
  width: number;
  points: Point[];
  text?: string;
};
export type Board = { diagram: (typeof diagrams)[number]; marks: Mark[] };
export type LibraryKind = (typeof libraryKinds)[number];
export type LibraryContent = {
  title: string;
  kind: LibraryKind;
  category: string;
  skill: string;
  source: string;
  text: string;
  example: string;
  board?: Board;
};
type Revision = { id: string; version: number };
export type LibraryEntry = Revision &
  LibraryContent & { notes: string; updatedAt: string };
export type LibrarySnapshot = Revision &
  Omit<LibraryContent, "kind"> & { kind: Exclude<LibraryKind, "handbook"> };
export type LibraryRecords = { entries: LibraryEntry[]; retired: string[] };
export const maxMarks = 250;
export const maxPoints = 12000;
const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
function field(v: unknown, max: number, label: string, required = false) {
  if (typeof v !== "string" || v.length > max || (required && !v.trim()))
    reject("Check " + label + " (up to " + max + " characters).");
  return v.trim();
}
function point(v: unknown): Point {
  if (
    !Array.isArray(v) ||
    v.length !== 2 ||
    !v.every((n, i) => Number.isInteger(n) && n >= 0 && n <= (i ? 500 : 800))
  )
    reject("Keep your drawing inside the board.");
  return [v[0], v[1]];
}
function drawing(v: unknown): Board {
  if (
    !object(v) ||
    !diagrams.some((d) => v.diagram === d) ||
    !Array.isArray(v.marks) ||
    v.marks.length > maxMarks
  )
    reject(
      "Choose a diagram and use up to " + maxMarks + " annotations per board.",
    );
  let count = 0;
  const marks = v.marks.map((value: unknown): Mark => {
    if (
      !object(value) ||
      !shapes.some((t) => value.tool === t) ||
      typeof value.color !== "string" ||
      !Object.hasOwn(ink, value.color) ||
      typeof value.width !== "number" ||
      !Number.isInteger(value.width) ||
      value.width < 1 ||
      value.width > 10 ||
      !Array.isArray(value.points) ||
      !value.points.length ||
      (value.tool !== "Pen" &&
        value.points.length !== (value.tool === "Text" ? 1 : 2))
    )
      reject("Check the drawing tools and coordinates.");
    count += value.points.length;
    if (count > maxPoints)
      reject("This board is full. Remove a stroke before saving.");
    return {
      tool: value.tool as Mark["tool"],
      color: value.color as Mark["color"],
      width: value.width,
      points: value.points.map(point),
      ...(value.tool === "Text"
        ? { text: field(value.text, 100, "annotation text", true) }
        : {}),
    };
  });
  return { diagram: v.diagram as Board["diagram"], marks };
}
function safeSource(source: string) {
  if (
    !source ||
    /^\/\?view=(concepts#lesson-[\w.-]+|question-bank&question=[\w.%:-]+(?:&section=(?:rw|math)&category=[\w.%()+!~*-]+)?)$/.test(
      source,
    )
  )
    return source;
  if (/^https:\/\//.test(source)) {
    try {
      const url = new URL(source);
      if (url.protocol === "https:" && !url.username && !url.password)
        return url.href;
    } catch {
      /* Reject malformed sources below. */
    }
  }
  reject("Use an HTTPS link or a saved SAT Studio source.");
}
function content(v: unknown): LibraryContent {
  if (!object(v) || !libraryKinds.some((kind) => v.kind === kind))
    reject("Choose a book or board.");
  const kind = v.kind as LibraryKind;
  const skill = field(v.skill, 80, "skill");
  if (skill && !SAT_SKILLS.some((item) => item.id === skill))
    reject("Choose a listed SAT skill.");
  const board = kind === "board" ? drawing(v.board) : undefined;
  const text = field(v.text, 4000, "rule or note", !board);
  if (board && !board.marks.length && board.diagram === "Blank" && !text)
    reject("Add an annotation, diagram or question first.");
  return {
    kind,
    title: field(v.title, 120, "title", true),
    category: field(v.category, 80, "category"),
    skill,
    source: safeSource(field(v.source, 500, "source")),
    text,
    example: field(v.example, 3000, "example"),
    ...(board ? { board } : {}),
  };
}

// Reconstruct nested fields too: private notes and arbitrary client metadata never leave the library.
export function snapshotOf(entry: LibraryEntry): LibrarySnapshot {
  const safe = content(entry);
  if (safe.kind === "handbook") reject("Handbook entries are private.", 403);
  return { ...safe, kind: safe.kind, id: entry.id, version: entry.version };
}

export function updateLibrary(
  previous: LibraryRecords | null,
  input: Record<string, unknown>,
  now: string,
) {
  const state = previous ?? { entries: [], retired: [] };
  const { action, id, version } = input;
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) ||
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 0 ||
    (action !== "save" && action !== "delete")
  )
    reject("Choose a valid entry and action.");
  const old = state.entries.find((e) => e.id === id);
  const others = state.entries.filter((e) => e.id !== id);
  if (action === "delete") {
    if (!old || version !== old.version)
      reject("This entry changed or was removed. Refresh the library.", 409);
    return { entries: others, retired: [...state.retired, id] };
  }
  const item = {
    ...content(input.entry),
    notes: field(
      (input.entry as Record<string, unknown>).notes,
      4000,
      "private notes",
    ),
  };
  if (
    old?.version !== version &&
    (old || version || state.retired.includes(id))
  ) {
    // A retry after the server saved but its response was lost is safe only for identical data.
    if (
      old &&
      old.version === version + 1 &&
      JSON.stringify(item) ===
        JSON.stringify({ ...content(old), notes: old.notes })
    )
      return state;
    reject(
      "This entry changed or was removed. Refresh the library or save a new copy.",
      409,
    );
  }
  if (old && (old.kind === "board") !== (item.kind === "board"))
    reject("Keep board drawings separate from book entries.");
  const next: LibraryRecords = {
    entries: [{ ...item, id, version: version + 1, updatedAt: now }, ...others],
    retired: state.retired,
  };
  if (
    next.entries.length > 400 ||
    new TextEncoder().encode(JSON.stringify(next.entries)).length > 2000000
  )
    reject(
      "Library full. Remove an entry or simplify a board before saving.",
      413,
    );
  return next;
}
