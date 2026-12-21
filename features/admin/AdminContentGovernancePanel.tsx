"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, FileCheck2, RefreshCcw, ShieldAlert } from "lucide-react";
import { CatalogReview } from "./CatalogReview";
import { Alert } from "@/components/atoms/Alert";
import { request } from "@/lib/client/api";

type GovernanceReport = {
  source: string;
  generatedAt: string;
  summary: {
    totalQuestions: number;
    sections: { readingWriting: number; math: number };
    integrity: {
      duplicateIds: number;
      duplicateContent:number;
      missingPrompts: number;
      invalidOptionSets: number;
      invalidAnswerKeys: number;
      missingExplanations: number;
    };
    rights: { documented: number; reviewRequired: number };
    status: "healthy" | "review-required";
    checks: string[];
  };
  duplicates:{exact:number;numericVariants:number;reusedDiagrams:number;protectedOverlap:number};
  inventory:{name:string;actual:number;target:number;met:boolean}[];
  targets:{name:string;actual:number;target:number;met:boolean}[];
  active: {
    mastery:number;diagnostic:number;
    examQuestions:number;
    choiceQuestions: number;
    numericQuestions: number;
    legacyChoiceQuestions: number;
    skillsWithPractice: number;
  };
  limitations: string[];
};

export function AdminContentGovernancePanel({accountId}:{accountId?:string|null}) {
  const [report, setReport] = useState<GovernanceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void request<GovernanceReport>("/api/admin/content-governance")
      .then((result) => {
        if (active) setReport(result);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load the governance report.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [revision]);

  const summary = report?.summary;
  const integrityIssues = summary
    ? Object.values(summary.integrity).reduce((total, value) => total + value, 0)
    : 0;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {accountId&&<CatalogReview accountId={accountId}/>}
      <section className="card" aria-label="SAT content governance audit">
        <div className="card-title">
          <div>
            <h3><FileCheck2 size={19} /> Platform SAT question bank audit</h3>
            <p className="muted">
              Structural checks and rights declarations for practice and exam items.
            </p>
          </div>
          <button className="btn secondary small" type="button" disabled={loading}
            onClick={() => setRevision((value) => value + 1)}>
            <RefreshCcw size={15} /> Refresh
          </button>
        </div>

        {error && <Alert>{error}</Alert>}
        {loading ? <p className="muted" role="status">Running content checks…</p> : summary ? (
          <>
            <div className="role-operation-metrics">
              <div><span>Total SAT questions</span><strong>{summary.totalQuestions}</strong></div>
              <div><span>Reading & Writing</span><strong>{summary.sections.readingWriting}</strong></div>
              <div><span>Math</span><strong>{summary.sections.math}</strong></div>
              <div><span>Structural issues</span><strong>{integrityIssues}</strong></div>
            </div>

            {report?.active && (
              <div className="role-operation-metrics" style={{ marginTop: 12 }}>
                <div><span>Active multiple-choice</span><strong>{report.active.choiceQuestions}</strong></div>
                <div><span>Active numeric-entry</span><strong>{report.active.numericQuestions}</strong></div>
                <div><span>Skills with practice</span><strong>{report.active.skillsWithPractice}</strong></div>
                <div><span>Diagnostic questions</span><strong>{report.active.diagnostic}</strong></div>
                <div><span>Mastery questions</span><strong>{report.active.mastery}</strong></div>
                <div><span>Protected exam questions</span><strong>{report.active.examQuestions}</strong></div>
                <div><span>Duplicate content</span><strong>{summary.integrity.duplicateContent}</strong></div>
                <div><span>Legacy choices retained</span><strong>{report.active.legacyChoiceQuestions}</strong></div>
              </div>
            )}

            <div className="role-operation-metrics" style={{ marginTop: 12 }}>
              <div><span>Questions with source declarations</span><strong>{summary.rights.documented}</strong></div>
              <div><span>Questions awaiting rights review</span><strong>{summary.rights.reviewRequired}</strong></div>
            </div>

            <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
              {report?.duplicates&&<>
                <h4>Active content overlap</h4>
                <p>Exact repeats · {report.duplicates.exact} · Changed numbers · {report.duplicates.numericVariants} · Shared diagrams · {report.duplicates.reusedDiagrams} · Protected overlaps · {report.duplicates.protectedOverlap}</p>
                <p className="muted">Review flagged items before release. Automated checks compare normalized text and diagram source.</p>
              </>}
              <h4>Beta content inventory</h4>
              {report?.inventory?.map(item=><div key={item.name}>{item.name} · <strong>{item.actual}/{item.target}</strong> {item.met?"Available":"Needs coverage"}</div>)}
              <h4>Skill and format coverage</h4>
              {report?.targets?.map(item=><div key={item.name}>{item.name} · <strong>{item.actual}/{item.target}</strong> {item.met?"Met":"Needs coverage"}</div>)}
              <h4>Automated checks</h4>
              {Object.entries(summary.integrity).map(([key, value]) => (
                <div className="role-operation-row" key={key}>
                  <span>{key.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase())}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 16 }}>
              <h4>Governance status</h4>
              <p className="muted" role="status">
                {summary.status === "healthy"
                  ? <><CheckCircle2 size={16} /> Automated structure and metadata checks passed.</>
                  : <><ShieldAlert size={16} /> A reviewer must confirm question authorship or permission before this bank can be marked verified.</>}
              </p>
              {summary.checks.map((check) => <p className="muted" key={check}>{check}</p>)}
            </div>
            <small className="muted">
              Last checked {new Date(report.generatedAt).toLocaleString("en-US")}
            </small>
          </>
        ) : null}
      </section>

      {report && (
        <section className="card">
          <h3>Scope and limitations</h3>
          {report.limitations.map((item) => <p className="muted" key={item}>{item}</p>)}
          <p className="muted">
            This read-only report does not modify, publish, archive, or delete questions. It does not inspect private instructor banks or expose question content.
          </p>
        </section>
      )}
    </div>
  );
}
