import {
  defaultFreeEntitlements,
  parseStudentEntitlements,
} from "../../domain/student-entitlements.ts";
import { appearancePreferencePatch } from "../../domain/appearance-preferences.ts";
import {
  defaultWorkspaceAppearance,
  readWorkspaceAppearance,
  type WorkspaceAppearanceSnapshot,
} from "../../domain/workspace-appearance.ts";
import { randomUUID } from "node:crypto";
import {
  AtomicConflictError,
  retryAtomicUpdate,
} from "../../domain/atomic-update.ts";
import {
  FEATURE_IDS,
  FEATURE_ROLES,
  PLAN_ROLES,
  PREFERENCE_FEATURES,
  WORKSPACE_FEATURES,
  isFeatureId,
  isWithinAccessPeriod,
  type EntitlementDecision,
  type EntitlementSnapshot,
  type FeatureGrant,
  type FeatureId,
  type PlanAssignment,
  type PlanBenefits,
  type PlanDefinition,
  type PlanRole,
  type PlanVersion,
  type WorkspacePreferences,
} from "../../domain/entitlements.ts";
import type { AccountRole } from "../../roles.ts";
import { ApplicationError } from "../errors.ts";
import type { KeyValueStore } from "../storage/types.ts";
import {
  DAY_MS,
  EntitlementFailure,
  PREFERENCE_KEYS,
  STANDARD_FEATURES,
  activeAssignment,
  benefits,
  boolean,
  conflict,
  count,
  forbid,
  invalid,
  object,
  parsePreferences,
  planId,
  text,
  usageWindow,
} from "./policy.ts";

type Actor = { id: string; role: AccountRole };
type AuditEntry = {
  id: string;
  at: string;
  actorId: string;
  action: string;
  detail: string;
  reason: string;
};
type Catalog = {
  schema: 1;
  revision: number;
  plans: Record<string, PlanDefinition>;
  baseline: Partial<Record<PlanRole, PlanBenefits>>;
  availability?: Partial<Record<FeatureId, boolean>>;
  audit: AuditEntry[];
};
type Counter = { period: string; used: number; total: number };
type AccountRecord = {
  schema: 1;
  revision: number;
  assignments: PlanAssignment[];
  grants: FeatureGrant[];
  counters: Record<string, Counter>;
  preferences: EntitlementSnapshot["preferences"];
  audit: AuditEntry[];
};
type Evaluation = {
  decision: EntitlementDecision;
  reservation?: { key: string; period: string };
};
const CATALOG_KEY = "commercial:v1:catalog";
const accountKey = (id: string) => `commercial:v1:account:${id}`;
const emptyCatalog = (): Catalog => ({
  schema: 1,
  revision: 0,
  plans: {},
  baseline: {},
  audit: [],
});
const emptyAccount = (): AccountRecord => ({
  schema: 1,
  revision: 0,
  assignments: [],
  grants: [],
  counters: {},
  preferences: { revision: 0, values: {} },
  audit: [],
});

function planRole(value: unknown): value is PlanRole {
  return PLAN_ROLES.some((role) => role === value);
}

function admin(actor: Actor) {
  if (actor.role !== "admin")
    throw new EntitlementFailure(
      "role_forbidden",
      "Administrator access required.",
      403,
    );
}

function validAccountId(value: unknown): string {
  if (typeof value !== "string" || !/^[a-z0-9][a-z0-9-]{0,127}$/i.test(value))
    return invalid("Enter a valid account ID.");
  return value;
}

function evaluate(
  role: AccountRole,
  feature: FeatureId,
  catalog: Catalog,
  account: AccountRecord,
  plan: ReturnType<typeof activeAssignment>,
  now: number,
  scopeAllowed: boolean,
): Evaluation {
  const denied = (reason: EntitlementDecision["reason"]): Evaluation => ({
    decision: { allowed: false, reason, source: null, usage: null },
  });
  if (!FEATURE_ROLES[feature].includes(role) || !planRole(role))
    return denied("role_forbidden");
  if (!scopeAllowed) return denied("scope_forbidden");
  if (catalog.availability?.[feature] === false)
    return denied("feature_unavailable");
  if (
    account.grants.some(
      (grant) =>
        grant.feature === feature &&
        !grant.revokedAt &&
        isWithinAccessPeriod(grant.startsAt, grant.endsAt, now),
    )
  )
    return {
      decision: {
        allowed: true,
        reason: "allowed",
        source: "grant",
        usage: null,
      },
    };

  const planBenefit = plan?.version.benefits[feature];
  const benefit = planBenefit ??
    catalog.baseline[role]?.[feature] ?? {
      enabled: STANDARD_FEATURES.includes(feature),
    };
  if (!benefit.enabled) return denied("feature_unavailable");
  const assignment = planBenefit ? (plan?.assignment ?? null) : null;
  const source = assignment ? "plan" : "baseline";
  if (!benefit.limit)
    return {
      decision: { allowed: true, reason: "allowed", source, usage: null },
    };

  const window = usageWindow(benefit.limit, now, assignment);
  if (!window) return denied("feature_unavailable");
  const key = `${assignment?.id ?? role}:${feature}:${benefit.limit.window}`;
  const counter = account.counters[key];
  const used = counter?.period === window.start ? counter.used : 0;
  const remaining = Math.max(0, benefit.limit.count - used);
  return {
    decision: {
      allowed: remaining > 0,
      reason: remaining > 0 ? "allowed" : "usage_limit",
      source,
      usage: {
        limit: benefit.limit.count,
        used,
        remaining,
        resetsAt: window.end,
      },
    },
    reservation: { key, period: window.start },
  };
}

export function createEntitlementService(
  store: Pick<KeyValueStore, "get" | "setIfAbsent" | "compareAndSet">,
  lookupAccount: (id: string) => Promise<Actor | null>,
  clock: () => number = Date.now,
  currentAdmin = async (id: string) =>
    (await lookupAccount(id))?.role === "admin",
) {
  async function confirmAdmin(actor: Actor) {
    if (!(await currentAdmin(actor.id)))
      throw new EntitlementFailure(
        "role_forbidden",
        "Administrator access changed.",
        403,
      );
  }

  async function read<T extends { schema: number }>(
    key: string,
  ): Promise<T | null> {
    const current = await store.get<T>(key);
    if (current && current.schema !== 1)
      throw new Error("Unsupported commercial schema.");
    return current;
  }
  async function edit<T extends { schema: number }, R>(
    key: string,
    update: (
      record: T | null,
    ) => { result: R; next?: T } | Promise<{ result: R; next?: T }>,
  ): Promise<R> {
    try {
      return await retryAtomicUpdate(
        () => read<T>(key),
        update,
        (previous, next) =>
          previous === null
            ? store.setIfAbsent(key, next)
            : store.compareAndSet(key, previous, next),
        12,
      );
    } catch (error) {
      if (error instanceof AtomicConflictError)
        return conflict(
          "This record changed while you were saving. Refresh and retry.",
        );
      throw error;
    }
  }
  const catalog = async () =>
    (await read<Catalog>(CATALOG_KEY)) ?? emptyCatalog();
  const account = async (id: string) =>
    (await read<AccountRecord>(accountKey(id))) ?? emptyAccount();
  // Existing Phase 3 records stay intact. Once a commercial preference edit
  // commits, its revision takes precedence, including a deliberate reset.
  async function withPreferences(actor: Actor, record: AccountRecord) {
    if (actor.role !== "student" || record.preferences.revision !== 0)
      return record;
    const user = await store.get<{
      workspaceAppearance?: WorkspaceAppearanceSnapshot;
    }>(`user:${actor.id}`);
    const legacy = readWorkspaceAppearance(user?.workspaceAppearance);
    if (!legacy.revision) return record;
    const patch = appearancePreferencePatch(
      defaultWorkspaceAppearance,
      legacy.appearance,
    );
    return {
      ...record,
      preferences: {
        revision: legacy.revision,
        values: Object.fromEntries(
          Object.entries(patch).filter(([, value]) => value != null),
        ) as Partial<WorkspacePreferences>,
      },
    };
  }
  function snapshot(
    actor: Actor,
    config: Catalog,
    record: AccountRecord,
    now: number,
  ): EntitlementSnapshot {
    const plan = activeAssignment(
      record.assignments,
      config.plans,
      actor.role,
      now,
    );
    const features = Object.fromEntries(
      FEATURE_IDS.map((feature) => [
        feature,
        evaluate(actor.role, feature, config, record, plan, now, true).decision,
      ]),
    ) as EntitlementSnapshot["features"];
    const values = Object.fromEntries(
      Object.entries(record.preferences.values).filter(
        ([key]) =>
          features[PREFERENCE_FEATURES[key as keyof WorkspacePreferences]]
            ?.allowed,
      ),
    );
    return {
      role: actor.role,
      activePlan: plan?.assignment ?? null,
      features,
      workspaces: {
        ai: features[WORKSPACE_FEATURES.ai].allowed,
        dynamic: features[WORKSPACE_FEATURES.dynamic].allowed,
      },
      preferences: { revision: record.preferences.revision, values },
    };
  }

  function planView(
    actor: Actor,
    config: Catalog,
    record: AccountRecord,
    now: number,
  ) {
    const access = snapshot(actor, config, record, now);
    const history = record.assignments
      .map((assignment) => {
        const version =
          config.plans[assignment.planId]?.versions[assignment.planVersion - 1];
        const status = assignment.endedAt
          ? "ended"
          : now >= Date.parse(assignment.endsAt)
            ? "expired"
            : access.activePlan?.id === assignment.id
              ? "active"
              : "inactive";
        return { assignment, version, status };
      })
      .reverse();
    const plans = Object.values(config.plans).flatMap((definition) => {
      const version = definition.versions.at(-1);
      return definition.active &&
        version?.roles.some((role) => role === actor.role)
        ? [version]
        : [];
    });
    return { access, history, plans, checkoutAvailable: false };
  }

  function entry(
    actor: Actor,
    action: string,
    detail: string,
    reason: string,
  ): AuditEntry {
    return {
      id: randomUUID(),
      at: new Date(clock()).toISOString(),
      actorId: actor.id,
      action,
      detail,
      reason,
    };
  }

  function accountView(
    target: Actor,
    config: Catalog,
    record: AccountRecord,
    now: number,
  ) {
    const { access, ...view } = planView(target, config, record, now);
    const { preferences: _preferences, ...adminAccess } = access;
    return {
      ...view,
      accountId: target.id,
      access: adminAccess,
      record: {
        revision: record.revision,
        grants: record.grants,
        counters: record.counters,
        audit: record.audit,
      },
    };
  }

  return {
    async snapshot(actor: Actor) {
      const [config, record] = await Promise.all([
        catalog(),
        account(actor.id),
      ]);
      return snapshot(
        actor,
        config,
        await withPreferences(actor, record),
        clock(),
      );
    },
    async plan(actor: Actor) {
      const [config, record] = await Promise.all([
        catalog(),
        account(actor.id),
      ]);
      return planView(
        actor,
        config,
        await withPreferences(actor, record),
        clock(),
      );
    },
    async require(
      actor: Actor,
      feature: FeatureId,
      options: {
        consume?: boolean;
        scopeAllowed?: boolean;
        additionalUsage?: readonly FeatureId[];
      } = {},
    ) {
      const resolve = async (record: AccountRecord) => {
        const config = await catalog();
        const now = clock();
        const plan = activeAssignment(
          record.assignments,
          config.plans,
          actor.role,
          now,
        );
        // A successful reply and its tools share one allowance transaction.
        // Re-evaluate every distinct feature on each conditional-write retry.
        const evaluations = Array.from(
          new Set([feature, ...(options.additionalUsage ?? [])]),
          (id) => {
            const evaluation = evaluate(
              actor.role,
              id,
              config,
              record,
              plan,
              now,
              options.scopeAllowed !== false,
            );
            if (!evaluation.decision.allowed) forbid(evaluation.decision, id);
            return evaluation;
          },
        );
        const result = evaluations[0].decision;
        if (!options.consume) return { result };
        let changed = false;
        for (const { reservation, decision } of evaluations) {
          if (!reservation) continue;
          const before = record.counters[reservation.key];
          record.counters[reservation.key] = {
            period: reservation.period,
            used: (decision.usage?.used ?? 0) + 1,
            total: (before?.total ?? 0) + 1,
          };
          changed = true;
        }
        return changed ? { result, next: record } : { result };
      };
      if (!options.consume)
        return (await resolve(await account(actor.id))).result;
      return edit<AccountRecord, EntitlementDecision>(
        accountKey(actor.id),
        (record) => resolve(record ?? emptyAccount()),
      );
    },
    async savePreferences(actor: Actor, input: Record<string, unknown>) {
      if (actor.role !== "student")
        throw new EntitlementFailure(
          "role_forbidden",
          "Student workspace required.",
          403,
        );
      const revision = count(
        input.expectedRevision,
        "the preference revision",
        0,
        Number.MAX_SAFE_INTEGER,
      );
      const patch = parsePreferences(input.preferences);
      return edit<AccountRecord, EntitlementSnapshot["preferences"]>(
        accountKey(actor.id),
        async (record) => {
          record = await withPreferences(actor, record ?? emptyAccount());
          if (record.preferences.revision !== revision)
            return conflict(
              "Preferences changed in another session. Refresh and retry.",
            );
          const config = await catalog();
          const now = clock();
          const current = snapshot(actor, config, record, now);
          function apply<K extends keyof WorkspacePreferences>(key: K) {
            const value = patch[key];
            if (value === undefined) return;
            if (value === null) {
              delete record!.preferences.values[key];
              return;
            }
            const feature = PREFERENCE_FEATURES[key];
            if (!current.features[feature].allowed)
              forbid(current.features[feature], feature);
            record!.preferences.values[key] = value;
          }
          PREFERENCE_KEYS.forEach(apply);
          record.preferences.revision++;
          return {
            result: snapshot(actor, config, record, now).preferences,
            next: record,
          };
        },
      );
    },
    async adminCatalog(actor: Actor) {
      admin(actor);
      return catalog();
    },
    async saveCatalog(actor: Actor, input: Record<string, unknown>) {
      admin(actor);
      const revision = count(
        input.expectedRevision,
        "the catalog revision",
        0,
        Number.MAX_SAFE_INTEGER,
      );
      const reason = text(input.reason, "a reason", 300);
      return edit<Catalog, Catalog>(CATALOG_KEY, async (record) => {
        record ??= emptyCatalog();
        if (record.revision !== revision)
          return conflict("The catalog changed. Refresh before saving.");
        if (input.action === "set-baseline") {
          const role = input.role;
          if (!planRole(role))
            return invalid("Choose a supported baseline role.");
          record.baseline[role] = benefits(input.benefits, [role], false);
          record.audit.push(entry(actor, "baseline.updated", role, reason));
        } else if (input.action === "set-feature-availability") {
          const feature = input.feature;
          if (!isFeatureId(feature))
            return invalid("Choose a registered feature.");
          const enabled = boolean(input.enabled);
          record.availability ??= {};
          record.availability[feature] = enabled;
          record.audit.push(
            entry(
              actor,
              enabled ? "feature.enabled" : "feature.disabled",
              feature,
              reason,
            ),
          );
        } else if (input.action === "publish-plan") {
          const id = planId(input.planId);
          const roles: unknown = input.roles;
          if (
            !Array.isArray(roles) ||
            !roles.length ||
            !roles.every(planRole) ||
            new Set(roles).size !== roles.length
          )
            return invalid("Choose distinct roles eligible for this plan.");
          const existing = Object.hasOwn(record.plans, id)
            ? record.plans[id]
            : undefined;
          const versions = existing?.versions ?? [];
          const tier = input.tier;
          if (
            tier !== undefined &&
            tier !== "Free" &&
            tier !== "Plus" &&
            tier !== "Pro"
          )
            return invalid("Choose Free, Plus or Pro.");
          let allowances;
          if (tier) {
            if (!roles.includes("student"))
              return invalid("Select the student role for a tier.");
            try {
              allowances =
                tier === "Free"
                  ? defaultFreeEntitlements
                  : parseStudentEntitlements(input.allowances);
            } catch {
              return invalid(
                "Set whole-number hourly allowances from 0 to 120.",
              );
            }
          }
          const version: PlanVersion = {
            ...(tier && { tier, allowances }),
            planId: id,
            version: versions.length + 1,
            name: text(input.name, "a plan name", 80),
            description: text(input.description, "a plan description", 500),
            roles,
            durationDays: count(
              input.durationDays,
              "the duration in days",
              1,
              3650,
            ),
            benefits: benefits(input.benefits, roles, true),
            createdAt: new Date(clock()).toISOString(),
          };
          record.plans[id] = {
            active: boolean(input.active),
            versions: [...versions, version],
          };
          record.audit.push(
            entry(actor, "plan.published", `${id} v${version.version}`, reason),
          );
        } else if (input.action === "set-availability") {
          const id = planId(input.planId);
          if (!Object.hasOwn(record.plans, id))
            return invalid("Choose an existing plan.");
          const active = boolean(input.active);
          record.plans[id].active = active;
          record.audit.push(
            entry(
              actor,
              active ? "plan.activated" : "plan.deactivated",
              id,
              reason,
            ),
          );
        } else {
          return invalid("Choose a supported catalog action.");
        }
        record.revision++;
        // Recheck after the read and on each conditional-write retry.
        await confirmAdmin(actor);
        return { result: record, next: record };
      });
    },
    async adminAccount(actor: Actor, targetId: unknown) {
      admin(actor);
      const id = validAccountId(targetId);
      const [target, config, record] = await Promise.all([
        lookupAccount(id),
        catalog(),
        account(id),
      ]);
      if (!target) throw new ApplicationError("Account not found.", 404);
      return accountView(target, config, record, clock());
    },
    async updateAccount(actor: Actor, input: Record<string, unknown>) {
      admin(actor);
      const id = validAccountId(input.accountId);
      const revision = count(
        input.expectedRevision,
        "the account revision",
        0,
        Number.MAX_SAFE_INTEGER,
      );
      const reason = text(input.reason, "a reason", 300);
      const action = input.action;
      return edit<AccountRecord, ReturnType<typeof accountView>>(
        accountKey(id),
        async (record) => {
          record ??= emptyAccount();
          if (record.revision !== revision)
            return conflict("Account access changed. Refresh before saving.");
          const [target, config] = await Promise.all([
            lookupAccount(id),
            catalog(),
          ]);
          if (!target) throw new ApplicationError("Account not found.", 404);
          const now = clock();
          const at = new Date(now).toISOString();
          if (action === "assign-plan") {
            const plan = planId(input.planId);
            const version = Object.hasOwn(config.plans, plan)
              ? config.plans[plan].versions.at(-1)
              : undefined;
            if (!config.plans[plan]?.active || !version)
              return invalid("Choose an active plan.");
            if (!version.roles.some((role) => role === target.role))
              return invalid("The account role is ineligible for this plan.");
            if (input.planVersion !== version.version)
              return conflict(
                "A new plan version is available. Refresh before assigning it.",
              );
            const source = input.source;
            if (source !== "manual" && source !== "promotion")
              return invalid("Choose a manual or promotional assignment.");
            const assignment: PlanAssignment = {
              ...(version.tier &&
                target.role === "student" && {
                  tier: version.tier,
                  allowances: version.allowances,
                }),
              id: randomUUID(),
              planId: plan,
              planVersion: version.version,
              source,
              startsAt: at,
              endsAt: new Date(
                now + version.durationDays * DAY_MS,
              ).toISOString(),
            };
            for (const previous of record.assignments) {
              if (!previous.endedAt && now < Date.parse(previous.endsAt)) {
                previous.endedAt = at;
                previous.replacedBy = assignment.id;
              }
            }
            record.assignments.push(assignment);
            record.audit.push(
              entry(actor, "assignment.created", assignment.id, reason),
            );
          } else if (action === "end-plan") {
            const previous = record.assignments.find(
              (item) => item.id === input.assignmentId,
            );
            if (
              !previous ||
              previous.endedAt ||
              now >= Date.parse(previous.endsAt)
            )
              return invalid("Choose a current assignment.");
            previous.endedAt = at;
            record.audit.push(
              entry(actor, "assignment.ended", previous.id, reason),
            );
          } else if (action === "grant-feature") {
            const feature = input.feature;
            if (
              !isFeatureId(feature) ||
              !FEATURE_ROLES[feature].includes(target.role)
            )
              return invalid("Choose a feature available to the account role.");
            const duration = count(
              input.durationDays,
              "the grant duration in days",
              1,
              3650,
            );
            const grant = {
              id: randomUUID(),
              feature,
              startsAt: at,
              endsAt: new Date(now + duration * DAY_MS).toISOString(),
            };
            record.grants.push(grant);
            record.audit.push(entry(actor, "grant.created", grant.id, reason));
          } else if (action === "revoke-grant") {
            const grant = record.grants.find(
              (item) => item.id === input.grantId,
            );
            if (!grant || grant.revokedAt || now >= Date.parse(grant.endsAt))
              return invalid("Choose a current grant.");
            grant.revokedAt = at;
            record.audit.push(entry(actor, "grant.revoked", grant.id, reason));
          } else {
            return invalid("Choose a supported account action.");
          }
          record.revision++;
          await confirmAdmin(actor);
          return {
            result: accountView(target, config, record, now),
            next: record,
          };
        },
      );
    },
  };
}
