"use client";
import { CloudOff, DownloadCloud } from "lucide-react";
import { OFFLINE_LIMIT } from "@/lib/client/offline-practice";
import { satSkills } from "@/lib/domain/sat-skills";
import type { StudioViewProps } from "../useStudioController";

export function OfflineSets({
  offlinePractice,
  practiceBusy,
  data,
}: Pick<StudioViewProps, "offlinePractice" | "practiceBusy" | "data">) {
  const { sets, online, error, syncing, open, remove, retry } = offlinePractice;
  if (!sets.length && online && !error) return null;
  return (
    <section
      className="card practice-downloads"
      aria-labelledby="offline-sets-title"
    >
      <h3 id="offline-sets-title">
        {online ? (
          <DownloadCloud size={19} aria-hidden />
        ) : (
          <CloudOff size={19} aria-hidden />
        )}
        Offline sets
      </h3>
      {error && <p role="alert">{error}</p>}
      {!sets.length && !online && (
        <p>Reconnect to download practice sets for this device.</p>
      )}
      {sets.map((set) => {
        const {
          id,
          questions,
          timerMinutes,
          skill,
          category,
          section,
          index,
          start,
        } = set.session;
        const label =
          satSkills(section, category).find((item) => item.id === skill)
            ?.label ??
          (category !== "all"
            ? category
            : section === "math"
              ? "Math"
              : section === "rw"
                ? "Reading & Writing"
                : "Mixed practice");
        const graded = data.practices.some((p) => p.id === id);
        return (
          <article key={id} className="practice-download">
            <div>
              <strong>{label}</strong>
              <p>
                {start
                  ? "Question " + (index + 1) + " of " + questions.length
                  : questions.length +
                    (questions.length === 1 ? " question" : " questions")}{" "}
                · {timerMinutes ? timerMinutes + " min" : "Untimed"}
              </p>
              {set.submittedAt && (
                <p role="status">
                  {graded
                    ? "Graded · saving to account…"
                    : syncing
                      ? "Syncing…"
                      : "Queued for grading"}
                </p>
              )}
            </div>
            {set.submittedAt ? (
              !graded && (
                <button
                  type="button"
                  className="btn secondary"
                  disabled={syncing || !online}
                  onClick={() => void retry()}
                >
                  Retry sync
                </button>
              )
            ) : (
              <button
                type="button"
                className="btn primary"
                disabled={practiceBusy}
                onClick={() => open(set)}
              >
                {start ? "Resume offline set" : "Start offline set"}
              </button>
            )}
            {!graded && (
              <button
                type="button"
                className="btn ghost"
                disabled={syncing || practiceBusy}
                onClick={() => remove(set)}
              >
                Remove
              </button>
            )}
          </article>
        );
      })}
      {sets.length > 0 && (
        <p>
          Keep up to {OFFLINE_LIMIT} sets on this device. Reconnect within 90
          days of download for grading. Signing out or changing accounts clears
          unsynced work.
        </p>
      )}
    </section>
  );
}
