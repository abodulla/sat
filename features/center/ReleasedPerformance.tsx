"use client";
import {
  centerPerformance,
  type CenterRoomSummary,
} from "@/lib/domain/consent-summaries";

export function ReleasedPerformance({ rooms }: { rooms: CenterRoomSummary[] }) {
  const combined = centerPerformance(rooms);
  if (!rooms.length) return null;
  return (
    <section
      className="card family-insight"
      aria-label="Released grades"
      style={{ minWidth: 0, overflowWrap: "anywhere" }}
    >
      <h3>Released grades</h3>
      <p role="status">
        {combined ? (
          <>
            <strong>{combined.accuracy}%</strong> · {combined.earned} of{" "}
            {combined.possible} points · {combined.graded} graded ·{" "}
            {combined.ungraded} ungraded
          </>
        ) : (
          "No classroom meets the minimum group size yet."
        )}
      </p>
      <p className="muted">
        Accuracy uses total points earned divided by possible points, rounded to
        the nearest percent. Only the latest eligible result counts. We exclude
        withheld grades and classes with fewer than three graded learners.
      </p>
      <div className="center-class-grid">
        {rooms.map(({ id, name, branch, performance: p }) => (
          <article key={id}>
            <h4>{name}</h4>
            <small>{branch?.name ?? "No branch assigned"}</small>
            {p ? (
              <p>
                {p.accuracy}% · {p.earned}/{p.possible} points
                <br />
                {p.graded} graded · {p.ungraded} ungraded
              </p>
            ) : (
              <p className="muted">Below the reporting threshold</p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
