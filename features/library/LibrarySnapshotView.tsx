import {
  ink,
  type Board,
  type Mark,
  type LibrarySnapshot,
} from "@/lib/domain/personal-library";
import { SAT_SKILLS } from "@/lib/domain/sat-skills";
import styles from "./Library.module.css";

export function MarkShape({ mark }: { mark: Mark }) {
  const [[x, y], [x2, y2] = [x, y]] = mark.points;
  const color = ink[mark.color];
  if (mark.tool === "Text") {
    // Keep labels readable even when placed against a board edge.
    const size = 16 + mark.width * 2;
    const lineHeight = size + 5;
    const columns = Math.floor(750 / (size * 0.64));
    const characters = Array.from(mark.text ?? "");
    const rows = Math.ceil(characters.length / columns);
    const left = Math.min(
      x,
      790 - Math.min(characters.length, columns) * size * 0.64,
    );
    const top = Math.min(Math.max(size, y), 488 - (rows - 1) * lineHeight);
    return (
      <text fill={color} fontSize={size} fontFamily="monospace">
        {Array.from({ length: rows }, (_, i) => (
          <tspan key={i} x={left} y={top + i * lineHeight}>
            {characters.slice(i * columns, (i + 1) * columns).join("")}
          </tspan>
        ))}
      </text>
    );
  }
  const w = Math.abs(x2 - x),
    h = Math.abs(y2 - y);
  return (
    <g
      stroke={color}
      fill="none"
      strokeWidth={mark.width}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {mark.tool === "Pen" &&
        (mark.points.length === 1 ? (
          <circle cx={x} cy={y} r={mark.width / 2} fill={color} stroke="none" />
        ) : (
          <polyline points={mark.points.join(" ")} />
        ))}
      {mark.tool === "Line" && <line x1={x} y1={y} x2={x2} y2={y2} />}
      {mark.tool === "Rectangle" && (
        <rect x={Math.min(x, x2)} y={Math.min(y, y2)} width={w} height={h} />
      )}
      {mark.tool === "Triangle" && (
        <polygon
          points={[
            [x, y2],
            [(x + x2) / 2, y],
            [x2, y2],
          ].join(" ")}
        />
      )}
      {mark.tool === "Ellipse" && (
        <ellipse cx={(x + x2) / 2} cy={(y + y2) / 2} rx={w / 2} ry={h / 2} />
      )}
    </g>
  );
}

export function BoardArtwork({
  board,
  prompt,
}: {
  board: Board;
  prompt: string;
}) {
  const lines =
    prompt
      .trim()
      .replace(/\s+/g, " ")
      .match(/.{1,76}(?:\s|$)|.{1,76}/gu) ?? [];
  return (
    <>
      <g stroke="#d4dce9" fill="none" strokeWidth="1">
        {(board.diagram === "Grid" || board.diagram === "Axes") &&
          Array.from({ length: 31 }, (_, i) => (
            <path
              key={i}
              d={
                "M" +
                25 * (i + 1) +
                " 0v500" +
                (i < 19 ? "M0 " + 25 * (i + 1) + "h800" : "")
              }
            />
          ))}
        <g stroke="#536687" strokeWidth="2.5">
          {board.diagram === "Axes" && (
            <path d="M20 250H780l-12 -8m12 8l-12 8M400 480V20l-8 12m8 -12l8 12" />
          )}
          {board.diagram === "Right triangle" && (
            <path d="M160 405V115L640 405ZM160 385h20v20" />
          )}
          {board.diagram === "Circle" && (
            <>
              <circle cx="400" cy="265" r="172" />
              <path d="M400 265H572" />
              <circle cx="400" cy="265" r="3" />
            </>
          )}
        </g>
      </g>
      {lines.length > 0 && (
        <g>
          <rect
            x="10"
            y="10"
            width="780"
            height={Math.min(lines.length, 8) * 22 + 12}
            rx="5"
            fill="#fff"
            fillOpacity=".9"
          />
          {lines.slice(0, 8).map((line, i) => (
            <text
              key={i}
              x="20"
              y={32 + 22 * i}
              fontFamily="monospace"
              fontSize="16"
              fill="#142443"
            >
              {line}
              {i === 7 && lines.length > 8 ? "…" : ""}
            </text>
          ))}
        </g>
      )}
      {board.marks.map((mark, i) => (
        <g key={i} data-ink={i}>
          <MarkShape mark={mark} />
        </g>
      ))}
    </>
  );
}

export function skillName(skill: string) {
  return SAT_SKILLS.find((s) => s.id === skill)?.label || "";
}

export function LibrarySnapshotView({
  snapshot,
}: {
  snapshot: LibrarySnapshot;
}) {
  const { title, version, category, skill, text, example, source, board } =
    snapshot;
  return (
    <article className={styles.snapshot}>
      <h4>{title}</h4>
      <small>
        {["Version " + version, category, skillName(skill)]
          .filter(Boolean)
          .join(" · ")}
      </small>
      {text && <p>{text}</p>}
      {board && (
        <>
          <svg
            viewBox="0 0 800 500"
            className={styles.sheet}
            role="img"
            aria-label={
              title +
              ", " +
              board.diagram +
              ", " +
              board.marks.length +
              " annotations"
            }
          >
            <BoardArtwork board={board} prompt={text} />
          </svg>
          {board.marks.length > 0 && (
            <details>
              <summary>Board annotations</summary>
              <ol>
                {board.marks.map((m, i) => (
                  <li key={i}>
                    {m.color} {m.tool} at {m.points[0].join(", ")}
                    {m.points.length > 1 &&
                      " to " + m.points[m.points.length - 1].join(", ")}{" "}
                    {m.text}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </>
      )}
      {example && (
        <p>
          <strong>Worked example</strong>
          <br />
          {example}
        </p>
      )}
      {source && (
        <a href={source} target="_blank" rel="noopener noreferrer">
          Open source in new tab
        </a>
      )}
    </article>
  );
}
