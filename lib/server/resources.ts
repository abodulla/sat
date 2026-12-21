import "server-only";
import { assertQuestionSafety } from "./catalog-review";
import { randomUUID } from "node:crypto";
import type { Classroom } from "../academy";
import { userClassrooms } from "../classrooms";
import { retryAtomicUpdate } from "../domain/atomic-update";
import {
  canManageCenterClassroom,
  hasCenterEnrollmentConsent,
} from "../domain/center-management";
import { centerRestricted } from "../domain/center-review";
import type { LibrarySnapshot } from "../domain/personal-library";
import {
  changePublication,
  distributable,
  field,
  licenseFrom,
  manager,
  record,
  releaseDue,
  reviewer,
  type Resource,
  type Input,
  type Material,
  type ResourceView,
  type Publication,
} from "../domain/resources";
import { validateTeacherQuestion } from "../domain/teacher-bank";
import { resolvedAccountRole, type Account } from "./auth/accounts";
import { loggedInAccount } from "./auth/sessions";
import {
  authorizedManagedRoom,
  listCenterProposals,
} from "./center-management";
import { classroomRole } from "./classroom-access";
import { hasApprovedCenterConsent, listConsent } from "./consent-links";
import { reject } from "./errors";
import { librarySnapshot, shareableLibrary } from "./personal-library";
import { kvCompareAndSet, kvGet, kvSetNX } from "./storage";
import { getTeacherBank } from "./teacher-bank";

const catalog = "resource-catalog:v1";
const denied = (): never =>
  reject("This resource is unavailable to this account.", 403);
const stale = (): never =>
  reject("This version changed. Refresh the library.", 409);
const roomKey = (id: string) => "resource-shares:v1:" + id;
const idOf = (value: unknown) =>
  typeof value === "string" && /^[a-f0-9-]{36}$/i.test(value)
    ? value
    : denied();
async function current(actor: Account) {
  const active = await loggedInAccount();
  if (active?.id !== actor.id || active.role !== actor.role) denied();
}
async function activeRole(id: string, role: string) {
  const user = await kvGet<Account>("user:" + id);
  return (
    !!user &&
    !user.deletedAt &&
    !user.suspended &&
    !user.emailVerificationRequired &&
    (role !== "center" || !centerRestricted(user)) &&
    (await resolvedAccountRole(user)) === role
  );
}
async function update<T>(key: string, change: (rows: T[]) => Promise<boolean>) {
  return retryAtomicUpdate<T[], T[]>(
    () => kvGet<T[]>(key),
    async (snapshot) => {
      const rows = snapshot ?? [];
      if (!(await change(rows))) return { result: rows };
      return { next: rows, result: rows };
    },
    (old, next) => (old ? kvCompareAndSet(key, old, next) : kvSetNX(key, next)),
  );
}

// A durable, clock-driven queue. Every reader reconciles overdue releases,
// including after restarts. Multiple workers contend on the same CAS.
async function reconcile(rows: Resource[]) {
  const now = Date.now();
  const actors = new Set<string>();
  for (const r of rows)
    if (r.status === "scheduled" && r.schedule && r.schedule.release <= now) {
      actors.add(r.schedule.by);
      if (r.reviewer) actors.add(r.reviewer);
    }
  if (!actors.size) return false;
  const authorized = new Set<string>();
  await Promise.all(
    [...actors].map(async (id) => {
      if (await activeRole(id, "admin")) authorized.add(id);
    }),
  );
  return releaseDue(rows, now, authorized) > 0;
}
async function liveRoom(id: string, actor: Account) {
  const room = await kvGet<Classroom>("academy-room:" + idOf(id));
  if (!room || !classroomRole(room, actor)) return denied();
  return room;
}
async function institutionFor(room: Classroom, actor: Account) {
  const grant = room.centerManagement;
  if (
    !grant ||
    !canManageCenterClassroom(room, { id: grant.centerId, role: "center" })
  )
    return;
  if (
    actor.role === "student" &&
    !room.members.some(
      (m) => m.id === actor.id && hasCenterEnrollmentConsent(room, m),
    )
  )
    return;
  if (await hasApprovedCenterConsent(grant.centerId, room.teacherId))
    return grant;
}
function hasGrant(row: Resource, room: Classroom) {
  return (
    row.institution === room.centerManagement?.centerId &&
    row.grants.some(
      (g) =>
        !g.ended &&
        g.roomId === room.id &&
        g.revision === room.centerManagement?.revision,
    )
  );
}
async function classroomTemplates(actor: Account, roomId: string) {
  if (actor.role !== "instructor") return denied();
  const room = await liveRoom(roomId, actor);
  if (!(await institutionFor(room, actor))) return [];
  return ((await kvGet<Resource[]>(catalog)) ?? []).filter(
    (r) =>
      r.material.kind === "course" &&
      distributable(r, Date.now()) &&
      hasGrant(r, room),
  );
}
export async function approvedCourses(actor: Account, roomId: string) {
  return (await classroomTemplates(actor, roomId)).map(({ id, title }) => ({
    id,
    title,
  }));
}
export async function approvedCourse(
  actor: Account,
  roomId: string,
  id: string,
) {
  const found = (await classroomTemplates(actor, roomId)).find(
    (r) => r.id === id,
  );
  return found?.material.kind === "course" ? found.material.template : denied();
}

async function materialFor(actor: Account, input: Input): Promise<Material> {
  const kind = input.kind;
  if (kind === "course" || kind === "question") {
    if (actor.role !== "instructor") return denied();
    const id = field(input.sourceId, "Source ID"),
      version = Number(input.sourceVersion);
    if (kind === "course")
      return {
        kind,
        template: await (
          await import("./courses")
        ).courseTemplate(actor.id, id, version),
      };
    const question = (await getTeacherBank(actor)).find(
      (q) => q.id === id && q.version === version && q.status !== "archived",
    );
    if (!question) return stale();
    if (!question.skill || !question.source)
      reject(
        "Complete the source and skill in your private question bank first.",
      );
    try {
      validateTeacherQuestion(question);
    } catch {
      reject("Update the invalid question in your private bank.");
    }
    // Only the selected worked example crosses the private bank boundary.
    const {
      prompt,
      passage,
      section,
      skill,
      difficulty,
      diagram,
      options,
      numericAnswer,
      correct,
      explanation,
      source,
      rights,
      answerType,
      category,
    } = question;
    return {
      kind,
      question: {
        prompt,
        passage,
        section,
        skill,
        difficulty,
        diagram,
        options,
        numericAnswer,
        correct,
        explanation,
        source,
        rights,
        answerType,
        category,
        version,
      },
    };
  }
  if (kind !== "lesson" && kind !== "worksheet" && kind !== "vocabulary")
    return reject("Choose a material type.");
  return {
    kind,
    text: field(input.text, "Material", 12000, 12),
    alternative: field(input.alternative, "Accessible explanation", 4000, 8),
  };
}
async function submit(
  rows: Resource[],
  actor: Account,
  input: Input,
  now: number,
) {
  if (!["instructor", "center", "admin"].includes(actor.role ?? ""))
    return denied();
  const id = idOf(input.id);
  if (rows.some((r) => r.id === id)) return stale();
  const prior = input.previous
    ? rows.find((r) => r.id === input.previous)
    : undefined;
  if (
    input.previous &&
    (!prior || (prior.author !== actor.id && !manager(actor, prior)))
  )
    return denied();
  if (
    prior &&
    (prior.revision !== input.revision ||
      prior.status === "retired" ||
      rows.some((r) => r.series === prior.series && r.version > prior.version))
  )
    return stale();
  const institution = prior
    ? prior.institution
    : actor.role === "center"
      ? actor.id
      : input.institution
        ? idOf(input.institution)
        : undefined;
  if (
    institution &&
    actor.id !== institution &&
    (actor.role !== "instructor" ||
      !(await hasApprovedCenterConsent(institution, actor.id)))
  )
    return denied();
  const license = licenseFrom(input, now);
  const renew = input.action === "renew";
  if (
    renew &&
    (!prior || (!manager(actor, prior) && prior.author !== actor.id))
  )
    return denied();
  const material =
    renew && prior ? prior.material : await materialFor(actor, input);
  if (material.kind === "question") assertQuestionSafety(material.question);
  if (material.kind === "course" && !institution)
    reject("Choose an approved center for an institutional course.");
  const row: Resource = {
    id,
    series: prior?.series ?? id,
    version: (prior?.version ?? 0) + 1,
    revision: 0,
    title: renew && prior ? prior.title : field(input.title, "Title"),
    collection:
      renew && prior
        ? prior.collection
        : field(input.collection, "Collection", 80),
    by: renew && prior ? prior.by : actor.name,
    author: actor.id,
    institution,
    license,
    material,
    source: renew && prior ? prior.source : field(input.source, "Source", 400),
    status: "submitted",
    grants: [],
    history: [],
  };
  record(
    row,
    actor.id,
    renew ? "renewal submitted" : "submitted",
    license.owner + " · " + license.terms + " · " + license.expires,
    now,
  );
  rows.push(row);
}
async function changeCatalog(rows: Resource[], actor: Account, input: Input) {
  const now = Date.now();
  if (input.action === "submit" || input.action === "renew")
    return submit(rows, actor, input, now);
  const selection = Array.isArray(input.selection) ? input.selection : [input];
  if (
    !selection.length ||
    selection.length > 50 ||
    selection.some((s) => !s || typeof s !== "object")
  )
    reject("Select up to 50 versions.");
  const batch = randomUUID();
  for (const { id, revision } of selection) {
    const row = rows.find((r) => r.id === id);
    if (
      !row ||
      (!reviewer(actor, row) && !manager(actor, row) && actor.id !== row.author)
    )
      return denied();
    if (revision !== row.revision) return stale();
    if (input.action === "grant" || input.action === "revoke") {
      if (!row.institution || !manager(actor, row)) return denied();
      const roomId = idOf(input.roomId);
      const existing = row.grants.find((g) => g.roomId === roomId && !g.ended);
      if (input.action === "grant") {
        if (!distributable(row, now)) return stale();
        const room = await authorizedManagedRoom(actor, roomId);
        const revision = room.centerManagement!.revision;
        if (existing?.revision === revision) return stale();
        if (existing) existing.ended = now;
        row.grants.push({ roomId, name: room.name, revision, at: now });
        record(row, actor.id, "granted", room.name, now);
      } else {
        if (!existing) return stale();
        existing.ended = now;
        record(row, actor.id, "revoked", existing.name, now);
      }
    } else {
      if (
        (input.action === "publish" || input.action === "schedule") &&
        row.reviewer &&
        !(await activeRole(
          row.reviewer,
          row.institution && row.author !== row.institution
            ? "center"
            : "admin",
        ))
      )
        return denied();
      changePublication(row, actor, { ...input, batch, revision }, now, rows);
    }
  }
}

type Share = {
  id: string;
  owner: string;
  role: string;
  at: number;
  by: string;
  ended?: number;
  snapshot: LibrarySnapshot;
  joined?: string;
};
async function share(actor: Account, input: Input) {
  if (actor.role !== "student" && actor.role !== "instructor") return denied();
  const roomId = idOf(input.roomId),
    id = idOf(input.id);
  await update<Share>(roomKey(roomId), async (rows) => {
    const room = await liveRoom(roomId, actor);
    const found = rows.find((s) => s.id === id);
    if (input.action === "unshare") {
      if (
        !found ||
        found.owner !== actor.id ||
        found.role !== actor.role ||
        found.ended
      )
        return denied();
      found.ended = Date.now();
    } else {
      if (found) return stale();
      const snapshot = await librarySnapshot(
        actor.id,
        field(input.sourceId, "Entry ID"),
        Number(input.sourceVersion),
      );
      if (
        actor.role === "student" &&
        snapshot.kind !== "formula" &&
        snapshot.kind !== "grammar"
      )
        return denied();
      if (
        rows.some(
          (s) =>
            !s.ended &&
            s.owner === actor.id &&
            s.snapshot.id === snapshot.id &&
            s.snapshot.version === snapshot.version,
        )
      )
        return stale();
      rows.push({
        id,
        owner: actor.id,
        role: actor.role!,
        by: actor.name,
        at: Date.now(),
        snapshot,
        joined: room.members.find((m) => m.id === actor.id)?.joinedAt,
      });
    }
    await current(actor);
    return true;
  });
}

function publication(row: Resource, location: string): Publication {
  const { id, title, collection, by, version, material, source } = row;
  return { id, title, collection, by, version, material, source, location };
}
async function classroomView(
  view: ResourceView,
  actor: Account,
  rows: Resource[],
  room: Classroom,
) {
  const { id: roomId, name } = room;
  const shared = (await kvGet<Share[]>(roomKey(roomId))) ?? [];
  for (const s of shared) {
    const { id, owner, ended, snapshot, by } = s;
    if (owner === actor.id && s.role === actor.role)
      view.shares.push({
        id,
        roomId,
        name,
        title: snapshot.title,
        version: snapshot.version,
        ended,
      });
    const toLearners =
      actor.role === "student" &&
      s.role === "instructor" &&
      owner === room.teacherId;
    const toTeacher =
      actor.role === "instructor" &&
      s.role === "student" &&
      room.members.some((m) => m.id === owner && m.joinedAt === s.joined);
    if (!ended && (toLearners || toTeacher))
      view.reading.push({
        id,
        title: snapshot.title,
        version: snapshot.version,
        collection: snapshot.kind,
        by,
        location: name,
        source: snapshot.source,
        material: { kind: "library", snapshot },
      });
  }
  if (await institutionFor(room, actor)) {
    for (const row of rows)
      if (
        hasGrant(row, room) &&
        distributable(row, Date.now()) &&
        row.material.kind !== "course"
      )
        view.reading.push(publication(row, name));
  }
}
export async function resourceDesk(actor: Account, input?: Input) {
  if (!["instructor", "student", "center", "admin"].includes(actor.role ?? ""))
    return denied();
  const sharing = input?.action === "share" || input?.action === "unshare";
  if (sharing) await share(actor, input!);
  const rows = await update<Resource>(catalog, async (list) => {
    const released = await reconcile(list);
    if (input && !sharing) {
      await changeCatalog(list, actor, input);
      await current(actor);
      return true;
    }
    return released;
  });
  const view: ResourceView = {
    records: [],
    reading: [],
    rooms: [],
    centers: [],
    library: [],
    sources: [],
    shares: [],
  };
  if (actor.role === "instructor" || actor.role === "student") {
    view.library = (await shareableLibrary(actor.id)).filter(
      (s) => actor.role === "instructor" || s.kind !== "board",
    );
    view.rooms = (await userClassrooms(actor))
      .filter((r) => r.status === "approved")
      .map(({ id, name }) => ({ id, name }));
    await Promise.all(
      view.rooms.map(async (room) =>
        classroomView(view, actor, rows, await liveRoom(room.id, actor)),
      ),
    );
    if (actor.role === "instructor") {
      view.centers = (await listConsent("center", actor)).links
        .filter((l) => l.status === "approved")
        .map(({ id, name }) => ({ id, name: name ?? "Connected center" }));
      const templates = await (
        await import("./courses")
      ).shareableCourses(actor.id);
      view.sources = [
        ...templates.map((t) => ({ ...t, kind: "course" })),
        ...(await getTeacherBank(actor))
          .filter((q) => q.status !== "archived")
          .map((q) => ({
            id: q.id,
            title: q.prompt.slice(0, 90),
            version: q.version,
            kind: "question",
          })),
      ];
    }
  }
  if (actor.role === "center")
    view.rooms = (await listCenterProposals(actor)).proposals
      .filter((p) => p.connectionApproved && p.management?.status === "active")
      .map(({ id, name }) => ({ id, name }));
  for (const row of rows) {
    const { author, reviewer: reviewedBy, history, schedule, ...detail } = row;
    const mine = actor.id === author,
      canReview = reviewer(actor, row) && !mine,
      canManage = manager(actor, row);
    if (actor.role !== "student" && (canManage || canReview || mine)) {
      view.records.push({
        ...detail,
        mine,
        canReview,
        canManage,
        ...(!canManage ? { grants: [] } : {}),
        schedule: schedule && {
          release: schedule.release,
          exam: schedule.exam,
        },
        history: history
          .filter(
            (e) => canManage || !["granted", "revoked"].includes(e.action),
          )
          .map(({ actor: _, compared, ...e }) =>
            compared && (canReview || canManage) ? { ...e, compared } : e,
          ),
      });
    }
    if (
      !row.institution &&
      distributable(row, Date.now()) &&
      (actor.role === "student" || actor.role === "instructor")
    )
      view.reading.push(publication(row, "SAT Studio"));
  }
  await current(actor);
  return view;
}
