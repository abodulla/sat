"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
  const { t: ui } = useInterfaceLanguage();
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
              ? ui("Review instructor requests. Only the primary administrator can also review requests for administrator access.")
                : screen === "activity"
                  ? ui("Review recent indexed-account permission changes, timestamps, and audit history.")
                  : screen === "security"
                    ? ui("Review live account security, storage configuration, and access controls.")
                    : screen === "roles"
                      ? ui("See what each account role can access.")
                      : screen === "centers"
                        ? ui("Review learning center accounts and their current roles.")
                        : screen === "classrooms"
                          ? ui("Audit platform classrooms, enrollment volumes, and course activity.")
                          : screen === "content"
                            ? ui("Inspect question-bank counts, validation results and source metadata.")
                            : screen === "database"
                              ? ui("Check storage availability and response times.")
                              : screen === "backups"
                                ? ui("Check workspace snapshot configuration and recovery readiness.")
                                : screen === "analytics"
                                  ? ui("Review indexed accounts and recent activity in the reporting sample.")
                                  : ui("Check which services are configured.")}
          </p>
        </div>
        {(screen === "activity" || screen === "security") && (
          <button
            className="btn secondary"
            type="button"
            disabled={loading}
            onClick={() => setVersion((v) => v + 1)}
          >
            <RefreshCcw size={16} /> {ui("Refresh")}
          </button>
        )}
      </header>

      {/* Staff Approvals screens */}
      {screen === "approvals" && <AdminStaffRequestsPanel />}
      {(screen === "activity" || screen === "security") && loading && (
        <p className="card role-operation-status" role="status">
          {ui("Loading records…")}
        </p>
      )}
      {(screen === "activity" || screen === "security") && error && (
        <p className="dash-warning" role="alert">
          {error}
        </p>
      )}

      {/* Activity screen */}
      {!loading && !error && screen === "activity" && activity && (
        <>
          <div className="role-operation-metrics">
            <div className="card">
              <span>{ui("Accounts reviewed")}</span>
              <strong>{activity.accountsInspected}</strong>
            </div>
            <div className="card">
              <span>{ui("Permission changes checked")}</span>
              <strong>{activity.scannedChangeCount}</strong>
            </div>
            <div className="card">
              <span>{ui("Recent events")}</span>
              <strong>{activity.events.length}</strong>
            </div>
          </div>
          <section className="card role-operation-security">
            <h3>{ui("Recent permission changes")}</h3>
            <p className="muted">{activity.note}</p>
            {activity.hasMore && (
              <p className="notice">
                {ui("Additional indexed accounts are outside this bounded sample.")}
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
                        {item.changedFields.includes("extended-time-approved")?ui("Extra time approved"):item.changedFields.includes("extended-time-revoked")?ui("Extra time revoked"):item.changedFields.includes("role")
                          ? item.beforeRole + " → " + item.afterRole
                          : ui("Account details updated")}
                      </small>
                      <small>
                        <time dateTime={item.at}>
                          {new Date(item.at).toLocaleString()}
                        </time>
                        {" · "}{ui("Actor reference")} {item.actorRef}
                      </small>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="role-operation-status">
                {ui("No recent changes in this indexed sample.")}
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
                <KeyRound size={15} /> {ui("Accounts")}
              </span>
              <strong>
                {security.services.accountsConfigured
                  ? ui("Configured")
                  : ui("Not configured")}
              </strong>
            </div>
            <div className="card">
              <span>
                <Database size={15} /> {ui("Storage")}
              </span>
              <strong>
                {security.services.storageConnected
                  ? ui("Connected")
                  : ui("Unavailable")}
              </strong>
            </div>
            <div className="card">
              <span>
                <ShieldCheck size={15} /> {ui("Admin grants")}
              </span>
              <strong>
                {security.canManageAdmins
                  ? ui("Primary admin authorized")
                  : ui("Primary approval required")}
              </strong>
            </div>
          </div>
          <section className="card role-operation-security">
            <h3>{ui("Service configuration")}</h3>
            <dl>
              <div>
                <dt>{ui("Storage provider")}</dt>
                <dd>{security.services.storageProvider || "Not available"}</dd>
              </div>
              <div>
                <dt>{ui("AI study service")}</dt>
                <dd>
                  {security.services.aiAgentConfigured
                    ? ui("Configured")
                    : ui("Not configured")}
                </dd>
              </div>
              <div>
                <dt>{ui("Account service")}</dt>
                <dd>
                  {security.services.accountsConfigured
                    ? ui("Configured")
                    : ui("Not configured")}
                </dd>
              </div>
            </dl>
            <p className="muted">
              {ui("This is live configuration status, not proof of a successful backup restore or security audit.")}
            </p>
          </section>
          <section className="card role-operation-security">
            <h3>{ui("Role permissions")}</h3>
            <dl>
              <div>
                <dt>{ui("Administrator")}</dt>
                <dd>{security.permissions.administrator}</dd>
              </div>
              <div>
                <dt>{ui("Instructor")}</dt>
                <dd>{security.permissions.instructor}</dd>
              </div>
              <div>
                <dt>{ui("Student")}</dt>
                <dd>{security.permissions.student}</dd>
              </div>
            </dl>
            <p className="muted">{security.note}</p>
          </section>
        </>
      )}

      {screen === "roles" && (
        <section className="card role-operation-security">
          <h3>{ui("Access by role")}</h3>
          <dl>
            <div><dt>{ui("Student")}</dt><dd>{ui("Practice, track scores, join classrooms and choose what to share with a parent.")}</dd></div>
            <div><dt>{ui("Instructor")}</dt><dd>{ui("Manage owned classrooms, publish coursework and grade submissions after staff approval.")}</dd></div>
            <div><dt>{ui("Parent")}</dt><dd>{ui("View a connected learner’s shared progress. Assignment summaries require separate consent.")}</dd></div>
            <div><dt>{ui("Learning center")}</dt><dd>{ui("View approved instructors’ classroom summaries. Each managed classroom needs its own approval.")}</dd></div>
            <div><dt>{ui("Administrator")}</dt><dd>{ui("Manage accounts and instructor requests. Only the primary administrator can grant or revoke administrator access.")}</dd></div>
          </dl>
        </section>
      )}

      {/* Learning Centers */}
      {screen === "centers" && (
        <>
          <AdminCentersDirectoryPanel accountId={accountId}/>
          <section className="card" style={{ marginTop: 16 }}>
            <h3>{ui("Consent and data access")}</h3>
            <p className="muted">
              {ui("A center receives only aggregate classroom summaries after an instructor explicitly approves its invitation. The administrator directory does not expose student identities, grades, answers, classroom files, or private messages.")}
            </p>
          </section>
        </>
      )}

      {/* Classroom Directory */}
      {screen === "classrooms" && (
        <>
          <AdminClassroomsDirectoryPanel />
          <section className="card" style={{ marginTop: 16 }}>
            <h3>{ui("Classroom access rules")}</h3>
            <p className="muted">
              {ui("Instructors retain ownership and control of their classrooms. This administrative directory shows aggregate counts only; it does not expose student identities, individual grades, answers, classroom files, or private messages.")}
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
