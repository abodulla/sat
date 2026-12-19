"use client";
import { DateInput } from "@/components/molecules/DateInput";
import { SectionHeading } from "@/components/ui/StudioUI";
import { dateToday, fmt } from "@/lib/client/format";
import { RW_CATEGORIES, validScore } from "@/lib/core";
import { ArrowLeft, Plus } from "lucide-react";

import type { StudioViewProps } from "../useStudioController";
export function AddTestView({
  navigate,
  saveTest,
  testInput,
  setTestInput,
}: Pick<
  StudioViewProps,
  "navigate" | "saveTest" | "testInput" | "setTestInput"
>) {
  return (
    <>
      <SectionHeading
        title="Log your SAT result"
        description="Enter scores reported by a practice test. Practice questions here do not convert into official SAT scores."
        action={
          <button className="btn ghost" onClick={() => navigate("history")}>
            <ArrowLeft size={16} aria-hidden /> History
          </button>
        }
      />
      <section className="card student-score-entry">
        <form onSubmit={saveTest}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="test-date">Test date</label>
              <DateInput
                id="test-date"
                max={dateToday()}
                required
                value={testInput.date}
                onChange={date =>
                  setTestInput((p) => ({ ...p, date }))
                }
              />
            </div>
            <div className="field">
              <label htmlFor="test-source">Test source</label>
              <select
                id="test-source"
                value={testInput.source}
                onChange={(e) =>
                  setTestInput((p) => ({ ...p, source: e.target.value }))
                }
              >
                <option value="Bluebook practice">Bluebook practice</option>
                <option value="Official SAT">Official SAT</option>
                <option value="Teacher trial">Teacher trial</option>
                <option value="Other practice test">Other practice test</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="rw-score">Reading & Writing (200–800)</label>
              <input
                id="rw-score"
                type="number"
                required
                min={200}
                max={800}
                step={10}
                value={testInput.rw}
                onChange={(e) =>
                  setTestInput((p) => ({ ...p, rw: e.target.value }))
                }
                placeholder="e.g. 580"
              />
            </div>
            <div className="field">
              <label htmlFor="math-score">Math (200–800)</label>
              <input
                id="math-score"
                type="number"
                required
                min={200}
                max={800}
                step={10}
                value={testInput.math}
                onChange={(e) =>
                  setTestInput((p) => ({ ...p, math: e.target.value }))
                }
                placeholder="e.g. 670"
              />
            </div>
          </div>
          <div className="range-visual" role="status" aria-atomic="true">
            <div>
              <div className="muted tiny">COMBINED SAT SCORE</div>
              <p>Reading & Writing + Math</p>
            </div>
            <strong>
              {validScore(Number(testInput.rw)) &&
              validScore(Number(testInput.math))
                ? fmt(Number(testInput.rw) + Number(testInput.math))
                : "—"}{" "}
              <small style={{ fontSize: 12 }}> / 1600</small>
            </strong>
          </div>
          <h3 style={{ marginBottom: 5 }}>
            Reading & Writing mistakes{" "}
            <span className="muted tiny">(optional)</span>
          </h3>
          <p className="muted" style={{ marginBottom: 16 }}>
            Enter how many you missed in each domain to identify your weakest skills.
          </p>
          <div className="category-grid">
            {RW_CATEGORIES.map((cat) => (
              <div className="field" key={cat}>
                <label htmlFor={`m-${cat}`}>{cat}</label>
                <input
                  id={`m-${cat}`}
                  type="number"
                  min={0}
                  max={27}
                  value={testInput.mistakes[cat]}
                  onChange={(e) =>
                    setTestInput((p) => ({
                      ...p,
                      mistakes: { ...p.mistakes, [cat]: e.target.value },
                    }))
                  }
                />
              </div>
            ))}
          </div>
          <div className="field" style={{ marginTop: 19 }}>
            <label htmlFor="test-notes">Notes (optional)</label>
            <textarea
              id="test-notes"
              maxLength={500}
              placeholder="What went well? What will you work on next?"
              value={testInput.notes}
              onChange={(e) =>
                setTestInput((p) => ({ ...p, notes: e.target.value }))
              }
            />
          </div>
          <div className="form-actions">
            <button
              className="btn ghost"
              type="button"
              onClick={() => navigate("history")}
            >
              Cancel
            </button>
            <button className="btn primary" type="submit">
              <Plus size={16} /> Save test result
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
