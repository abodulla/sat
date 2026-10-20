"use client";
import { Empty, SectionHeading, buttonIcon } from "@/components/ui/StudioUI";
import { TestsTable } from "@/features/studio/Charts";
import { displayDate } from "@/lib/client/format";
import { formatMinutes } from "@/lib/core";
import { ArrowRight, Plus } from "lucide-react";

import type { StudioViewProps } from "../useStudioController";
export function HistoryView({
  navigate,
  setHistoryFilter,
  historyFilter,
  data,
  tests,
  deleteTest,
  openReview,
}: Pick<
  StudioViewProps,
  | "navigate"
  | "setHistoryFilter"
  | "historyFilter"
  | "data"
  | "tests"
  | "deleteTest"
  | "openReview"
>) {
  return (
    <>
      <SectionHeading
        title="Your performance timeline"
        description="Track every reported SAT result and every practice session."
        action={
          <button className="btn primary" onClick={() => navigate("add-test")}>
            <Plus size={16} /> Log a test
          </button>
        }
      />
      <div className="tab-row">
        {(["all", "tests", "practice"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setHistoryFilter(f)}
            className={`filter-btn ${historyFilter === f ? "selected" : ""}`}
          >
            {f === "all"
              ? "All activity"
              : f === "tests"
                ? "Score reports"
                : "Practice sessions"}
          </button>
        ))}
      </div>
      {historyFilter !== "practice" && (
        <section className="card" style={{ marginBottom: 18 }}>
          <div className="card-title">
            <h3>Recorded SAT tests</h3>
            <span className="tag">{data.tests.length} TESTS</span>
          </div>
          <TestsTable tests={[...tests].reverse()} onDelete={deleteTest} />
        </section>
      )}
      {historyFilter !== "tests" && (
        <section className="card">
          <div className="card-title">
            <h3>Practice session history</h3>
            <span className="tag">{data.practices.length} SESSIONS</span>
          </div>
          {data.practices.length === 0 ? (
            <Empty
              title="No practice sessions yet"
              detail="Finish a few questions in Practice Lab to create your first session."
            />
          ) : (
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Focus</th>
                    <th>Correct</th>
                    <th>Accuracy</th>
                    <th>Duration</th>
                    <th>Review</th>
                  </tr>
                </thead>
                <tbody>
                  {data.practices.map((p) => (
                    <tr key={p.id}>
                      <td>{displayDate(p.date)}</td>
                      <td>
                        <strong>{p.category}</strong>
                      </td>
                      <td>
                        {p.correct} / {p.total}
                      </td>
                      <td>
                        <span className="pill green">
                          {Math.round((100 * p.correct) / p.total)}%
                        </span>
                      </td>
                      <td>{formatMinutes(p.seconds)}</td>
                      <td>
                        <button
                          className="btn ghost small"
                          disabled={!p.review?.length}
                          onClick={() => openReview(p)}
                        >
                          Answers {buttonIcon(ArrowRight)}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}
