"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { validScore, validTarget } from "@/lib/domain/scores";
import type { BaselineDraft } from "./ReportedBaselineFields";

/** Position scores on the SAT scale. Never interpolate an expected result. */
export function ScoreGoal({ target, previous }: { target: string; previous?: BaselineDraft }) {
  const { t: ui } = useInterfaceLanguage();
  const goal = Number(target);
  const rw = Number(previous?.rw);
  const math = Number(previous?.math);
  const score = validScore(rw) && validScore(math) ? rw + math : null;
  const position = (points: number) => ((points - 400) / 1200) * 100 + "%";
  return (
    <div className="score-goal">
      <div aria-hidden="true">
        400
        <div className="score-goal__track">
          {validTarget(goal) && <span style={{ width: position(goal) }} />}
          {score !== null && <i style={{ left: position(score) }} />}
        </div>
        1600
      </div>
      <small role="status">
        {validTarget(goal) ? <>{ui("Target")} <strong>{goal}</strong></> : ui("Choose 400–1600 in steps of 10.")}
        {score !== null && <> {ui("· Previous score")} <strong>{score}</strong></>}
      </small>
    </div>
  );
}
