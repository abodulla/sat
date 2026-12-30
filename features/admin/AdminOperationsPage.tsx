"use client";
import {PermissionHistory,RolePreview} from "./PermissionTools";
import type {PermissionEvent} from "@/lib/domain/permissions";
import {accountAction} from "@/lib/domain/admin-activity";
import { useContext, useEffect, useState } from "react";
import { OverviewAI } from "@/features/dashboard/components/Overview";
import { StudioError, StudioLoading } from "@/components/atoms/StudioStatus";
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
import { AdminQuality } from "./AdminQuality";
import { ServiceOperations } from "./ServiceOperations";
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
  reason?:string;outcome?:string;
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
};

const TITLES: Record<AdminScreen, string> = {
  approvals: "Staff Approvals",
  roles: "Role Permissions",
  centers: "Learning Centers",
  classrooms: "Classroom Directory",
  content: "Content Governance",
  security: "Security Center",
  activity: "Permission Activity",
  database: "Database Reliability",
  backups: "Backup & Recovery",
  analytics: "Platform Analytics",
  integrations: "Integrations",
};

/** Operational pages use protected admin endpoints, never browser demo data. */
export function AdminOperationsPage({ screen, accountId }: { screen: AdminScreen; accountId?: string | null }) {
  const ai = useContext(OverviewAI);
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
      style={ai ? undefined : { maxWidth: 1050, margin: "0 auto" }}
    >
      <header className="role-operation-header">
        <div>
          <h2>{TITLES[screen]}</h2>
          <p>
            {screen === "approvals"
              ? "Review instructor requests. Only the primary administrator can also review requests for administrator access."
                : screen === "activity"
                  ? "See when access changed for recently indexed accounts."
                  : screen === "security"
                    ? "Check storage connectivity and who can grant administrator access."
                    : screen === "roles"
                      ? "See what each account role can access."
                      : screen === "centers"
                        ? "Review learning center accounts and their current roles."
                        : screen === "classrooms"
                          ? "Review enrollment and activity by classroom."
                          : screen === "content"
                            ? "Check question counts, validation results and sources."
                            : screen === "database"
                              ? "Check storage availability and response times."
                              : screen === "backups"
                                ? "Rehearse recovery in isolation and check snapshot retention."
                                : screen === "analytics"
                                  ? "Review AI explanations, provider costs, learning outcomes and account activity."
                                  : "Track outages, assign follow-up work and review service announcements."}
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
      {(screen === "activity" || screen === "security") && loading && (ai ? <StudioLoading>Loading records…</StudioLoading> : (
        <p className="card role-operation-status" role="status">
          Loading records…
        </p>
      ))}
      {(screen === "activity" || screen === "security") && error && (ai ? (
        <StudioError title={TITLES[screen] + " unavailable"} message={error} onRetry={() => setVersion(v => v + 1)} busy={loading} />
      ) : (
        <p className="dash-warning" role="alert">
          {error}
        </p>
      ))}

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
                More accounts exist beyond the ones reviewed here.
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
                        {accountAction(item)}
                        {item.reason && " · "+item.reason}
                        {item.outcome && " · "+item.outcome}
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
            </dl>
            <p className="muted">
              Configured services still need delivery and recovery tests.
            </p>
          </section>
        </>
      )}

      {(screen === "roles" || (screen === "security" && !loading && !error && security)) && (
        <section className="card role-operation-security">
          <h3>Access by role</h3>
          <dl className="permission-list">
            <div><dt>Student</dt><dd>Practice, track scores, join classrooms and choose what to share with a parent.</dd></div>
            <div><dt>Instructor</dt><dd>Manage owned classrooms, publish coursework and grade submissions after staff approval.</dd></div>
            <div><dt>Parent</dt><dd>View progress after student approval. Assignment summaries require separate consent.</dd></div>
            <div><dt>Learning center</dt><dd>Request enrollment, schedule, attendance and reporting permissions separately for each classroom.</dd></div>
            <div><dt>Administrator</dt><dd>Manage accounts and instructor requests. Only the primary administrator can grant or revoke administrator access.</dd></div>
          </dl>
        </section>
      )}

      {/* Learning Centers */}
      {screen === "centers" && (
        <>
          <AdminCentersDirectoryPanel accountId={accountId}/>
          <details className="card" style={{ marginTop: 16 }}>
            <summary>Consent and data access</summary>
            <p className="muted">
              Connecting with an instructor shares no classroom data. The instructor must approve reporting for each classroom. Managing enrollment, scheduling and attendance also requires approval for each class. Students see the center’s access before requesting enrollment. This directory excludes learner records.
            </p>
          </details>
        </>
      )}

      {screen === "classrooms" && <AdminClassroomsDirectoryPanel accountId={accountId} />}

      {/* Content Governance */}
      {screen === "content" && <AdminContentGovernancePanel key={accountId} accountId={accountId}/>}

      {/* Database Reliability */}
      {screen === "database" && <AdminDatabaseReliabilityPanel key={accountId} accountId={accountId} />}

      {/* Backup & Recovery */}
      {screen === "backups" && accountId && (
        <ServiceOperations area="recovery" key={accountId} accountId={accountId} />
      )}
      {screen === "backups" && <AdminBackupRecoveryPanel />}

      {/* Platform Analytics */}
      {screen === "analytics" && accountId && (
        <AdminQuality key={accountId} accountId={accountId} />
      )}
      {screen === "analytics" && <AdminPlatformAnalyticsPanel accountId={accountId} />}

      {/* Integrations */}
      {screen === "integrations" && accountId && (
        <ServiceOperations area="services" key={accountId} accountId={accountId} />
      )}
      {screen === "integrations" && <AdminIntegrationsPanel accountId={accountId} />}

    </div>
  );
}
