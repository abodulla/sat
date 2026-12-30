"use client";
import { dynamicWorkspaceEnabled } from "@/lib/domain/workspace-experience";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import type { useStudentAppearance } from "@/features/studio/appearance/useStudentAppearance";
import { overviewOrder, sectionId } from "@/lib/domain/overview";

const labels = {
  focus: "Next focus",
  score: "SAT score",
  studyPlan: "Today’s study plan",
  progress: "Overall progress",
  quickActions: "Quick actions",
  activity: "Activity",
  performance: "Topic accuracy and study time",
  classrooms: "Classroom assignments",
  classroomResults: "Grades and feedback",
  recentResults: "Recent scores and insights",
};

export function StudentCards({
  settings,
  dynamic,
}: {
  settings: ReturnType<typeof useStudentAppearance>;
  dynamic: boolean;
}) {
  const { access, appearance, busy, conflict, error } = settings;
  const [draft, edit] = useState<{
    order: string[] | null;
    revision: number;
  }>();
  const [notice, notify] = useState("");
  if (!access || !settings.allowed("dashboard")) return null;
  const { revision, values } = access.preferences;
  const current = draft ? draft.order : values.dashboardLayout;
  const stale = conflict || (draft && draft.revision !== revision);
  const order = overviewOrder(
    dynamic,
    appearance.dashboard,
    current?.map((id) => id.replace(/^hide-/, "")),
  ).sections.filter((key) => key !== "heading");
  const ids = order.map(sectionId);
  const rows = ids.map((id) =>
    current?.includes("hide-" + id) ? "hide-" + id : id,
  );
  const visible = rows.filter((id) => !id.startsWith("hide-")).length;
  function change(order: string[] | null) {
    edit({ order, revision });
    notify("");
  }
  function move(from: number, to: number) {
    const next = [...rows];
    [next[from], next[to]] = [next[to], next[from]];
    change(next);
  }
  return (
    <details className="ov-card ov-preferences">
      <summary>Customize overview cards</summary>
      <p>
        Choose which cards to show and move them up or down.
        {dynamicWorkspaceEnabled && " A custom order applies to both workspaces."} Some cards need recorded activity.
      </p>
      {error && <p role="alert">{error}</p>}
      {stale && (
        <p role="alert">
          These preferences changed.{" "}
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              edit(undefined);
              void settings.load();
            }}
          >
            Reload preferences
          </button>
        </p>
      )}
      <fieldset disabled={busy || stale}>
        <legend className="studio-sr">
          Overview card order and visibility
        </legend>
        {order.map((key, i) => (
          <div className="ov-actions" key={key}>
            <label>
              <input
                type="checkbox"
                checked={ids[i] === rows[i]}
                disabled={visible === 1 && ids[i] === rows[i]}
                onChange={(e) =>
                  change(
                    rows.map((id, j) =>
                      i === j
                        ? e.target.checked
                          ? ids[i]
                          : "hide-" + ids[i]
                        : id,
                    ),
                  )
                }
              />
              {labels[key]}
            </label>
            <button
              type="button"
              className="btn ghost"
              disabled={i === 0}
              aria-label={"Move " + labels[key] + " up"}
              onClick={() => move(i, i - 1)}
            >
              <ArrowUp size={16} />
            </button>
            <button
              type="button"
              className="btn ghost"
              disabled={i === order.length - 1}
              aria-label={"Move " + labels[key] + " down"}
              onClick={() => move(i, i + 1)}
            >
              <ArrowDown size={16} />
            </button>
          </div>
        ))}
        <div className="ov-actions">
          <button
            className="btn primary"
            type="button"
            disabled={!draft}
            onClick={async () => {
              if (draft && (await settings.save(appearance, draft.order))) {
                edit(undefined);
                notify("Overview cards saved.");
              }
            }}
          >
            Save cards
          </button>
          <button
            className="btn ghost"
            type="button"
            onClick={() => change(null)}
          >
            Use layout defaults
          </button>
          {draft && (
            <button
              className="btn ghost"
              type="button"
              onClick={() => edit(undefined)}
            >
              Cancel
            </button>
          )}
        </div>
      </fieldset>
      <p role="status">{notice}</p>
    </details>
  );
}
