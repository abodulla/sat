"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { ChartNoAxesCombined, PieChart } from "lucide-react";
import type { Data } from "@/lib/core";

const scoreTicks = [1600, 1300, 1000, 700, 400];
const scoreY = (score: number) => 20 + (1600 - score) / 8;
const formatScoreDate = (date: string) =>
  new Date(date + "T12:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export function AnalyticsCharts({ data }: { data: Data }) {
  const { t: ui } = useInterfaceLanguage();
  const tests = [...data.tests]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-12);
  const points = tests.map((test, index) => ({
    ...test,
    score: test.rw + test.math,
    x: tests.length === 1 ? 263 : 48 + (index * 430) / (tests.length - 1),
  }));
  const practice = data.practices.reduce(
    (totals, attempt) => ({
      correct: totals.correct + attempt.correct,
      total: totals.total + attempt.total,
    }),
    { correct: 0, total: 0 },
  );
  const accuracy = practice.total
    ? Math.round((practice.correct / practice.total) * 100)
    : 0;

  return (
    <div className="student-analytics-charts">
      <section className="card student-chart">
        <div className="student-chart-heading">
          <ChartNoAxesCombined size={21} aria-hidden="true" />
          <div>
            <h3>{ui("SAT score history")}</h3>
            <p>
              {ui("Latest")} {tests.length === 12 ? "12" : ui("logged")} {ui("scored practice tests")}
            </p>
          </div>
        </div>
        {points.length ? (
          <>
            <svg
              className="student-score-chart"
              viewBox="0 0 500 210"
              role="img"
              aria-label={ui("Line graph showing total SAT scores in test order")}
            >
              {scoreTicks.map((score) => (
                <g key={score}>
                  <text x="37" y={scoreY(score) + 4} textAnchor="end">
                    {score}
                  </text>
                  <line
                    x1="47"
                    x2="479"
                    y1={scoreY(score)}
                    y2={scoreY(score)}
                  />
                </g>
              ))}
              <polyline
                points={points
                  .map(({ x, score }) => `${x},${scoreY(score)}`)
                  .join(" ")}
              />
              {points.map(({ id, score, x, date }) => (
                <circle key={id} cx={x} cy={scoreY(score)} r="5">
                  <title>
                    {formatScoreDate(date)} · {score}
                  </title>
                </circle>
              ))}
              <text
                x={points[0].x}
                y="196"
                textAnchor={points.length === 1 ? "middle" : "start"}
              >
                {formatScoreDate(points[0].date)}
              </text>
              {points.length > 1 && (
                <text x="478" y="196" textAnchor="end">
                  {formatScoreDate(points.at(-1)!.date)}
                </text>
              )}
            </svg>
            <details className="student-chart-data">
              <summary>{ui("View test scores")}</summary>
              <ul>
                {points.map(({ id, date, score }) => (
                  <li key={id}>
                    <span>{formatScoreDate(date)}</span>
                    <strong>{score}</strong>
                  </li>
                ))}
              </ul>
            </details>
          </>
        ) : (
          <p className="student-chart-empty">
            {ui("Log a scored practice test to start your score history.")}
          </p>
        )}
      </section>
      <section className="card student-chart">
        <div className="student-chart-heading">
          <PieChart size={21} aria-hidden="true" />
          <div>
            <h3>{ui("Question accuracy")}</h3>
            <p>{ui("All completed practice sets")}</p>
          </div>
        </div>
        {practice.total ? (
          <div className="student-pie-content">
            <svg
              className="student-pie-chart"
              viewBox="0 0 120 120"
              role="img"
              aria-label={`Pie chart showing ${accuracy}% correct`}
            >
              <circle cx="60" cy="60" r="56" className="student-pie-missed" />
              <circle
                cx="60"
                cy="60"
                r="28"
                pathLength="100"
                strokeDasharray={`${(practice.correct / practice.total) * 100} 100`}
                className="student-pie-correct"
                transform="rotate(-90 60 60)"
              />
            </svg>
            <dl className="student-pie-legend">
              <div>
                <dt>
                  <i className="student-pie-key correct" />
                  {ui("Correct")}
                </dt>
                <dd>{practice.correct.toLocaleString()}</dd>
              </div>
              <div>
                <dt>
                  <i className="student-pie-key missed" />
                  {ui("Incorrect")}
                </dt>
                <dd>{(practice.total - practice.correct).toLocaleString()}</dd>
              </div>
              <div>
                <dt>{ui("Overall accuracy")}</dt>
                <dd>{accuracy}%</dd>
              </div>
            </dl>
          </div>
        ) : (
          <p className="student-chart-empty">
            {ui("Complete a practice set to see your question accuracy.")}
          </p>
        )}
      </section>
    </div>
  );
}
