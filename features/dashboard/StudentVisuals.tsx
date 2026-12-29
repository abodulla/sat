import { Sparkles } from "lucide-react";
import { useId } from "react";
import { displayDate } from "@/lib/client/format";
import { type TestRecord, sumScore } from "@/lib/core";

export function SlopeIllustration() {
  const id = useId();
  return (
    <>
      <svg className="study-slope" viewBox="0 0 528 220" aria-hidden>
        <defs>
          <pattern
            id={id}
            width="26"
            height="26"
            y="6"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M26 0H0V26"
              fill="none"
              stroke="currentColor"
              opacity=".3"
              strokeWidth="1.5"
            />
          </pattern>
        </defs>
        <rect width="528" height="220" fill={`url(#${id})`} />
        <path d="M0 162H528 M182 0V220" stroke="currentColor" opacity=".72" />
        <path
          d="M182 136H390V32"
          fill="currentColor"
          fillOpacity=".14"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path d="M14 220L454 0" stroke="currentColor" strokeWidth="4" />
        <g fill="currentColor" stroke="white" strokeWidth="3">
          <circle cx="182" cy="136" r="7" />
          <circle cx="390" cy="32" r="7" />
        </g>
        <rect
          x="16"
          y="28"
          width="114"
          height="36"
          fill="var(--ov-paper)"
          rx="10"
          stroke="var(--ov-line)"
        />
        <g fontSize="14" fill="currentColor" fontWeight="600">
          <text fontSize="18" x="30" y="52">
            y = ½x + 1
          </text>
          <text x="134" y="123" fill="var(--ov-ink)">
            (0, 1)
          </text>
          <text x="405" y="47" fill="var(--ov-ink)">
            (8, 5)
          </text>
          <text x="274" y="152">
            +8
          </text>
          <text x="398" y="92">
            +4
          </text>
        </g>
      </svg>
      <svg className="study-slope-compact" viewBox="0 0 252 86" aria-hidden>
        <defs>
          <pattern
            id={id + "-grid"}
            width="12"
            height="12"
            y="4"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M12 0H0V12"
              fill="none"
              stroke="currentColor"
              opacity=".35"
            />
          </pattern>
        </defs>
        <rect width="252" height="86" fill={`url(#${id}-grid)`} />
        <path d="M0 76H252 M84 0V86" stroke="currentColor" opacity=".8" />
        <path
          d="M84 64H180V16"
          fill="currentColor"
          fillOpacity=".14"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <path d="M40 86L212 0" stroke="currentColor" strokeWidth="2.5" />
        <g fill="currentColor" stroke="white" strokeWidth="2">
          <circle cx="84" cy="64" r="4" />
          <circle cx="180" cy="16" r="4" />
        </g>
        <g fontSize="12" fill="currentColor" fontWeight="600">
          <text x="4" y="20">
            y = ½x + 1
          </text>
          <text x="125" y="59">
            +8
          </text>
          <text x="186" y="44">
            +4
          </text>
        </g>
      </svg>
    </>
  );
}

export function WeeklyGoal({
  minutes,
  target,
}: {
  minutes: number;
  target: number;
}) {
  const percent = target
    ? Math.min(100, Math.round((minutes / target) * 100))
    : 0;
  return (
    <div className="study-goal-art">
      <svg className="study-airplane" viewBox="0 0 505 218" aria-hidden>
        {Array.from({ length: 11 }, (_, i) => (
          <path
            key={i}
            d="M-10 144C134 171 258 -14 522 44"
            transform={`translate(0 ${i * 6})`}
            fill="none"
            stroke="currentColor"
            opacity=".34"
          />
        ))}
        <path d="M65 56L130 31L106 94L93 68Z" fill="#4187ff" />
        <path d="M65 56L130 31L93 68Z" fill="white" />
        <path d="M94 68L130 31L101 76L91 83Z" fill="#205ac0" />
      </svg>
      <Sparkles size={22} aria-hidden />
      <div
        className="study-goal"
        role="img"
        aria-label={
          target
            ? `${percent}% of weekly goal, ${minutes} of ${target} minutes in the last seven days`
            : "No weekly goal set"
        }
      >
        <svg viewBox="0 0 168 168" aria-hidden>
          <circle
            cx="84"
            cy="84"
            r="78"
            fill="var(--ov-paper)"
            stroke="currentColor"
            strokeOpacity=".2"
            strokeWidth="11"
          />
          {percent > 0 && (
            <circle
              cx="84"
              cy="84"
              r="78"
              fill="none"
              stroke="currentColor"
              pathLength="100"
              strokeDasharray="100"
              strokeDashoffset={100 - percent}
              strokeLinecap="round"
              strokeWidth="11"
              transform="rotate(-90 84 84)"
            />
          )}
        </svg>
        <strong>{target ? percent + "%" : "—"}</strong>
        <span>Weekly goal</span>
      </div>
    </div>
  );
}

export function StudentTrend({ tests }: { tests: TestRecord[] }) {
  const id = useId();
  const recent = tests.slice(-12);
  if (!recent.length) return null;
  const values = recent.map(sumScore);
  const min = Math.min(...values),
    max = Math.max(...values);
  const range = Math.max(100, max - min);
  const points = recent.map(({ date }, i) => ({
    x: recent.length === 1 ? 240 : 5 + (i * 470) / (recent.length - 1),
    y: 50 - ((values[i] - (min + max) / 2) * 78) / range,
    date,
    value: values[i],
  }));
  const last = points.at(-1)!;
  // Keep each segment within its observed score range, including tied results.
  const line = points.reduce((path, { x, y }, i) => {
    if (!i) return `M${x},${y}`;
    const prev = points[i - 1];
    const mid = (prev.x + x) / 2;
    return path + ` C${mid},${prev.y} ${mid},${y} ${x},${y}`;
  }, "");
  const labels = Math.min(4, recent.length);
  return (
    <figure
      className="study-trend"
      role="img"
      aria-label={`SAT results in test order: ${points.map((p) => displayDate(p.date) + ", " + p.value).join("; ")}`}
    >
      <svg viewBox="0 0 480 100" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".32" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
          </linearGradient>
        </defs>
        <path
          d="M0 2H480 M0 33H480 M0 64H480 M0 95H480"
          stroke="var(--ov-line)"
        />
        {points.length > 1 && (
          <>
            <path d={line + " V100H5Z"} fill={`url(#${id})`} />
            <path
              d={line}
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
              pathLength="100"
              className="sat-chart-draw"
            />
          </>
        )}
      </svg>
      <span style={{ left: (last.x / 480) * 100 + "%", top: last.y + "px" }} />
      <figcaption>
        {Array.from({ length: labels }, (_, i) => {
          const index = Math.round(
            (i * (recent.length - 1)) / Math.max(labels - 1, 1),
          );
          const point = points[index];
          return (
            <time
              key={index}
              dateTime={point.date}
              style={{ left: (point.x / 480) * 100 + "%" }}
            >
              {new Date(point.date + "T12:00:00Z").toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                timeZone: "UTC",
              })}
            </time>
          );
        })}
      </figcaption>
    </figure>
  );
}
