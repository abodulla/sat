"use client";
import {PermissionHistory,RolePreview} from "./PermissionTools";
import type {PermissionEvent} from "@/lib/domain/permissions";
import {accessEventLabel} from "@/lib/domain/admin-activity";
import { useEffect, useState } from "react";
import {
  Activity,
  Database,
  KeyRound,
  RefreshCcw,
  ShieldCheck,
} from "lucide-react";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";
import { AdminStaffRequestsPanel } from "./AdminStaffRequestsPanel";
import { AdminCentersDirectoryPanel } from "./AdminCentersDirectoryPanel";
import { AdminClassroomsDirectoryPanel } from "./AdminClassroomsDirectoryPanel";
import { AdminContentGovernancePanel } from "./AdminContentGovernancePanel";
import { AdminBackupRecoveryPanel } from "./AdminBackupRecoveryPanel";
import { AdminPlatformAnalyticsPanel } from "./AdminPlatformAnalyticsPanel";
import { AdminIntegrationsPanel } from "./AdminIntegrationsPanel";
import { AdminDatabaseReliabilityPanel } from "./AdminDatabaseReliabilityPanel";

export type AdminScreen =
  | "approvals"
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
  history:PermissionEvent[];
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
  approvals: "Staff Approvals",
  roles: "Role Permissions",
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
export function AdminOperationsPage({ screen, accountId }: { screen: AdminScreen; accountId?: string | null }) {
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activity, setActivity] = useState<ActivityResponse | null>(null);
  const [security, setSecurity] = useState<SecurityResponse | null>(null);

  useEffect(() => {
    if (screen !== "activity" && screen !== "security") return;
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
          <h2>{TITLES[screen]}</h2>
          <p>
            {screen === "approvals"
              ? "Review instructor requests. Only the primary administrator can also review requests for administrator access."
                : screen === "activity"
                  ? "Review recent indexed-account permission changes, timestamps, and audit history."
                  : screen === "security"
                    ? "Review live account security, storage configuration, and access controls."
                    : screen === "roles"
                      ? "See what each account role can access."
                      : screen === "centers"
                        ? "Review learning center accounts and their current roles."
                        : screen === "classrooms"
                          ? "Audit platform classrooms, enrollment volumes, and course activity."
                          : screen === "content"
                            ? "Inspect question-bank counts, validation results and source metadata."
                            : screen === "database"
                              ? "Check storage availability and response times."
                              : screen === "backups"
                                ? "Check workspace snapshot configuration and recovery readiness."
                                : screen === "analytics"
                                  ? "Review indexed accounts and recent activity in the reporting sample."
                                  : "Check which services are configured."}
          </p>
        </div>
        {(screen === "activity" || screen === "security") && (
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
      {(screen === "activity" || screen === "security") && loading && (
        <p className="card role-operation-status" role="status">
          Loading records…
        </p>
      )}
      {(screen === "activity" || screen === "security") && error && (
        <p className="dash-warning" role="alert">
          {error}
        </p>
      )}

      {/* Activity screen */}
      {screen==="roles"&&accountId&&<RolePreview key={accountId} accountId={accountId}/>}
      {!loading && !error && screen === "activity" && activity && (
        <>
          <div className="role-operation-metrics">
            <div className="card">
              <span>Accounts reviewed</span>
              <strong>{activity.accountsInspected}</strong>
            </div>
            <div className="card">
              <span>Permission changes checked</span>
              <strong>{activity.scannedChangeCount}</strong>
            </div>
            <div className="card">
              <span>Recent events</span>
              <strong>{activity.events.length}</strong>
            </div>
          </div>
          <PermissionHistory events={activity.history}/>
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
                        {accessEventLabel(item.changedFields[0]) ? accessEventLabel(item.changedFields[0]) : item.changedFields.includes("extended-time-approved")?"Extra time approved":item.changedFields.includes("extended-time-revoked")?"Extra time revoked":item.changedFields.includes("role")
                          ? item.beforeRole + " → " + item.afterRole
                          : "Account details updated"}
                      </small>
                      <small>
                        <time dateTime={item.at}>
                          {new Date(item.at).toLocaleString("en-US")}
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
            <h3>Service configuration</h3>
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
              This is live configuration status, not proof of a successful backup restore or security audit.
            </p>
          </section>
          <section className="card role-operation-security">
            <h3>Role permissions</h3>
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

      {screen === "roles" && (
        <section className="card role-operation-security">
          <h3>Access by role</h3>
          <dl>
            <div><dt>Student</dt><dd>Practice, track scores, join classrooms and choose what to share with a parent.</dd></div>
            <div><dt>Instructor</dt><dd>Manage owned classrooms, publish coursework and grade submissions after staff approval.</dd></div>
            <div><dt>Parent</dt><dd>View a connected learner’s shared progress. Assignment summaries require separate consent.</dd></div>
            <div><dt>Learning center</dt><dd>Connect with instructors and request specific permissions for each classroom.</dd></div>
            <div><dt>Administrator</dt><dd>Manage accounts and instructor requests. Only the primary administrator can grant or revoke administrator access.</dd></div>
          </dl>
        </section>
      )}

      {/* Learning Centers */}
      {screen === "centers" && (
        <>
          <AdminCentersDirectoryPanel accountId={accountId}/>
          <section className="card" style={{ marginTop: 16 }}>
            <h3>Consent and data access</h3>
            <p className="muted">
              Connecting with an instructor shares no classroom data. The instructor must approve reporting for each classroom. The administrator directory does not expose student identities, grades, answers, classroom files, or private messages.
            </p>
          </section>
        </>
      )}

      {/* Classroom Directory */}
      {screen === "classrooms" && (
        <>
          <AdminClassroomsDirectoryPanel accountId={accountId}/>
          <section className="card" style={{ marginTop: 16 }}>
            <h3>Classroom access rules</h3>
            <p className="muted">
              Instructors retain ownership and control of their classrooms. This directory uses classroom-specific references and aggregate counts. It does not expose student identities, individual grades, answers, classroom files, or private messages.
            </p>
          </section>
        </>
      )}

      {/* Content Governance */}
      {screen === "content" && <AdminContentGovernancePanel />}

      {/* Database Reliability */}
      {screen === "database" && <AdminDatabaseReliabilityPanel key={accountId} accountId={accountId} />}

      {/* Backup & Recovery */}
      {screen === "backups" && <AdminBackupRecoveryPanel />}

      {/* Platform Analytics */}
      {screen === "analytics" && <AdminPlatformAnalyticsPanel />}

      {/* Integrations */}
      {screen === "integrations" && <AdminIntegrationsPanel accountId={accountId} />}

    </div>
  );
}
