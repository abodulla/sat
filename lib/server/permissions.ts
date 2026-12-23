import {logMark} from "../domain/teaching";
import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { Classroom } from "../academy";
import { editClassroom } from "../classrooms";
import {
  teachingScopes,
  activeAt,
  grantDates,
  windowFor,
  recordChange,
  reconcilePermissions,
  reviewReasons,
  endStaffDuties,
  type TeachingView,
  type ReviewItem,
  type PermissionsView,
  type TeachingGrant,
  type TeachingScope,
} from "../domain/permissions";
import {
  managementScopes,
  canManageCenterClassroom,
  type Duty,
  type CenterScope,
} from "../domain/center-management";
import {
  announcementDraft,
  publishAnnouncement,
} from "../domain/classroom-announcements";
import { validateRubric } from "../domain/teacher-rubric";
import {
  validateAttendanceInput,
  upsertAttendance,
} from "../domain/classroom-attendance";
import { kvGet, rateLimited } from "./storage";
import { loggedInAccount } from "./auth/sessions";
import { hashToken } from "./auth/credentials";
import { resolvedAccountRole, type Account } from "./auth/accounts";
import { hasApprovedCenterConsent } from "./consent-links";
import { appendIndex, checkedDuty } from "./center-management";
import { ApplicationError } from "./errors";
import { requireClassroomOwner } from "./classroom-access";

const teachingIndex = (id: string) => "teaching-duties:v1:" + id;
const denied = () =>
  new ApplicationError(
    "This responsibility is unavailable or has ended. Reload permissions.",
    403,
  );
const conflict = () =>
  new ApplicationError("This record has changed. Reload before saving.", 409);
const revision = (data: unknown) =>
  createHash("sha256").update(JSON.stringify(data)).digest("hex");
const grantRevision = (room: Classroom) => revision(room.teachingGrants ?? []);
const workRevision = (room: Classroom, g: TeachingGrant) =>
  revision([
    g.id,
    room.members,
    room.announcements,
    room.submissions,
    room.attendance,
  ]);
type Input = Record<string, unknown>;
async function verifyActor(actor: Account) {
  const current = await loggedInAccount();
  if (!current || current.id !== actor.id || current.role !== actor.role)
    throw denied();
}
async function instructor(id: string) {
  const account = await kvGet<Account>("user:" + id);
  return account &&
    !account.suspended &&
    !account.deletedAt &&
    !account.emailVerificationRequired &&
    (await resolvedAccountRole(account)) === "instructor"
    ? { ...account, role: "instructor" as const }
    : null;
}
function selectScopes<T extends string>(
  allowed: readonly T[],
  input: unknown,
): T[] {
  if (
    !Array.isArray(input) ||
    !input.length ||
    new Set(input).size !== input.length ||
    input.some((k) => !allowed.includes(k))
  )
    throw new ApplicationError("Select the responsibilities to grant.");
  return input;
}
function teachingView(room: Classroom, g: TeachingGrant): TeachingView {
  const view: TeachingView = {
    ...grantDates(g),
    id: g.id,
    scopes: g.scopes,
    name: room.name,
    instructor: room.teacherName,
    roomId: room.id,
    accepted: g.accepted,
  };
  if (g.accepted && activeAt(g)) {
    const work: NonNullable<TeachingView["work"]> = {
      revision: workRevision(room, g),
    };
    if (g.scopes.includes("co-teacher"))
      work.posts = (room.announcements ?? []).map(({ title, body }) => ({
        title,
        body,
      }));
    if (g.scopes.includes("attendance")) {
      const enrolled = new Set(room.members.map((m) => m.id));
      work.members = room.members.map(({ id, name }) => ({ id, name }));
      work.marks = (room.attendance ?? [])
        .filter((m) => enrolled.has(m.studentId) && (g.expiresAt===undefined||m.date===new Date().toISOString().slice(0,10)))
        .map(({ studentId, date, status }) => ({ studentId, date, status }));
    }
    if (g.scopes.includes("grading"))
      work.submissions = room.submissions.map((s) => ({
        id: s.id,
        studentName: s.studentName,
        title:
          room.assignments.find((a) => a.id === s.assignmentId)?.title ??
          "Submitted assignment",
        correct: s.correct,
        total: s.total,
        teacherRubric: s.teacherRubric,
        answers: s.review.map((r) => ({
          prompt: r.prompt,
          answer: r.numericResponse ?? r.options[r.selected] ?? "Unanswered",
        })),
      }));
    view.work = work;
  }
  return view;
}

async function invite(roomId: string, actor: Account, input: Input) {
  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (!email.includes("@") || email.length > 180)
    throw new ApplicationError("Enter an instructor email.");
  const initial = await kvGet<Classroom>("academy-room:" + roomId);
  if (!initial || initial.teacherId !== actor.id) throw denied();
  if (await rateLimited("teaching-invite:" + actor.id, 40, 86400))
    throw new ApplicationError("Too many invitations. Try later.", 429);
  const recipient = await kvGet<string>("email:" + hashToken(email));
  if (!recipient || recipient === actor.id || !(await instructor(recipient)))
    throw new ApplicationError("Choose another active instructor.");
  const scopes = selectScopes(teachingScopes, input.scopes);
  const dates = windowFor(input);
  await appendIndex(teachingIndex(recipient), roomId);
  const id = randomUUID();
  await editClassroom(
    roomId,
    (room) => {
      requireClassroomOwner(room, actor);
      if (grantRevision(room) !== input.expectedRevision) throw conflict();
      reconcilePermissions(room);
      const prior = room.teachingGrants?.find((g) => g.staffId === recipient);
      if (prior)
        recordChange(
          room,
          actor.id,
          prior.id,
          "Teaching duties",
          "Modified",
          "Replacement requires acceptance",
        );
      const grants = (room.teachingGrants ?? []).filter(
        (g) => g.staffId !== recipient && !g.expiredAt,
      );
      if (grants.length >= 20)
        throw new ApplicationError(
          "This classroom already has 20 instructors.",
        );
      room.teachingGrants = [
        ...grants,
        { id, staffId: recipient, accepted: false, scopes, ...dates },
      ];
      recordChange(
        room,
        actor.id,
        id,
        "Teaching duties",
        "Pending",
        "Invitation for " + scopes.join(", "),
      );
      return { changed: true, result: undefined };
    },
    async () => {
      await verifyActor(actor);
      if (
        !(await instructor(recipient)) ||
        (dates.expiresAt !== undefined && dates.expiresAt <= Date.now())
      )
        throw denied();
    },
  );
}

async function teachingAction(roomId: string, actor: Account, input: Input) {
  const scope: TeachingScope | null =
    input.action === "post"
      ? "co-teacher"
      : input.action === "grade"
        ? "grading"
        : input.action === "mark"
          ? "attendance"
          : null;
  const check = async (room: Classroom) => {
    const grant = room.teachingGrants?.find(
      (g) => g.staffId === actor.id && g.id === input.grantId,
    );
    if (
      !grant ||
      room.teacherId === actor.id ||
      !(await instructor(room.teacherId)) ||
      !(await instructor(actor.id))
    )
      throw denied();
    if (grant.expiresAt !== undefined && grant.expiresAt <= Date.now())
      throw denied();
    if (scope) {
      if(scope==="attendance" && grant.expiresAt!==undefined && input.date!==new Date().toISOString().slice(0,10))throw denied();
      if (!grant.accepted || !activeAt(grant) || !grant.scopes.includes(scope))
        throw denied();
      if (input.expectedRevision !== workRevision(room, grant))
        throw conflict();
    }
    return grant;
  };
  await editClassroom(
    roomId,
    async (room) => {
      const grant = await check(room);
      if (input.action === "accept" && !grant.accepted) {
        grant.accepted = true;
        recordChange(
          room,
          actor.id,
          grant.id,
          "Teaching duties",
          "Approved",
          "Instructor accepted duties",
        );
      } else if (input.action === "decline") {
        room.teachingGrants = room.teachingGrants!.filter(
          (g) => g.id !== grant.id,
        );
        recordChange(
          room,
          actor.id,
          grant.id,
          "Teaching duties",
          grant.accepted ? "Withdrawn" : "Denied",
          "Instructor declined duties",
        );
      } else if (scope) {
        try {
          if (scope === "co-teacher") {
            room.announcements = publishAnnouncement(room.announcements ?? [], {
              ...announcementDraft(input.title, input.body),
              authorName: actor.name.slice(0, 60),
              createdAt: new Date().toISOString(),
              id: randomUUID(),
              pinned: false,
            });
          } else if (scope === "grading") {
            const submission = room.submissions.find(
              (s) => s.id === input.submissionId,
            );
            if (!submission) throw denied();
            if (
              (submission.teacherRubric?.revision ?? null) !==
              input.expectedRubricRevision
            )
              throw conflict();
            submission.teacherRubric = {
              ...validateRubric(input),
              revision: randomUUID(),
            };
          } else {
            const mark = validateAttendanceInput({ ...input, note: "" });
            if (
              !room.members.some((m) => m.id === mark.studentId) ||
              mark.status === "clear"
            )
              throw denied();
            const prior = room.attendance?.find(
              (m) => m.studentId === mark.studentId && m.date === mark.date,
            );
            logMark(room,actor.id,mark.studentId,mark.date,mark.status,input.reason,input.expected);
            room.attendance = upsertAttendance(room.attendance ?? [], {
              ...mark,
              status: mark.status,
              note: prior?.note ?? "",
              updatedAt: new Date().toISOString(),
            });
          }
        } catch (error) {
          if (error instanceof ApplicationError) throw error;
          throw new ApplicationError((error as Error).message);
        }
        recordChange(
          room,
          actor.id,
          grant.id,
          "Delegated classroom action",
          "Modified",
          scope,
        );
      } else throw denied();
      return { changed: true, result: undefined };
    },
    async (previous) => {
      await verifyActor(actor);
      await check(previous);
    },
  );
}

async function review(roomId: string, actor: Account, input: Input) {
  const { decision, reason, grantId } = input;
  if (
    typeof reason !== "string" ||
    !reviewReasons.some((r) => r === reason) ||
    typeof grantId !== "string" ||
    (decision !== "retain" && decision !== "modify" && decision !== "revoke")
  )
    throw new ApplicationError("Choose a decision and reason.");
  const check = async (room: Classroom) => {
    const management = room.centerManagement;
    const staff = room.centerStaff?.find((g) => g.id === grantId);
    const teaching = room.teachingGrants?.find((g) => g.id === grantId);
    if (staff) {
      if (
        !canManageCenterClassroom(room, actor) ||
        !(await hasApprovedCenterConsent(actor.id, room.teacherId))
      )
        throw denied();
      if (decision !== "revoke") {
        const member = await instructor(staff.staffId);
        if (!member) throw denied();
        await checkedDuty(room, member);
      }
    } else {
      requireClassroomOwner(room, actor);
      if (
        !teaching &&
        (!management ||
          management.status !== "active" ||
          management.revision !== grantId)
      )
        throw denied();
      if (
        decision !== "revoke" &&
        !(teaching
          ? await instructor(teaching.staffId)
          : await hasApprovedCenterConsent(management!.centerId, actor.id))
      )
        throw denied();
    }
    const grant = staff ?? teaching ?? management!;
    if (
      (grant.reviewAt ?? null) !== input.expectedReview ||
      grant.reviewVersion !== input.reviewVersion
    )
      throw conflict();
    if (
      decision !== "revoke" &&
      (!activeAt(grant) || ("accepted" in grant && !grant.accepted))
    )
      throw denied();
    return { grant, staff, teaching, management };
  };
  await editClassroom(
    roomId,
    async (room) => {
      reconcilePermissions(room);
      const { grant, staff, teaching, management } = await check(room);
      const kind = staff ? "Staff" : teaching ? "Teaching" : "Management";
      if (decision === "revoke") {
        if (staff)
          room.centerStaff = room.centerStaff!.filter((g) => g.id !== grantId);
        else if (teaching)
          room.teachingGrants = room.teachingGrants!.filter(
            (g) => g.id !== grantId,
          );
      } else {
        const dates = windowFor(
          {
            reviewAt: input.reviewAt,
            expiresAt:
              decision === "modify"
                ? (input.expiresAt ?? grant.expiresAt)
                : grant.expiresAt,
          },
          Date.now(),
          grant.expiresAt,
        );
        if (dates.reviewAt !== undefined && dates.reviewAt === grant.reviewAt)
          throw new ApplicationError("Choose a new review date.");
        grant.reviewAt = dates.reviewAt;
        grant.reviewVersion = randomUUID();
        delete grant.remindedAt;
        if (decision === "modify") {
          const existing = grant.scopes ?? managementScopes(room);
          const scopes = selectScopes<string>(existing, input.scopes);
          if (
            scopes.length >= existing.length &&
            dates.expiresAt === grant.expiresAt
          )
            throw new ApplicationError(
              "Shorten the deadline or remove a duty. New duties require a new invitation.",
            );
          grant.expiresAt = dates.expiresAt;
          if (staff) staff.scopes = scopes as Duty[];
          else if (teaching) teaching.scopes = scopes as TeachingScope[];
          else management!.scopes = scopes as CenterScope[];
        }
      }
      if (!teaching && !staff && decision !== "retain") {
        endStaffDuties(
          room,
          actor.id,
          "Management review changed classroom authority",
        );
        if (decision === "revoke") management!.status = "revoked";
        management!.revision = randomUUID();
        if (!managementScopes(room).includes("schedule"))
          for (const event of room.events ?? [])
            if (Date.parse(event.endsAt ?? event.startsAt) > Date.now())
              delete event.venue;
      }
      recordChange(
        room,
        actor.id,
        grantId,
        kind + " review",
        decision === "retain"
          ? "Retained"
          : decision === "modify"
            ? "Modified"
            : "Revoked",
        reason,
      );
      return { changed: true, result: undefined };
    },
    async (previous) => {
      await verifyActor(actor);
      await check(previous);
    },
  );
}

export async function permissions(
  actor: Account,
  input?: Input,
): Promise<PermissionsView> {
  const center = actor.role === "center";
  if (!center && actor.role !== "instructor") throw denied();
  const owned =
    (await kvGet<string[]>(
      (center ? "center-class-proposals:v1:" : "academy-index:") + actor.id,
    )) ?? [];
  const assigned = center
    ? []
    : ((await kvGet<string[]>(teachingIndex(actor.id))) ?? []);
  if (input) {
    const id = input.roomId;
    if (
      typeof id !== "string" ||
      !(owned.includes(id) || assigned.includes(id))
    )
      throw denied();
    if (input.action === "review") await review(id, actor, input);
    else if (center) throw denied();
    else if (input.action === "invite") await invite(id, actor, input);
    else await teachingAction(id, actor, input);
  }
  const issued: ReviewItem[] = [],
    incoming: TeachingView[] = [],
    rooms: PermissionsView["rooms"] = [];
  await Promise.all(
    [...new Set([...owned, ...assigned])].map(async (id) => {
      let room = await kvGet<Classroom>("academy-room:" + id);
      if (!room) return;
      const owner = !center && room.teacherId === actor.id;
      if (
        center &&
        (!canManageCenterClassroom(room, actor) ||
          !(await hasApprovedCenterConsent(actor.id, room.teacherId)))
      )
        return;
      if ((center || owner) && reconcilePermissions(room)) {
        room = await editClassroom(id, (current) => ({
          changed: reconcilePermissions(current),
          result: current,
        }));
      }
      const base = { roomId: id, roomName: room.name };
      if (owner) {
        rooms.push({ id, name: room.name, revision: grantRevision(room) });
        const mgmt = room.centerManagement;
        if (mgmt?.status === "active" && activeAt(mgmt))
          issued.push({
            ...base,
            ...grantDates(mgmt),
            id: mgmt.revision,
            kind: "Management",
            scopes: managementScopes(room),
            recipient: mgmt.centerName,
            accepted: true,
          });
      }
      if (owner || center) {
        const grants = center ? room.centerStaff : room.teachingGrants;
        for (const grant of grants ?? []) {
          if (grant.expiredAt) continue;
          const member = await instructor(grant.staffId);
          if (center) {
            if (!member) continue;
            try {
              await checkedDuty(room, member);
            } catch (error) {
              if (error instanceof ApplicationError && error.status === 403)
                continue;
              throw error;
            }
          }
          issued.push({
            ...base,
            ...grantDates(grant),
            id: grant.id,
            scopes: grant.scopes,
            kind: center ? "Staff" : "Teaching",
            accepted: grant.accepted,
            recipient: member?.name ?? "Inactive instructor",
          });
        }
      } else {
        if (!(await instructor(room.teacherId))) return;
        const fresh = await kvGet<Classroom>("academy-room:" + id);
        const grant = fresh?.teachingGrants?.find(
          (g) => g.staffId === actor.id,
        );
        if (fresh && grant) incoming.push(teachingView(fresh, grant));
      }
    }),
  );
  await verifyActor(actor);
  const serverTime = Date.now();
  if (actor.staffExpiresAt !== undefined && actor.staffExpiresAt <= serverTime)
    throw denied();
  return {
    serverTime,
    rooms: rooms.sort((a, b) => a.id.localeCompare(b.id)),
    issued: issued.sort(
      (a, b) =>
        (a.reviewAt ?? Infinity) - (b.reviewAt ?? Infinity) ||
        a.id.localeCompare(b.id),
    ),
    incoming: incoming
      .filter((g) => !g.expiresAt || g.expiresAt > serverTime)
      .sort((a, b) => a.id.localeCompare(b.id)),
  };
}
