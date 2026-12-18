"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useState, type FormEvent } from "react";
import type { Data } from "@/lib/domain/types";
import { latestTest } from "@/lib/domain/scores";
import type { ScoreScenario } from "@/lib/domain/score-planner";
import { request } from "@/lib/client/api";

export function ScorePlannerPanel({
  data,
  onLogTest,
  onAddTask,
}: {
  data: Data;
  onLogTest: () => void;
  onAddTask: (title: string, category?: string) => void;
}) {
  const { t: ui } = useInterfaceLanguage();
  const baseline = latestTest(data.tests);
  const [plannedRW, setPlannedRW] = useState(String(baseline?.rw ?? ""));
  const [plannedMath, setPlannedMath] = useState(String(baseline?.math ?? ""));
  const [scenario, setScenario] = useState<ScoreScenario | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!baseline || busy) return;
    setBusy(true);
    setError("");
    setScenario(null);
    try {
      const result = await request<ScoreScenario>("/api/score-plan", "POST", {
        baselineRW: baseline.rw,
        baselineMath: baseline.math,
        plannedRW: Number(plannedRW),
        plannedMath: Number(plannedMath),
        target: data.target,
      });
      setScenario(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to calculate scenario.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-label={ui("What-if SAT score planner")} style={{ marginBottom: 18 }}>
      <div className="card-title">
        <h3>{ui("What-if score planner")}</h3>
        <span className="tag">{ui("SCENARIO ONLY")}</span>
      </div>
      <p className="muted">
        {ui("Test different Reading & Writing and Math goals. This is arithmetic based on scores you enter—not a prediction or official SAT scoring model.")}
      </p>
      {!baseline ? (
        <div>
          <p>{ui("Log a practice-test score first to set your starting point.")}</p>
          <button className="btn primary" type="button" onClick={onLogTest}>
            {ui("Log a baseline test")}
          </button>
        </div>
      ) : (
        <>
          <p className="muted">
            {ui("Latest recorded test:")} {baseline.rw + baseline.math} {ui("total (")}{baseline.rw} {ui("Reading & Writing +")} {baseline.math} {ui("Math). Your target is")} {data.target}.
          </p>
          <form onSubmit={(event) => void calculate(event)}>
            <div className="grid two-col">
              <label className="field">
                <span>{ui("Planned Reading & Writing score")}</span>
                <input
                  type="number"
                  min={200}
                  max={800}
                  step={10}
                  required
                  value={plannedRW}
                  onChange={(event) => {
                    setPlannedRW(event.target.value);
                    setScenario(null);
                  }}
                />
              </label>
              <label className="field">
                <span>{ui("Planned Math score")}</span>
                <input
                  type="number"
                  min={200}
                  max={800}
                  step={10}
                  required
                  value={plannedMath}
                  onChange={(event) => {
                    setPlannedMath(event.target.value);
                    setScenario(null);
                  }}
                />
              </label>
            </div>
            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? ui("Calculating…") : ui("Compare score scenario")}
            </button>
          </form>
          {error && <p role="alert" className="muted">{error}</p>}
          {scenario && (
            <div aria-live="polite" style={{ marginTop: 18 }}>
              <div className="academy-metrics">
                <div>
                  <span className="muted">{ui("Scenario total")}</span>
                  <strong style={{ display: "block", fontSize: 24 }}>
                    {scenario.planned.total}
                  </strong>
                </div>
                <div>
                  <span className="muted">{ui("Change from baseline")}</span>
                  <strong style={{ display: "block", fontSize: 24 }}>
                    {scenario.changes.total > 0 ? "+" : ""}{scenario.changes.total}
                  </strong>
                </div>
                <div>
                  <span className="muted">{ui("Points below target")}</span>
                  <strong style={{ display: "block", fontSize: 24 }}>
                    {scenario.plannedGap}
                  </strong>
                </div>
              </div>
              <p>
                {scenario.reachesTarget
                  ? ui("This scenario meets or exceeds your target.")
                  : `This scenario is ${scenario.plannedGap} points below your target.`}
              </p>
              {(scenario.changes.rw > 0 || scenario.changes.math > 0) && (
                <div className="academy-row" style={{ flexWrap: "wrap", marginTop: 12 }}>
                  {scenario.changes.rw > 0 && (
                    <button
                      className="btn secondary small"
                      type="button"
                      onClick={() => onAddTask(
                        `Work toward Reading & Writing ${scenario.planned.rw}`,
                        "General",
                      )}
                    >
                      {ui("Add Reading & Writing goal")}
                    </button>
                  )}
                  {scenario.changes.math > 0 && (
                    <button
                      className="btn secondary small"
                      type="button"
                      onClick={() => onAddTask(
                        `Work toward Math ${scenario.planned.math}`,
                        "General",
                      )}
                    >
                      {ui("Add Math goal")}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
