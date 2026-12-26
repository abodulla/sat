import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { guardianPermissions } from "../domain/consent-links";
import {
  hasCenterEnrollmentConsent,
  managementScopes,
} from "../domain/center-management";
import { activeAt } from "../domain/permissions";
import type { SiteCalendar } from "../domain/room-reservations";
import type { Classroom } from "../academy";
import type { Account } from "./auth/accounts";
import { loggedInAccount } from "./auth/sessions";
import {
  approvedRecord,
  delegationConsent,
  visibleParentRooms,
} from "./consent-links";
import { checkedDuty, placementFor } from "./center-management";
import { ApplicationError, reject } from "./errors";
import { kvGet, kvSetNX, kvCompareAndSet } from "./storage";

const fingerprint = (data: unknown) =>
  createHash("sha256").update(JSON.stringify(data)).digest("hex");
const denied = () => reject("Access changed. Reopen your workspace.", 403);
async function current(actor: Account) {
  const account = await loggedInAccount();
  if (account?.id !== actor.id || account.role !== actor.role) denied();
}

// Branch-wide settings are never inherited from individual classroom duties.
export async function preferences(
  actor: Account,
  input?: Record<string, unknown>,
) {
  if (actor.role !== "center") denied();
  const key = "center-rooms:v1:" + actor.id;
  const saved = await kvGet<SiteCalendar>(key);
  let state = saved;
  if (input) {
    const { branchId, revision, horizon } = input;
    if (horizon !== 7 && horizon !== 14 && horizon !== 30)
      reject("Choose a valid planning period.");
    const next = structuredClone(saved);
    const branch = next?.branches?.find((b) => b.id === branchId);
    if (!branch || !saved || !next) reject("Select a current branch.", 403);
    if (revision !== (branch.preferencesRevision ?? "initial"))
      reject("Refresh this branch before saving.", 409);
    branch.horizon = horizon;
    branch.preferencesRevision = randomUUID();
    await current(actor);
    if (!(await kvCompareAndSet(key, saved, next)))
      reject("The branch changed. Refresh and try again.", 409);
    state = next;
  }
  return {
    branches: (state?.branches ?? []).map((b) => ({
      id: b.id,
      name: b.name,
      horizon: b.horizon ?? 7,
      revision: b.preferencesRevision ?? "initial",
    })),
  };
}

async function enrollment(room: Classroom, student: string) {
  const management = room.centerManagement;
  const member = room.members.find(
    (m) => m.id === student && hasCenterEnrollmentConsent(room, m),
  );
  if (!member || !management || !managementScopes(room).includes("enrollment"))
    return null;
  const site = await placementFor(management.centerId, room.id);
  if (
    !site.branch ||
    !(await delegationConsent(management.centerId, room.teacherId))
  )
    return null;
  return {
    name: room.name,
    branch: site.branch.name,
    center: management.centerName,
    key: fingerprint([
      room.id,
      management.revision,
      member.centerConsent,
      site.placement,
      student,
    ]),
  };
}

export async function orientation(
  actor: Account,
  student: string,
  input?: Record<string, unknown>,
) {
  if (actor.role !== "parent" || !/^[0-9a-f-]{36}$/i.test(student)) denied();
  async function authorize() {
    const grant = await approvedRecord("parent", student, actor.id);
    if (!grant || !guardianPermissions(grant).calendar)
      reject("Calendar sharing is required.", 403);
    return grant;
  }
  const initial = await authorize();
  const learner = await kvGet<Account>("user:" + student);
  if (!learner) reject("Enrollment changed.", 403);
  const rooms = await visibleParentRooms({ ...learner, role: "student" });
  const entries = await Promise.all(
    rooms.map(async (room) => {
      const first = await enrollment(room, student);
      if (!first) return null;
      const actual = await kvGet<Classroom>("academy-room:" + room.id);
      const last = actual && (await enrollment(actual, student));
      if (last?.key !== first.key) return null;
      const key =
        "center-orientation:v1:" +
        fingerprint([actor.id, initial.requestedAt, last.key]);
      const saved = await kvGet<{ revision: string; tasks: boolean[] }>(key);
      const state = saved ?? { revision: "new", tasks: [false, false, false] };
      if (input && input.key === last.key) {
        if (input.revision !== state.revision)
          reject("Checklist changed. Reload and try again.", 409);
        const { index, done } = input;
        if (
          typeof index !== "number" ||
          !Number.isInteger(index) ||
          index < 0 ||
          index >= 3 ||
          typeof done !== "boolean"
        )
          reject("Choose a checklist item.");
        const next = {
          revision: randomUUID(),
          tasks: state.tasks.map((old, i) => (i === index ? done : old)),
        };
        await current(actor);
        if ((await authorize()).updatedAt !== initial.updatedAt) denied();
        const ok = saved
          ? await kvCompareAndSet(key, saved, next)
          : await kvSetNX(key, next);
        if (!ok) reject("Checklist changed. Reload and try again.", 409);
        Object.assign(state, next);
      }
      const fresh = await kvGet<Classroom>("academy-room:" + room.id);
      if (!fresh || (await enrollment(fresh, student))?.key !== last.key)
        return null;
      return { ...last, ...state };
    }),
  );
  await current(actor);
  if (
    initial.updatedAt !== (await authorize()).updatedAt ||
    (input && !entries.some((e) => e && e.key === input.key))
  )
    denied();
  return { entries: entries.filter(Boolean) };
}

type Notice = {
  id: string;
  audience: "class" | "staff";
  kind: "notice" | "bulletin" | "cancellation";
  body: string;
  recipients: string[];
  at: number;
};

// Snapshot only consenting enrollment generations and individual scheduling
// grants. A rejoin or a new grant never inherits an earlier delivery.
async function audienceFor(actor: Account, roomId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(roomId)) reject("Choose a classroom.");
  const room = await kvGet<Classroom>("academy-room:" + roomId);
  const mgmt = room?.centerManagement;
  if (
    !room ||
    !mgmt ||
    !managementScopes(room).includes("enrollment") ||
    !managementScopes(room).includes("schedule")
  )
    return null;
  const center = actor.role === "center" && mgmt.centerId === actor.id;
  const owner = actor.role === "instructor" && actor.id === room.teacherId;
  const learner =
    actor.role === "student" && room.members.some((m) => m.id === actor.id);
  const delegate =
    actor.role === "instructor" &&
    room.centerStaff?.some((g) => g.staffId === actor.id);
  if (!center && !owner && !learner && !delegate) return null;
  const [site, consent] = await Promise.all([
    placementFor(mgmt.centerId, room.id),
    delegationConsent(mgmt.centerId, room.teacherId),
  ]);
  if (!consent) return null;
  const key =
    "center-notices:v1:" +
    fingerprint([
      room.id,
      mgmt.centerId,
      mgmt.revision,
      site.placement,
      consent,
    ]);
  const audience = {
    staff: [fingerprint([room.teacherId, key])],
    class: [] as string[],
  };
  let recipient = owner ? audience.staff[0] : "";
  for (const member of room.members) {
    if (!hasCenterEnrollmentConsent(room, member)) continue;
    const tag = fingerprint([
      member.id,
      key,
      member.joinedAt,
      member.centerConsent,
    ]);
    audience.class.push(tag);
    if (learner && member.id === actor.id) recipient = tag;
  }
  for (const grant of room.centerStaff ?? []) {
    if (
      !grant.accepted ||
      !activeAt(grant) ||
      !grant.scopes.includes("schedule")
    )
      continue;
    const staff = await kvGet<Account>("user:" + grant.staffId);
    if (!staff) continue;
    try {
      await checkedDuty(room, staff);
    } catch (error) {
      if (error instanceof ApplicationError && error.status === 403) continue;
      throw error;
    }
    const tag = fingerprint([grant.staffId, key, grant.id]);
    audience.staff.push(tag);
    if (delegate && grant.staffId === actor.id) recipient = tag;
  }
  if (!center && !recipient) return null;
  return { key, center, audience, recipient, branch: site.branch?.name };
}

export async function notices(
  actor: Account,
  room: string,
  input?: Record<string, unknown>,
) {
  const initial = await audienceFor(actor, room);
  if (!initial) {
    if (input) denied();
    return { notices: [] };
  }
  const { key, center, audience, recipient, branch } = initial;
  const saved = await kvGet<Notice[]>(key);
  const list = saved ?? [];
  const revision = fingerprint([key, audience]);
  const recheck = async () => {
    await current(actor);
    const latest = await audienceFor(actor, room);
    if (
      !latest ||
      latest.recipient !== recipient ||
      fingerprint([latest.key, latest.audience]) !== revision
    )
      reject("Recipients changed. Check the audience again.", 409);
  };
  const now = Date.now();
  let result = list;
  if (input) {
    if (!center) denied();
    if (input.approved !== true || input.revision !== revision)
      reject("Review the current audience before publishing.", 409);
    const { audience: target, kind, body } = input;
    if (target !== "class" && target !== "staff")
      reject("Choose one audience.");
    if (!audience[target].length) reject("No recipients currently qualify.");
    if (kind !== "notice" && kind !== "bulletin" && kind !== "cancellation")
      reject("Choose a notice type.");
    if (typeof body !== "string" || body.trim().length < 5 || body.length > 600)
      reject("Use 5–600 characters.");
    const week = Math.floor((now + 3 * 86400000) / (7 * 86400000));
    const id = fingerprint([
      key,
      target,
      kind,
      kind === "bulletin" ? week : body.trim(),
    ]);
    const prior = list.find((n) => n.id === id);
    if (prior && prior.body !== body.trim())
      reject(
        "A bulletin has already been sent to this audience this week.",
        409,
      );
    if (!prior) {
      const notice: Notice = {
        id,
        audience: target,
        kind,
        body: body.trim(),
        at: now,
        recipients: audience[target],
      };
      result = [notice, ...list.filter((n) => now - n.at < 30 * 86400000)];
      if (result.length > 100)
        reject("The monthly notice limit has been reached.", 409);
      await recheck();
      if (
        !(saved
          ? await kvCompareAndSet(key, saved, result)
          : await kvSetNX(key, result))
      )
        reject("Notices changed. Refresh before publishing.", 409);
    }
  }
  await recheck();
  return {
    notices: result
      .filter(
        (n) =>
          now - n.at < 30 * 86400000 &&
          (center || n.recipients.includes(recipient)),
      )
      .map(({ id, kind, audience, body, at }) => ({
        id,
        kind,
        audience,
        body,
        at,
      })),
    ...(center
      ? {
          revision,
          branch,
          counts: {
            class: audience.class.length,
            staff: audience.staff.length,
          },
        }
      : {}),
  };
}
