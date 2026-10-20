"use client";
import { Metric, SectionHeading, buttonIcon } from "@/components/ui/StudioUI";
import { MistakeChart, ScoreChart, TestsTable } from "@/features/studio/Charts";
import { fmt } from "@/lib/client/format";
import { accuracy } from "@/lib/core";
import { ArrowRight, BookOpen, Brain, Target, TrendingUp } from "lucide-react";

import type { StudioViewProps } from "../useStudioController";
export function DashboardView({
  data,
  navigate,
  total,
  change,
  current,
  gap,
  tests,
  totals,
  weakest,
  recommendation,
  focusPractice,
  completed,
}: Pick<
  StudioViewProps,
  | "data"
  | "navigate"
  | "total"
  | "change"
  | "current"
  | "gap"
  | "tests"
  | "totals"
  | "weakest"
  | "recommendation"
  | "focusPractice"
  | "completed"
>) {
  return (
    <>
      <SectionHeading
        title={
          <>
            Good to see you, {data.name.split(" ")[0]}{" "}
            <span style={{ color: "var(--lime)" }}>✦</span>
          </>
        }
        description="Small sessions. Stronger skills. Better scores."
        action={
          <button className="btn ghost" onClick={() => navigate("history")}>
            View history {buttonIcon(ArrowRight)}
          </button>
        }
      />
      <div className="grid stats-grid">
        <Metric
          title="Latest total score"
          value={total === null ? "—" : fmt(total)}
          foot={
            change === null
              ? "Add your first practice test"
              : `${change >= 0 ? "↑" : "↓"} ${Math.abs(change)} points vs. previous`
          }
          Icon={TrendingUp}
          color="lime"
        />
        <Metric
          title="Reading & Writing"
          value={current ? fmt(current.rw) : "—"}
          foot="Out of 800 points"
          Icon={BookOpen}
        />
        <Metric
          title="Math"
          value={current ? fmt(current.math) : "—"}
          foot="Out of 800 points"
          Icon={Brain}
          color="blue"
        />
        <Metric
          title="Points to target"
          value={gap === null ? "—" : fmt(gap)}
          foot={`Target: ${fmt(data.target)} / 1600`}
          Icon={Target}
          color="yellow"
        />
      </div>
      <div className="grid two-col">
        <section className="card">
          <div className="card-title">
            <h3>Score progression</h3>
            <div className="legend">
              <span>Total</span>
              <span>Reading & Writing</span>
              <span>Math</span>
            </div>
          </div>
          <ScoreChart tests={tests} onAdd={() => navigate("add-test")} />
        </section>
        <section className="card">
          <div className="card-title">
            <h3>Reading & Writing focus</h3>
            <span className="tag">ALL LOGGED DATA</span>
          </div>
          <MistakeChart totals={totals ?? {}} />
          {weakest && (
            <div className="insight">
              <span className="insight-icon">✦</span>
              <div>
                <strong>Focus next: {weakest}</strong>
                <p>
                  This category has the most logged mistakes. Focused practice
                  can help you improve.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
      <section className="card feature-card" style={{ marginBottom: 18 }}>
        <div className="feature-icon">✧</div>
        <div style={{ flex: 1 }}>
          <h3>Your next move: {recommendation?.title}</h3>
          <p>{recommendation?.detail}</p>
        </div>
        <button
          className="btn primary"
          onClick={() =>
            recommendation?.category && recommendation.category !== "Full test"
              ? focusPractice(recommendation.category)
              : navigate("add-test")
          }
        >
          Start now {buttonIcon(ArrowRight)}
        </button>
      </section>
      <div className="grid two-col">
        <section className="card">
          <div className="card-title">
            <h3>Recent test results</h3>
            <button
              className="btn ghost small"
              onClick={() => navigate("history")}
            >
              All tests {buttonIcon(ArrowRight)}
            </button>
          </div>
          <TestsTable tests={[...tests].reverse().slice(0, 4)} compact />
        </section>
        <section className="card">
          <div className="card-title">
            <h3>Your weekly momentum</h3>
            <span className="tag lime">KEEP IT UP</span>
          </div>
          <div className="grid two-col">
            <div
              className="range-visual"
              style={{
                margin: 0,
                flexDirection: "column",
                alignItems: "start",
              }}
            >
              <div className="muted tiny">Practice sessions</div>
              <strong>{data.practices.length}</strong>
            </div>
            <div
              className="range-visual"
              style={{
                margin: 0,
                flexDirection: "column",
                alignItems: "start",
              }}
            >
              <div className="muted tiny">Study tasks finished</div>
              <strong>
                {completed}/{data.tasks.length}
              </strong>
            </div>
          </div>
          <div className="hr" />
          <p className="muted">
            {accuracy(data) === null
              ? "Complete a practice session to see your accuracy."
              : `Overall practice accuracy: ${accuracy(data)}%. Review missed questions to improve.`}
          </p>
          <button
            className="btn ghost"
            style={{ marginTop: 15 }}
            onClick={() => navigate("plan")}
          >
            Open study planner {buttonIcon(ArrowRight)}
          </button>
        </section>
      </div>
    </>
  );
}
