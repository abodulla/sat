"use client";
import { useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  KeyRound,
  Layers,
  LockKeyhole,
  RefreshCcw,
  School,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";
import { AdminStaffRequestsPanel } from "./AdminStaffRequestsPanel";

export type AdminScreen =
  | "approvals"
  | "admin-approvals"
  | "roles"
  | "centers"
  | "classrooms"
  | "content"
  | "security"
  | "activity"
  | "database"
  | "backups"
  | "analytics"
  | "integrations";

type Change = {
  id: string;
  at: string;
  targetName: string;
  actorRef: string;
  beforeRole: string;
  afterRole: string;
  changedFields: string[];
};

type ActivityResponse = {
  events: Change[];
  accountsInspected: number;
  scannedChangeCount: number;
  hasMore: boolean;
  note: string;
};

type SecurityResponse = {
  canManageAdmins: boolean;
  services: {
    accountsConfigured: boolean;
    storageConnected: boolean;
    storageProvider: string;
    aiAgentConfigured: boolean;
  };
  permissions: {
    administrator: string;
    instructor: string;
    student: string;
  };
  note: string;
};

const TITLES: Record<AdminScreen, string> = {
  approvals: "Instructor Approvals",
  "admin-approvals": "Admin Approvals (Primary Admin Only)",
  roles: "Role Management",
  centers: "Learning Center Management",
  classrooms: "Classroom Directory",
  content: "Content Governance",
  security: "Security Center",
  activity: "Permission Activity",
  database: "Database Reliability",
  backups: "Backup and Recovery",
  analytics: "Platform Analytics",
  integrations: "System Integrations",
};

/** Operational pages use protected admin endpoints, never browser demo data. */
export function AdminOperationsPage({ screen }: { screen: AdminScreen }) {
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activity, setActivity] = useState<ActivityResponse | null>(null);
  const [security, setSecurity] = useState<SecurityResponse | null>(null);

  useEffect(() => {
    if (screen === "approvals" || screen === "admin-approvals") return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const uri =
      screen === "activity" ? "/api/admin/activity" : "/api/admin/overview";
    void dashboardJson<ActivityResponse | SecurityResponse>(
      uri,
      controller.signal,
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        if (screen === "activity") setActivity(data as ActivityResponse);
        else setSecurity(data as SecurityResponse);
      })
      .catch((err) => {
        if (!controller.signal.aborted)
          setError(
            err instanceof Error
              ? err.message
              : "Administrative data unavailable.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [screen, version]);

  return (
    <div
      className="role-operation-page"
      style={{ maxWidth: 1050, margin: "0 auto" }}
    >
      <header className="role-operation-header">
        <div>
          <span className="role-operation-eyebrow">
            ADMINISTRATION / SAT STUDIO
          </span>
          <h2>{TITLES[screen]}</h2>
          <p>
            {screen === "approvals"
              ? "Review staff access requests. Approval requires an authorized administrator."
              : screen === "admin-approvals"
                ? "Only the designated primary administrator can grant or revoke administrator access."
                : screen === "activity"
                  ? "Review recent indexed-account permission changes, timestamps, and audit history."
                  : screen === "security"
                    ? "Review live account security, storage configuration, and access controls."
                    : screen === "roles"
                      ? "Inspect server-enforced role boundaries, capability matrices, and privileges."
                      : screen === "centers"
                        ? "Oversee registered learning centers, organization status, and instructor affiliations."
                        : screen === "classrooms"
                          ? "Audit platform classrooms, enrollment volumes, and course activity."
                          : screen === "content"
                            ? "Review question bank integrity, licensing compliance, and SAT format adherence."
                            : screen === "database"
                              ? "Audit storage health, compare-and-set atomicity, and latency status."
                              : screen === "backups"
                                ? "Review automated backup snapshots, integrity proofs, and recovery procedures."
                                : screen === "analytics"
                                  ? "System-wide operational metrics, user distributions, and study session volume."
                                  : "Verify third-party services, cloud providers, and environment configuration."}
          </p>
        </div>
        {screen !== "approvals" && screen !== "admin-approvals" && (
          <button
            className="btn secondary"
            type="button"
            disabled={loading}
            onClick={() => setVersion((v) => v + 1)}
          >
            <RefreshCcw size={16} /> Refresh
          </button>
        )}
      </header>

      {/* Staff Approvals screens */}
      {screen === "approvals" && <AdminStaffRequestsPanel />}
      {screen === "admin-approvals" && (
        <>
          <div
            className="card role-operation-notice"
            style={{ marginBottom: 16 }}
          >
            <strong>Primary Administrator Exclusive Authority</strong>
            <p style={{ margin: "4px 0 0", fontSize: "0.88rem" }}>
              Only the server-configured primary administrator
              (SAT_PRIMARY_ADMIN_ACCOUNT_ID) can approve new administrators.
              Secondary admins cannot elevate privileges.
            </p>
          </div>
          <AdminStaffRequestsPanel />
        </>
      )}

      {loading && (
        <p className="card role-operation-status" role="status">
          Loading verified records…
        </p>
      )}
      {error && (
        <p className="dash-warning" role="alert">
          {error}
        </p>
      )}

      {/* Activity screen */}
      {!loading && !error && screen === "activity" && activity && (
        <>
          <div className="role-operation-metrics">
            <div className="card">
              <span>Accounts inspected</span>
              <strong>{activity.accountsInspected}</strong>
            </div>
            <div className="card">
              <span>Changes scanned</span>
              <strong>{activity.scannedChangeCount}</strong>
            </div>
            <div className="card">
              <span>Visible events</span>
              <strong>{activity.events.length}</strong>
            </div>
          </div>
          <section className="card role-operation-security">
            <h3>Recent permission changes</h3>
            <p className="muted">{activity.note}</p>
            {activity.hasMore && (
              <p className="notice">
                Additional indexed accounts are outside this bounded sample.
              </p>
            )}
            {activity.events.length ? (
              <div className="role-operation-cards">
                {activity.events.map((item) => (
                  <article className="role-operation-row" key={item.id}>
                    <span className="role-operation-avatar">
                      <Activity size={19} />
                    </span>
                    <div>
                      <strong>{item.targetName}</strong>
                      <small>
                        {item.changedFields.includes("role")
                          ? item.beforeRole + " → " + item.afterRole
                          : "Account details updated"}
                      </small>
                      <small>
                        <time dateTime={item.at}>
                          {new Date(item.at).toLocaleString()}
                        </time>
                        {" · "}Actor reference {item.actorRef}
                      </small>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="role-operation-status">
                No recent changes in this indexed sample.
              </p>
            )}
          </section>
        </>
      )}

      {/* Security screen */}
      {!loading && !error && screen === "security" && security && (
        <>
          <div className="role-operation-metrics">
            <div className="card">
              <span>
                <KeyRound size={15} /> Accounts
              </span>
              <strong>
                {security.services.accountsConfigured
                  ? "Configured"
                  : "Not configured"}
              </strong>
            </div>
            <div className="card">
              <span>
                <Database size={15} /> Storage
              </span>
              <strong>
                {security.services.storageConnected
                  ? "Connected"
                  : "Unavailable"}
              </strong>
            </div>
            <div className="card">
              <span>
                <ShieldCheck size={15} /> Admin grants
              </span>
              <strong>
                {security.canManageAdmins
                  ? "Primary admin authorized"
                  : "Primary approval required"}
              </strong>
            </div>
          </div>
          <section className="card role-operation-security">
            <h3>Verified service configuration</h3>
            <dl>
              <div>
                <dt>Storage provider</dt>
                <dd>{security.services.storageProvider || "Not available"}</dd>
              </div>
              <div>
                <dt>AI study service</dt>
                <dd>
                  {security.services.aiAgentConfigured
                    ? "Configured"
                    : "Not configured"}
                </dd>
              </div>
              <div>
                <dt>Account service</dt>
                <dd>
                  {security.services.accountsConfigured
                    ? "Configured"
                    : "Not configured"}
                </dd>
              </div>
            </dl>
            <p className="muted">
              This is live configuration status, not proof of a successful
              backup restore or security audit.
            </p>
          </section>
          <section className="card role-operation-security">
            <h3>Private role boundaries</h3>
            <dl>
              <div>
                <dt>Administrator</dt>
                <dd>{security.permissions.administrator}</dd>
              </div>
              <div>
                <dt>Instructor</dt>
                <dd>{security.permissions.instructor}</dd>
              </div>
              <div>
                <dt>Student</dt>
                <dd>{security.permissions.student}</dd>
              </div>
            </dl>
            <p className="muted">{security.note}</p>
          </section>
        </>
      )}

      {/* Role Management */}
      {screen === "roles" && security && (
        <section className="card" style={{ padding: 22 }}>
          <h3
            style={{
              marginBottom: 8,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <UserCheck size={19} style={{ color: "var(--v2-accent)" }} />
            Server Role Capabilities & Hierarchy
          </h3>
          <p
            style={{
              color: "var(--v2-muted)",
              fontSize: "0.9rem",
              marginBottom: 18,
            }}
          >
            Access control is enforced on every API route via verified sessions.
            Client-side navigation alone never authorizes access.
          </p>
          <div style={{ display: "grid", gap: 12 }}>
            <div
              style={{
                padding: "12px 16px",
                borderRadius: 10,
                background: "var(--v2-subtle)",
                border: "1px solid var(--v2-border)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 4,
                }}
              >
                <strong>Student</strong>
                <span className="tag blue">Default Role</span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.88rem",
                  color: "var(--v2-muted)",
                }}
              >
                Personal SAT study progress, adaptive practice, mock exams,
                mistake notebook, study planner, and joined classrooms.
              </p>
            </div>
            <div
              style={{
                padding: "12px 16px",
                borderRadius: 10,
                background: "var(--v2-subtle)",
                border: "1px solid var(--v2-border)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 4,
                }}
              >
                <strong>Instructor</strong>
                <span className="tag amber">Requires Admin Approval</span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.88rem",
                  color: "var(--v2-muted)",
                }}
              >
                Manage owned classrooms, invite students, publish assignments
                and quizzes, review submissions, and provide rubrics/feedback.
              </p>
            </div>
            <div
              style={{
                padding: "12px 16px",
                borderRadius: 10,
                background: "var(--v2-subtle)",
                border: "1px solid var(--v2-border)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 4,
                }}
              >
                <strong>Parent</strong>
                <span className="tag">Consent Required</span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.88rem",
                  color: "var(--v2-muted)",
                }}
              >
                Aggregated study summary and calendar task counts for linked
                students who gave in-app approval. Never accesses raw answers or
                notes.
              </p>
            </div>
            <div
              style={{
                padding: "12px 16px",
                borderRadius: 10,
                background: "var(--v2-subtle)",
                border: "1px solid var(--v2-border)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 4,
                }}
              >
                <strong>Learning Center</strong>
                <span className="tag">Teacher Approval Required</span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.88rem",
                  color: "var(--v2-muted)",
                }}
              >
                Aggregated classroom seat and activity summaries from consenting
                instructors. Private student records are never exposed.
              </p>
            </div>
            <div
              style={{
                padding: "12px 16px",
                borderRadius: 10,
                background: "var(--v2-subtle)",
                border: "1px solid var(--v2-border)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 4,
                }}
              >
                <strong>Administrator</strong>
                <span className="tag rose">Server Allowlisted</span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.88rem",
                  color: "var(--v2-muted)",
                }}
              >
                Platform management, staff approvals, user directory, system
                security, and audit logs. Admin grants require primary admin
                approval.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Learning Centers */}
      {screen === "centers" && (
        <section className="card" style={{ padding: 22 }}>
          <h3
            style={{
              marginBottom: 6,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Building2 size={19} style={{ color: "var(--v2-accent)" }} />
            Learning Centers Governance
          </h3>
          <p
            style={{
              color: "var(--v2-muted)",
              fontSize: "0.9rem",
              marginBottom: 16,
            }}
          >
            Oversee registered learning centers, organization status, and
            instructor affiliations across the platform.
          </p>
          <div className="role-operation-metrics">
            <div className="card">
              <span>Center directory</span>
              <strong>Not connected</strong>
            </div>
            <div className="card">
              <span>Instructor consent links</span>
              <strong>Protected</strong>
            </div>
            <div className="card">
              <span>Student records</span>
              <strong>Not shared</strong>
            </div>
          </div>
          <p className="muted" style={{ marginTop: 14 }}>
            Centers only receive aggregate classroom summaries from instructors
            who have approved a center invitation. Private student results are
            never shared.
          </p>
        </section>
      )}

      {/* Classroom Directory */}
      {screen === "classrooms" && (
        <section className="card" style={{ padding: 22 }}>
          <h3
            style={{
              marginBottom: 6,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <School size={19} style={{ color: "var(--v2-accent)" }} />
            Platform Classroom Directory Audit
          </h3>
          <p
            style={{
              color: "var(--v2-muted)",
              fontSize: "0.9rem",
              marginBottom: 16,
            }}
          >
            Inspect active classrooms across the system. Classrooms remain owned
            by their respective instructors.
          </p>
          <div className="role-operation-metrics">
            <div className="card">
              <span>Global directory</span>
              <strong>Not connected</strong>
            </div>
            <div className="card">
              <span>Owner-only access</span>
              <strong>Enforced</strong>
            </div>
            <div className="card">
              <span>Enrollment access</span>
              <strong>Server checked</strong>
            </div>
          </div>
        </section>
      )}

      {/* Content Governance */}
      {screen === "content" && (
        <section className="card" style={{ padding: 22 }}>
          <h3
            style={{
              marginBottom: 6,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Layers size={19} style={{ color: "var(--v2-accent)" }} />
            Content Governance & Licensing Compliance
          </h3>
          <p
            style={{
              color: "var(--v2-muted)",
              fontSize: "0.9rem",
              marginBottom: 16,
            }}
          >
            Standards and validation rules applied to all SAT questions, answer
            keys, and explanations.
          </p>
          <div style={{ display: "grid", gap: 10 }}>
            <div
              style={{
                padding: "10px 14px",
                borderRadius: 8,
                background: "var(--v2-subtle)",
                border: "1px solid var(--v2-border)",
              }}
            >
              <strong>Original Question Authoring:</strong> Question records include a rights declaration such as original or licensed.
              A declaration is metadata, not proof of permission. Verify the
              source and applicable license before publishing.
            </div>
            <div
              style={{
                padding: "10px 14px",
                borderRadius: 8,
                background: "var(--v2-subtle)",
                border: "1px solid var(--v2-border)",
              }}
            >
              <strong>Answer Key Protection:</strong> Solution keys and
              explanations are withheld on the server until grading is
              confirmed.
            </div>
            <div
              style={{
                padding: "10px 14px",
                borderRadius: 8,
                background: "var(--v2-subtle)",
                border: "1px solid var(--v2-border)",
              }}
            >
              <strong>College Board Disclaimer:</strong> SAT Studio is not
              affiliated with, licensed by, or endorsed by College Board.
            </div>
          </div>
        </section>
      )}

      {/* Database Reliability */}
      {screen === "database" && security && (
        <section className="card" style={{ padding: 22 }}>
          <h3
            style={{
              marginBottom: 6,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Database size={19} style={{ color: "var(--v2-accent)" }} />
            Database Reliability & Storage Health
          </h3>
          <p
            style={{
              color: "var(--v2-muted)",
              fontSize: "0.9rem",
              marginBottom: 16,
            }}
          >
            Storage engine integrity and compare-and-set concurrency safeguards.
          </p>
          <dl style={{ display: "grid", gap: 10, margin: "0 0 16px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                borderBottom: "1px solid var(--v2-border)",
                paddingBottom: 6,
              }}
            >
              <dt>Active Provider</dt>
              <dd>
                <strong>{security.services.storageProvider}</strong>
              </dd>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                borderBottom: "1px solid var(--v2-border)",
                paddingBottom: 6,
              }}
            >
              <dt>Connection Status</dt>
              <dd>
                <strong>
                  {security.services.storageConnected
                    ? "Online & Connected"
                    : "Unavailable"}
                </strong>
              </dd>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                borderBottom: "1px solid var(--v2-border)",
                paddingBottom: 6,
              }}
            >
              <dt>Concurrency Control</dt>
              <dd>
                <strong>
                  Atomic Compare-and-Set (CAS) with ETag / Version
                </strong>
              </dd>
            </div>
          </dl>
          <p className="muted">
            Versioned updates use atomic compare-and-set checks where supported.
            This status panel does not certify every write path or provider-level
            durability; remaining paths still require release testing.
          </p>
        </section>
      )}

      {/* Backup & Recovery */}
      {screen === "backups" && (
        <section className="card" style={{ padding: 22 }}>
          <h3
            style={{
              marginBottom: 6,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <ShieldCheck size={19} style={{ color: "var(--v2-accent)" }} />
            Backup & Disaster Recovery
          </h3>
          <p
            style={{
              color: "var(--v2-muted)",
              fontSize: "0.9rem",
              marginBottom: 16,
            }}
          >
            Backup and restore operations are not yet verified by this workspace. Treat the status below as an explicit release gate, not proof of recoverability.
          </p>
          <div className="role-operation-metrics">
            <div className="card">
              <span>Snapshot schedule</span>
              <strong>Not verified</strong>
            </div>
            <div className="card">
              <span>Restore integrity test</span>
              <strong>Not verified</strong>
            </div>
            <div className="card">
              <span>Recovery drill</span>
              <strong>Not completed</strong>
            </div>
          </div>
          <p className="muted" style={{ marginTop: 14 }}>
            A successful backup restore and an exam-recovery safety test must be completed before production release.
          </p>
        </section>
      )}

      {/* Platform Analytics */}
      {screen === "analytics" && (
        <section className="card" style={{ padding: 22 }}>
          <h3
            style={{
              marginBottom: 6,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <BarChart3 size={19} style={{ color: "var(--v2-accent)" }} />
            Platform Scope Overview
          </h3>
          <p
            style={{
              color: "var(--v2-muted)",
              fontSize: "0.9rem",
              marginBottom: 16,
            }}
          >
            This panel summarizes product scope. It does not currently display live usage or operational analytics.
          </p>
          <div className="family-stat-grid">
            <div className="card">
              <small>Defined workspaces</small>
              <strong>5 roles</strong>
              <span>Student, Instructor, Parent, Center, Admin</span>
            </div>
            <div className="card">
              <small>Target exam format</small>
              <strong>98 questions</strong>
              <span>54 RW + 44 Math</span>
            </div>
            <div className="card">
              <small>Exam routing design</small>
              <strong>2-stage</strong>
              <span>Module 1 & 2 Routing</span>
            </div>
            <div className="card">
              <small>Live usage metrics</small>
              <strong>Not connected</strong>
              <span>Immutable actor reference</span>
            </div>
          </div>
        </section>
      )}

      {/* Integrations */}
      {screen === "integrations" && security && (
        <section className="card" style={{ padding: 22 }}>
          <h3
            style={{
              marginBottom: 6,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Layers size={19} style={{ color: "var(--v2-accent)" }} />
            System Integrations & External Services
          </h3>
          <p
            style={{
              color: "var(--v2-muted)",
              fontSize: "0.9rem",
              marginBottom: 16,
            }}
          >
            Live status of external infrastructure and provider connections.
          </p>
          <dl style={{ display: "grid", gap: 10, margin: "0 0 16px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                borderBottom: "1px solid var(--v2-border)",
                paddingBottom: 6,
              }}
            >
              <dt>Database / Storage</dt>
              <dd>
                <strong>
                  {security.services.storageProvider} (
                  {security.services.storageConnected
                    ? "Connected"
                    : "Disconnected"}
                  )
                </strong>
              </dd>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                borderBottom: "1px solid var(--v2-border)",
                paddingBottom: 6,
              }}
            >
              <dt>AI Study Agent</dt>
              <dd>
                <strong>
                  {security.services.aiAgentConfigured
                    ? "Enabled"
                    : "Fallback mode (bounded heuristics)"}
                </strong>
              </dd>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                borderBottom: "1px solid var(--v2-border)",
                paddingBottom: 6,
              }}
            >
              <dt>Email Service (Resend)</dt>
              <dd>
                <strong>
                  Credentials required; delivery not verified
                </strong>
              </dd>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                borderBottom: "1px solid var(--v2-border)",
                paddingBottom: 6,
              }}
            >
              <dt>Framework</dt>
              <dd>
                <strong>Next.js 15 / React 19 / TypeScript</strong>
              </dd>
            </div>
          </dl>
        </section>
      )}
    </div>
  );
}
