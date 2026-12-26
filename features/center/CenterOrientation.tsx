"use client";
import { useScopedResource } from "@/features/connections/useScopedResource";

export function CenterOrientation({
  accountId,
  studentId,
}: {
  accountId: string;
  studentId: string;
}) {
  const { value, error, update, busy } = useScopedResource<{
    entries: {
      tasks: boolean[];
      revision: string;
      key: string;
      name: string;
      branch: string;
      center: string;
    }[];
  }>(accountId, "/api/center/updates?student=" + encodeURIComponent(studentId));
  if (error)
    return (
      <button
        className="btn secondary"
        type="button"
        onClick={() => void update()}
      >
        Retry center orientation
      </button>
    );
  if (!value?.entries.length) return null;
  return (
    <section className="card family-insight">
      <h3>Family orientation</h3>
      {value.entries.map((e) => (
        <details key={e.key}>
          <summary>
            {e.name} · {e.center} · {e.branch}
          </summary>
          <p>
            Check these together before the first session. Your progress is
            saved for this enrollment.
          </p>
          {[
            "Confirm the branch and room with your learner.",
            "Compare class times with the study calendar.",
            "Agree on a travel plan and materials.",
          ].map((text, index) => (
            <label key={text} style={{ display: "block" }}>
              <input
                type="checkbox"
                disabled={busy}
                checked={e.tasks[index]}
                onChange={(event) =>
                  void update({
                    key: e.key,
                    revision: e.revision,
                    index,
                    done: event.target.checked,
                  })
                }
              />{" "}
              {text}
            </label>
          ))}
        </details>
      ))}
    </section>
  );
}
