"use client";
import { Head, Note } from "@/features/academy/shared";
import {
  determineBadges,
  roughScoreTrend,
  studyStreak,
  topicAccuracy,
} from "@/lib/academy";
import type { Data } from "@/lib/core";
import { AnalyticsCharts } from "./AnalyticsCharts";
import { Trophy } from "lucide-react";
export function InsightsPanel({
  data,
  onFocus,
}: {
  data: Data;
  onFocus: (category: string) => void;
}) {
  const topic = topicAccuracy(data),
    streak = studyStreak(data),
    prediction = roughScoreTrend(data),
    badges = determineBadges(data);
  return (
    <>
      <Head
        title="Advanced Analytics"
        description="Know your strengths, study consistency, and improvement trend."
      />
      <div className="academy-metrics">
        <div className="card">
          <span className="muted">Study streak</span>
          <strong>{streak} {streak === 1 ? "day" : "days"}</strong>
        </div>
        <div className="card">
          <span className="muted">Badges earned</span>
          <strong>
            {badges.filter((b) => b.earned).length} / {badges.length}
          </strong>
        </div>
        <div className="card">
          <span className="muted">Recorded practices</span>
          <strong>{data.practices.length}</strong>
        </div>
      </div>
      <AnalyticsCharts data={data} />
      <div className="academy-two">
        <section className="card">
          <div className="card-title">
            <h3>Accuracy by SAT topic</h3>
            <span className="tag">Completed practice and exams</span>
          </div>
          {topic.map((t) => (
            <div className="academy-topic" key={t.category}>
              <div className="academy-row">
                <span>{t.category}</span>
                <span>
                  {t.percent === null
                    ? "Not tested"
                    : `${t.percent}% · ${t.total} questions`}
                </span>
              </div>
              <div className="academy-progress">
                <span style={{ width: `${t.percent ?? 0}%` }} />
              </div>
              <button
                className="academy-link"
                onClick={() => onFocus(t.category)}
              >
                Practice this topic →
              </button>
            </div>
          ))}
        </section>
        <section className="card">
          <div className="card-title">
            <h3>Score planning range</h3>
          </div>
          {prediction ? (
            <>
              <div className="academy-prediction">
                {prediction.low}–{prediction.high}
              </div>
              <p className="muted">
                Exploratory range based on your latest {prediction.samples}{" "}
                reported practice tests, centered near {prediction.mid}. This is{" "}
                <strong>
                  not an official or validated SAT score prediction.
                </strong>
              </p>
            </>
          ) : (
            <Note>
              Record at least three scored practice tests to see a simple
              trend-based planning range.
            </Note>
          )}
          <div className="hr" />
          <h3 style={{ marginBottom: 14 }}>Achievements</h3>
          {badges.map((b) => (
            <div className="academy-row badge-row" key={b.label}>
              <span>
                <Trophy
                  size={17}
                  color={b.earned ? "var(--lime)" : "var(--muted)"}
                />{" "}
                {b.label}
              </span>
              <small className="muted">{b.earned ? "Earned" : b.detail}</small>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
