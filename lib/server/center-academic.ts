import "server-only";
import { randomUUID } from "node:crypto";
import type { Account } from "./auth/accounts";
import { loggedInAccount } from "./auth/sessions";
import { kvGet, kvCompareAndSet, kvSetNX } from "./storage";
import { ApplicationError, reject } from "./errors";
import { appendIndex, checkedDuty, placementFor } from "./center-management";
import { approvedRecord } from "./consent-links";
import { centerRestricted } from "../domain/center-review";
import {
  canReport,
  hasCenterEnrollmentConsent,
  managementScopes,
} from "../domain/center-management";
import { activeAt } from "../domain/permissions";
import { workspaceRevision as hash } from "../domain/workspace-revisions";
import { retryAtomicUpdate } from "../domain/atomic-update";
import type { AcademicRoom } from "../domain/teaching-evidence";
import { field, instant, type Input } from "../domain/lesson-actions";
import {
  period,
  dateOnly,
  academicReport,
  academicCsv,
} from "../domain/center-academic";
import { summary, respond, type Survey } from "../domain/course-feedback";
import { requireFeature } from "./entitlements/http";
import {
  reviewIndex,
  reviewKey,
  checkReviewSlot,
  withInstructorCalendar,
  type ReviewMeeting,
  type ActionOwner,
} from "./review-schedule";
const denied = (): never =>
  reject("This classroom no longer shares the requested record.", 403);
const stale = (): never =>
  reject("Access or evidence changed. Refresh this classroom.", 409);
const id = (x: unknown) =>
  typeof x === "string" && /^[a-f0-9-]{36}$/i.test(x) ? x : denied();
async function access(actor: Account, input: Input) {
  const room =
    (await kvGet<AcademicRoom>("academy-room:" + id(input.classroomId))) ??
    denied();
  const management = room.centerManagement ?? denied(),
    center = management.centerId;
  const admin =
    actor.role === "center" && actor.id === center && !centerRestricted(actor);
  const grant = await approvedRecord("center", room.teacherId, center);
  if (!grant || !canReport(room, center)) return denied();
  const site = await placementFor(center, room.id);
  if (input.branchId && input.branchId !== site.branch?.id) return denied();
  const scope = hash([
    room.id,
    center,
    grant.requestedAt,
    management.revision,
    site.placement,
    site.branch?.id,
  ]);
  const member = room.members.find((m) => m.id === actor.id);
  if (actor.role === "student") {
    if (!member || !hasCenterEnrollmentConsent(room, member)) return denied();
  } else if (actor.role === "instructor") {
    if (!managementScopes(room).includes("schedule")) return denied();
    if (actor.id !== room.teacherId) {
      const g = await checkedDuty(room, actor);
      if (!g.accepted || !activeAt(g) || !g.scopes.includes("schedule"))
        return denied();
    }
  } else if (!admin) return denied();
  return { scope, room, management, site, admin, center, member };
}
type Access = Awaited<ReturnType<typeof access>>;
async function fresh(actor: Account, input: Input, initial: Access) {
  const current = await loggedInAccount();
  if (!current || current.id !== actor.id || current.role !== actor.role)
    return denied();
  const result = await access(current, input);
  if (
    result.scope !== initial.scope ||
    result.member?.joinedAt !== initial.member?.joinedAt
  )
    return stale();
  return result;
}
function mutate<T>(key: string, edit: (rows: T[]) => Promise<void>) {
  return retryAtomicUpdate<T[], void>(
    () => kvGet<T[]>(key),
    async (old) => {
      const next = old ?? [];
      await edit(next);
      return { next, result: undefined };
    },
    (prev, next) =>
      prev ? kvCompareAndSet(key, prev, next) : kvSetNX(key, next),
  );
}
const token = (s: Survey, m: { id: string; joinedAt: string }) =>
  hash([s.id, m.id, m.joinedAt]);
async function surveys(actor: Account, input: Input, a: Access) {
  const key = "course-surveys:v1:" + a.scope;
  if (input.action) {
    if (input.confirm !== true) reject("Confirm your decision first.");
    await mutate<Survey>(key, async (rows) => {
      const { room, member, admin } = await fresh(actor, input, a);
      if (input.action === "survey" && admin) {
        const { from, to } = period(input.from, input.to).current;
        if (
          to < room.createdAt.slice(0, 10) ||
          rows.some((s) => !s.closed || (s.from <= to && from <= s.to))
        )
          reject(
            "Choose a separate, completed course period after the classroom opened.",
            409,
          );
        const s: Survey = {
          id: randomUUID(),
          from,
          to,
          closed: false,
          eligibility: {},
          totals: { clarity: 0, pacing: 0, suggestions: [0, 0, 0] },
        };
        for (const m of room.members)
          if (
            hasCenterEnrollmentConsent(room, m) &&
            m.joinedAt.slice(0, 10) <= to
          )
            s.eligibility[token(s, m)] = false;
        if (!Object.keys(s.eligibility).length)
          reject("No eligible enrollments in this period.");
        rows.push(s);
      } else {
        const s =
          rows.find((s) => s.id === input.survey && !s.closed) ?? stale();
        if (input.action === "respond" && actor.role === "student" && member)
          respond(s, token(s, member), input);
        else if (input.action === "close" && admin) s.closed = true;
        else denied();
      }
    });
  }
  const rows = (await kvGet<Survey[]>(key)) ?? [];
  if (a.admin) return rows.map(summary).reverse();
  if (!a.member) return denied();
  const m = a.member;
  return rows
    .filter((s) => !s.closed && Object.hasOwn(s.eligibility, token(s, m)))
    .map((s) => ({
      id: s.id,
      from: s.from,
      to: s.to,
      submitted: s.eligibility[token(s, m)],
    }));
}
async function staff(a: Access) {
  const { room, scope, management } = a;
  if (!managementScopes(room).includes("schedule")) return [];
  const list: ActionOwner[] = [
    {
      id: room.teacherId,
      name: room.teacherName,
      grant: scope,
      expiresAt: management.expiresAt,
    },
  ];
  for (const g of room.centerStaff ?? []) {
    if (!g.accepted || !g.scopes.includes("schedule") || !activeAt(g)) continue;
    const account = await kvGet<Account>("user:" + g.staffId);
    if (
      !account ||
      account.suspended ||
      account.deletedAt ||
      account.emailVerificationRequired ||
      account.role !== "instructor"
    )
      continue;
    try {
      await checkedDuty(room, account);
      list.push({
        id: account.id,
        name: account.name,
        grant: g.id,
        expiresAt: Math.min(
          g.expiresAt ?? Number.MAX_SAFE_INTEGER,
          management.expiresAt ?? Number.MAX_SAFE_INTEGER,
          account.staffExpiresAt ?? Number.MAX_SAFE_INTEGER,
        ),
      });
    } catch (e) {
      if (!(e instanceof ApplicationError && e.status === 403)) throw e;
    }
  }
  return list;
}
function reportFor(a: Access, input: Input) {
  return academicReport(
    a.room,
    period(input.from, input.to),
    a.site.branch?.name ?? null,
  );
}
async function editMeeting(actor: Account, input: Input, a: Access) {
  if (input.confirm !== true) reject("Confirm your decision first.");
  const { center, room, scope, admin } = a;
  const save = () =>
    mutate<ReviewMeeting>(reviewKey(center), async (rows) => {
      const latest = await fresh(actor, input, a);
      const owners = await staff(latest);
      if (!owners.length) return denied();
      const by = actor.name,
        at = Date.now();
      if (input.action === "schedule" && admin) {
        const report = reportFor(latest, input),
          revision = hash([scope, report]);
        if (input.revision !== revision) return stale();
        const start = Date.parse(instant(input.start)),
          end = start + 30 * 60000;
        if (
          start <= at ||
          start > at + 90 * 86400000 ||
          end > (latest.management.expiresAt ?? Infinity)
        )
          reject("Choose a future time within 90 days and the current grant.");
        if (rows.some((s) => s.start < end && s.end > start))
          reject("The coordinator already has a review at this time.", 409);
        await checkReviewSlot(center, room.teacherId, start, end);
        rows.push({
          id: randomUUID(),
          scope,
          classroomId: room.id,
          teacherId: room.teacherId,
          start,
          end,
          from: report.current.from,
          to: report.current.to,
          report: revision,
          tasks: [],
          history: [{ by, at, text: "Scheduled with " + room.teacherName }],
        });
      } else {
        const m =
          rows.find((r) => r.scope === scope && r.id === input.meeting) ??
          denied();
        if (input.revision !== hash(m)) return stale();
        const teacher = actor.id === room.teacherId;
        if (input.action === "discuss" && (admin || teacher)) {
          if (m.start > at)
            reject("Record outcomes once the meeting has started.");
          m.history.push({
            at,
            by,
            text: "Discussion · " + field(input.note, 3, 500),
          });
        } else if (input.action === "task" && admin) {
          const owner = owners.find((o) => o.id === input.owner) ?? denied(),
            task = field(input.task, 3, 240),
            due = field(input.due);
          if (
            !/^20\d\d-\d\d-\d\d$/.test(due) ||
            !Number.isFinite(Date.parse(due)) ||
            dateOnly(Date.parse(due)) !== due ||
            due < dateOnly(Math.max(m.start, at)) ||
            Date.parse(due) > (owner.expiresAt ?? Infinity)
          )
            reject(
              "Choose a due date within the owner's grant, on or after the meeting.",
            );
          m.tasks.push({ id: randomUUID(), owner, task, due });
          m.history.push({
            at,
            by,
            text: "Assigned to " + owner.name + " · " + task + " · " + due,
          });
        } else {
          const t =
            m.tasks.find((t) => t.id === input.item && !t.result) ?? stale();
          if (input.action === "reassign" && admin) {
            const owner = owners.find((o) => o.id === input.owner) ?? denied();
            if (Date.parse(t.due) > (owner.expiresAt ?? Infinity))
              return denied();
            t.owner = owner;
            m.history.push({
              at,
              by,
              text: "Reassigned to " + owner.name + " · " + t.task,
            });
          } else if (
            input.action === "complete" &&
            (admin ||
              owners.some(
                (o) => o.id === actor.id && o.grant === t.owner.grant,
              ))
          ) {
            t.result = field(input.result, 3, 500);
            m.history.push({
              at,
              by,
              text: "Completed · " + t.task + " · " + t.result,
            });
          } else denied();
        }
      }
      await fresh(actor, input, a);
    });
  if ((input.action === "task" || input.action === "reassign") && admin) {
    const owner =
      (await staff(a)).find((o) => o.id === input.owner) ?? denied();
    await appendIndex(reviewIndex(owner.id), center);
  }
  if (input.action === "schedule" && admin) {
    await appendIndex(reviewIndex(room.teacherId), center);
    await withInstructorCalendar(room.teacherId, save);
  } else await save();
}
async function meetings(actor: Account, a: Access) {
  const owners = await staff(a);
  const unrestricted = a.admin || actor.id === a.room.teacherId;
  const self = owners.find((o) => o.id === actor.id);
  const records = owners.length
    ? await kvGet<ReviewMeeting[]>(reviewKey(a.center))
    : null;
  return {
    classroomId: a.room.id,
    classroom: a.room.name,
    teacher: a.room.teacherName,
    owners: a.admin ? owners.map((o) => ({ id: o.id, name: o.name })) : [],
    meetings: (records ?? [])
      .filter((m) => m.scope === a.scope)
      .flatMap((m) => {
        const tasks = m.tasks
          .filter((t) => unrestricted || t.owner.grant === self?.grant)
          .map((t) => ({
            id: t.id,
            task: t.task,
            due: t.due,
            result: t.result,
            owner: t.owner.name,
            current: owners.some((o) => o.grant === t.owner.grant),
            canFinish: a.admin || self?.grant === t.owner.grant,
          }));
        if (!unrestricted && !tasks.length) return [];
        return [
          {
            id: m.id,
            from: m.from,
            to: m.to,
            start: m.start,
            revision: hash(m),
            tasks,
            history: unrestricted ? m.history : [],
            canDiscuss: unrestricted,
          },
        ];
      })
      .reverse(),
  };
}
export async function centerAcademic(actor: Account, input: Input) {
  const a = await access(actor, input);
  if (actor.role === "student") {
    if (input.action && input.action !== "respond") return denied();
    const forms = await surveys(actor, input, a);
    await fresh(actor, input, a);
    return { forms };
  }
  if (a.admin) {
    await requireFeature(actor, "reports.detailed");
    await requireFeature(actor, "analytics.advanced");
  }
  if (input.action === "export" && a.admin) {
    const before = reportFor(a, input);
    if (
      input.revision !== undefined &&
      input.revision !== hash([a.scope, before])
    )
      return stale();
    await requireFeature(actor, "reports.detailed", true);
    const report = reportFor(await fresh(actor, input, a), input);
    if (hash(before) !== hash(report)) return stale();
    return { csv: academicCsv(report) };
  }
  if (input.action === "survey" || input.action === "close") {
    if (!a.admin) return denied();
    await surveys(actor, input, a);
  } else if (input.action) await editMeeting(actor, input, a);
  const links = await meetings(actor, a);
  const forms = a.admin
    ? await surveys(actor, { ...input, action: undefined }, a)
    : [];
  const checked = await fresh(actor, input, a);
  if (!a.admin) return links;
  const report = reportFor(checked, input);
  return { ...links, forms, report, revision: hash([a.scope, report]) };
}
export async function reviewCalendar(actor: Account) {
  if (actor.role !== "center" && actor.role !== "instructor") return denied();
  if (actor.role === "center") await requireFeature(actor, "reports.detailed");
  const centers =
    actor.role === "center"
      ? [actor.id]
      : ((await kvGet<string[]>(reviewIndex(actor.id))) ?? []);
  const ids = new Set<string>();
  for (const center of centers) {
    for (const m of (await kvGet<ReviewMeeting[]>(reviewKey(center))) ?? [])
      if (
        actor.role === "center" ||
        m.teacherId === actor.id ||
        m.tasks.some((t) => t.owner.id === actor.id)
      )
        ids.add(m.classroomId);
  }
  const groups = await Promise.all(
    [...ids].map(async (classroomId) => {
      try {
        const input = { classroomId },
          a = await access(actor, input);
        const view = await meetings(actor, a);
        await fresh(actor, input, a);
        return view.meetings.length ? view : null;
      } catch (e) {
        if (e instanceof ApplicationError && e.status === 403) return null;
        throw e;
      }
    }),
  );
  return { groups: groups.filter((g) => g !== null) };
}
export type MeetingGroup = Awaited<ReturnType<typeof meetings>>;
