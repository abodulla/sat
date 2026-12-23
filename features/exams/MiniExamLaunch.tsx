"use client";
import type { MiniExamFormat } from "@/lib/domain/exam-types";

import { useEffect, useState } from "react";
import { Clock3 } from "lucide-react";
import { request } from "@/lib/client/api";
import type { MiniPreview } from "@/lib/domain/mini-exams";
import { skillLabel } from "@/lib/domain/review-skill";
import styles from "./MiniExamLaunch.module.css";

type Props = {
  accountId: string | null;
  busy: boolean;
  onChoose: (format: MiniExamFormat) => void;
};

export function MiniExamLaunch({ accountId, busy, onChoose }: Props) {
  const [previews, setPreviews] = useState<MiniPreview[]>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setPreviews(undefined);
    setError("");
    if (!accountId) return;
    let active = true;
    void request<{ previews: MiniPreview[] }>(
      "/api/exams/mini",
      "GET",
      undefined,
      { accountId, timeoutMs: 15000 },
    )
      .then((result) => {
        if (active) setPreviews(result.previews);
      })
      .catch((e) => {
        if (active)
          setError(e.message || "Could not check your practice history.");
      });
    return () => {
      active = false;
    };
  }, [accountId, retry]);

  return (
    <section className={"card " + styles.mini} aria-labelledby="mini-heading">
      <h3 id="mini-heading">
        <Clock3 size={20} aria-hidden="true" /> Personalized mini exams
      </h3>
      {error ? (
        <div role="alert">
          <p>{error}</p>
          <button
            className="btn secondary small"
            type="button"
            onClick={() => setRetry((value) => value + 1)}
          >
            Check mini exams again
          </button>
        </div>
      ) : !previews ? (
        <p role="status">Checking your recent practice and exams…</p>
      ) : !previews.length ? (
        <p>
          Complete practice or a diagnostic to identify skills to revisit. A
          mini exam needs five unused questions in one section covering skills
          you missed recently.
        </p>
      ) : (
        <>
          <p>
            Five questions in seven minutes. We give priority to skills with the
            lowest accuracy across your last eight answers per skill, including
            skipped questions. The mix can change if your saved work changes.
          </p>
          <div className={styles.options}>
            {previews.map(({ section, skills }) => {
              const label = section === "rw" ? "Reading & Writing" : "Math";
              return (
                <article key={section}>
                  <h4>{label}</h4>
                  <ul>
                    {skills.map((row) => (
                      <li key={row.skill}>
                        <span>
                          {skillLabel(row.skill)}
                          <small>
                            {row.correct} of {row.total} correct recently
                          </small>
                        </span>
                        <strong>
                          {row.count}{" "}
                          {row.count === 1 ? "question" : "questions"}
                        </strong>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    disabled={busy}
                    className="btn secondary"
                    onClick={() =>
                      onChoose(section === "rw" ? "mini-rw" : "mini-math")
                    }
                  >
                    Prepare {label} mini exam
                  </button>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
