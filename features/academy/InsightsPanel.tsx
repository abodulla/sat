"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
  const { t: ui } = useInterfaceLanguage();
  const topic = topicAccuracy(data),
    streak = studyStreak(data),
    prediction = roughScoreTrend(data),
    badges = determineBadges(data);
  return (
    <>
      <Head
        title={ui("Advanced Analytics")}
        description="Know your strengths, study consistency, and improvement trend."
      />
      <div className="academy-metrics">
        <div className="card">
          <span className="muted">{ui("Study streak")}</span>
          <strong>{streak} {streak === 1 ? ui("day") : ui("days")}</strong>
        </div>
        <div className="card">
          <span className="muted">{ui("Badges earned")}</span>
          <strong>
            {badges.filter((b) => b.earned).length} / {badges.length}
          </strong>
        </div>
        <div className="card">
          <span className="muted">{ui("Recorded practices")}</span>
          <strong>{data.practices.length}</strong>
        </div>
      </div>
      <AnalyticsCharts data={data} />
      <div className="academy-two">
        <section className="card">
          <div className="card-title">
            <h3>{ui("Accuracy by SAT topic")}</h3>
            <span className="tag">{ui("Completed practice and exams")}</span>
          </div>
          {topic.map((t) => (
            <div className="academy-topic" key={t.category}>
              <div className="academy-row">
                <span>{t.category}</span>
                <span>
                  {t.percent === null
                    ? ui("Not tested")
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
                {ui("Practice this topic →")}
              </button>
            </div>
          ))}
        </section>
        <section className="card">
          <div className="card-title">
            <h3>{ui("Score planning range")}</h3>
          </div>
          {prediction ? (
            <>
              <div className="academy-prediction">
                {prediction.low}–{prediction.high}
              </div>
              <p className="muted">
                {ui("Exploratory range based on your latest")} {prediction.samples}{" "}
                {ui("reported practice tests, centered near")} {prediction.mid}{ui(". This is")}{" "}
                <strong>
                  {ui("not an official or validated SAT score prediction.")}
                </strong>
              </p>
            </>
          ) : (
            <Note>
              {ui("Record at least three scored practice tests to see a simple trend-based planning range.")}
            </Note>
          )}
          <div className="hr" />
          <h3 style={{ marginBottom: 14 }}>{ui("Achievements")}</h3>
          {badges.map((b) => (
            <div className="academy-row badge-row" key={b.label}>
              <span>
                <Trophy
                  size={17}
                  color={b.earned ? "var(--lime)" : "var(--muted)"}
                />{" "}
                {b.label}
              </span>
              <small className="muted">{b.earned ? ui("Earned") : b.detail}</small>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
