import "server-only";
import {recordDeskRevision} from "./desk-revision";
import { createHash } from "node:crypto";
import { kvGet, loggedInAccount, type Account } from "../cloud";
import type { Classroom } from "../academy";
import { editClassroom, userClassrooms } from "../classrooms";
import {
  authorizedManagedRoom,
  listCenterProposals,
  placementFor,
} from "./center-management";
import {
  eligible,
  book,
  held,
  workState,
  offerCount,
} from "../domain/teaching";
import { teachingOverview } from "../domain/gradebook";
import type { SiteCalendar } from "../domain/room-reservations";
import {
  amend,
  validateLearnerSlot,
  validateMakeupSchedule,
  type Input,
} from "../domain/lesson-actions";
import {
  hasCenterEnrollmentConsent,
  managementScopes,
} from "../domain/center-management";
import { classroomRole } from "./classroom-access";
import { reject } from "./errors";
import {
  guardianPermissions,
  type ConsentRecord,
} from "../domain/consent-links";
import { learnerDeadline } from "../domain/classroom-attempt-timing";

const digest = (r: Classroom) =>
  createHash("sha256").update(JSON.stringify(r)).digest("hex");
const read = (id: string) => kvGet<Classroom>("academy-room:" + id);
const fail = () => reject("Classroom access changed. Reopen this page.", 403);
async function current(actor: Account) {
  const live = await loggedInAccount();
  if (live?.id !== actor.id || live.role !== actor.role) fail();
}
async function contexts(actor: Account) {
  if (actor.role === "center") {
    const all = (await listCenterProposals(actor)).proposals;
    const pending = all.filter(p => p.connectionApproved && p.status==="pending");
    const calendar = await kvGet<SiteCalendar>("center-rooms:v1:" + actor.id);
    const branches = (calendar?.branches ?? []).map(({id,name})=>({
      id,name,pending:pending.filter(p=>p.proposedBranch?.id===id).map(p=>p.name),
    }));
    return {
      ids: all
        .filter(
          (p) => p.connectionApproved && p.management?.status === "active",
        )
        .map((p) => p.id),
      branches, pending: pending.map((p) => p.name),
    };
  }
  if (actor.role !== "student" && actor.role !== "instructor") fail();
  return {
    ids: (await userClassrooms(actor)).map((r) => r.id),
    branches: [], pending: [] as string[],
  };
}
async function roomFor(actor: Account, id: string) {
  if (actor.role === "center") return authorizedManagedRoom(actor, id);
  const r = await read(id);
  if (!r) return fail();
  if (
    !classroomRole(r, actor) &&
    !(
      actor.role === "student" &&
      r.pendingMembers?.some((m) => m.id === actor.id) &&
      offerCount(r) &&
      r.book?.offers.some(
        (m) => m.student === actor.id && m.expires > Date.now(),
      )
    )
  )
    return fail();
  return r;
}
async function entry(actor: Account, id: string) {
  const room = await roomFor(actor, id),
    revision = digest(room),
    b = book(room);
  const role =
    actor.role === "center"
      ? "center"
      : (classroomRole(room, actor) ?? "applicant");
  const center = role === "center",
    teacher = role === "teacher",
    student = role === "student",
    enrolled = student || teacher;
  const scopes = center
    ? [...managementScopes(room)]
    : teacher
      ? ["enrollment", "schedule", "attendance"]
      : ([] as string[]);
  const enroll = scopes.includes("enrollment"),
    schedule = scopes.includes("schedule"),
    attendance = scopes.includes("attendance");
  const canView = (m: Classroom["members"][number]) =>
    !center || hasCenterEnrollmentConsent(room, m);
  const people = (ms: Classroom["members"]) =>
    ms.filter(canView).map(({ id, name }) => ({ id, name }));
  const members = enroll || attendance ? people(room.members) : [];
  const visible = new Set(members.map((m) => m.id));
  const branch = center ? (await placementFor(actor.id, id)).branch : null;
  const groups = b.groups
    .filter(() => enroll || student)
    .map((g) => ({
      ...g,
      size: g.members.length,
      members: g.members.filter((m) =>
        student ? m === actor.id : visible.has(m),
      ),
    }));
  const files = enrolled
    ? (room.files ?? [])
        .filter((f) => !f.private)
        .map(({ name, id, revision }) => ({ name, id, revision }))
    : [];
  const events = (schedule || student ? (room.events ?? []) : []).map((e) => {
    const s = b.sessions.find((x) => x.id === e.id);
    return {
      id: e.id,
      title: e.title,
      kind: e.kind,
      start: e.startsAt,
      end: e.endsAt,
      ...(teacher && e.venue ? { venue: { name: e.venue.name } } : {}),
      managed: !!s,
      link: s?.link ?? "",
      office: s?.office,
      file: files.find((f) => f.id === s?.file),
      poll: enrolled ? s?.question : undefined,
      voted: !!s?.votes[actor.id],
      totals:
        teacher && s
          ? ["Yes", "No", "Unsure"].map((v) => ({
              label: v,
              count: Object.values(s.votes).filter((x) => x === v).length,
            }))
          : [],
    };
  });
  const overview = teacher ? teachingOverview(room) : undefined;
  const tasks = (teacher || student ? room.assignments : [])
    .filter((a) => teacher || eligible(a, actor.id))
    .map((a) => {
      const summary = overview?.get(a.id);
      const mine = room.submissions.find(
        (s) => s.studentId === actor.id && s.assignmentId === a.id,
      );
      return {
        id: a.id,
        title: a.title,
        starts: a.rules?.starts,
        due: student ? learnerDeadline(a, actor.id) : a.dueAt,
        held: held(a),
        ticket: a.rules?.ticket,
        submitted: summary?.submitted,
        missing: summary?.missing,
        overdue: summary?.overdue,
        late: summary?.late,
        members: summary?.members ?? [],
        state: student ? workState(a, actor.id, mine) : undefined,
        form: student ? a.rules?.forms?.[actor.id] : undefined,
        retry:
          student &&
          !!mine &&
          (a.rules?.retry?.[actor.id] ?? 0) + 1 < (a.rules?.attempts ?? 1) &&
          !a.rules?.ticket,
      };
    });
  const reviews = teacher
    ? room.submissions
        .filter((s) => visible.has(s.studentId))
        .map((s) => {
          const a = room.assignments.find((a) => a.id === s.assignmentId);
          return {
            id: s.id,
            assignment: s.assignmentId,
            student: s.studentId,
            title: s.studentName + " · " + a?.title,
            score: s.correct,
            total: s.total,
            draft: b.drafts[s.id],
            published: !!s.teacherFeedback,
            held: held(a),
            items: s.review
              .filter((q) => q.answerType !== "numeric")
              .map((q) => ({
                id: q.id,
                prompt: q.prompt,
                options: q.options,
                selected: q.selected,
                correct: q.correct,
              })),
          };
        })
    : [];
  const attendanceRows = attendance
    ? (room.attendance ?? [])
        .filter((m) => visible.has(m.studentId))
        .map(({ studentId, date, status }) => ({ studentId, date, status }))
    : [];
  return {
    id,
    role,
    revision,
    name: room.name,
    branch: branch?.name, branchId:branch?.id,
    scopes,
    teacher: room.teacherName,
    members,
    groups,
    events,
    files,
    tasks,
    reviews,
    attendanceRows,
    pending: enroll
      ? people(room.pendingMembers ?? []).map((person) => ({
          ...person,
          offeredUntil: b.offers.find(
            (o) => o.student === person.id && o.expires > Date.now(),
          )?.expires,
        }))
      : [],
    capacity: enroll ? (room.capacity ?? 200) : 0,
    priority: teacher ? b.priority : undefined,
    pins: files.filter((f) => b.pins.includes(f.id)),
    posts: enrolled
      ? b.posts
          .filter(
            (p) => !p.student && (teacher || Date.parse(p.when) <= Date.now()),
          )
          .slice(-40)
      : [],
    changes: teacher ? b.changes.slice(-40) : [],
    templates: teacher ? b.templates : [],
    requests: b.moves.filter((m) =>
      student ? m.student === actor.id : enroll && visible.has(m.student),
    ),
    suggestions: enroll
      ? b.recommendations.filter((r) => visible.has(r.student))
      : [],
    replacements: b.makeups.filter((m) =>
      student
        ? m.student === actor.id
        : schedule && attendance && visible.has(m.student),
    ),
  };
}
export type DeskRoom = Awaited<ReturnType<typeof entry>>;
export async function loadDesk(actor: Account) {
  const { ids, pending, branches } = await contexts(actor);
  const rooms = await Promise.all(
    ids.map(async (id) => {
      try {
        return await entry(actor, id);
      } catch (error) {
        if ((error as { status?: number }).status === 403) return null;
        throw error;
      }
    }),
  );
  await current(actor);
  return { rooms: rooms.filter((r) => r !== null), pending, branches };
}
// Read commitments again immediately before each conditional classroom write.
// Only availability leaves this check, never other groups, centers or learners.
async function checkSchedule(
  room: Classroom,
  learner: string,
  event: unknown,
  slot?: string,
) {
  const ids = (await kvGet<string[]>("academy-index:" + learner)) ?? [];
  const others = (
    await Promise.all(ids.filter((id) => id !== room.id).map(read))
  ).filter(
    (r): r is Classroom => !!r && r.members.some((m) => m.id === learner),
  );
  const centers = new Set(
    [room, ...others].flatMap((r) =>
      r.centerManagement ? [r.centerManagement.centerId] : [],
    ),
  );
  const calendars = await Promise.all(
    [...centers].map((id) => kvGet<SiteCalendar>("center-rooms:v1:" + id)),
  );
  const exams = calendars.flatMap(
    (site) =>
      site?.program?.exams.flatMap((exam) =>
        exam.seats
          .filter((seat) => seat.member === learner)
          .map((seat) => ({
            start: exam.start,
            end:
              site.bookings.find((b) => b.id === seat.booking)?.end ?? exam.end,
          })),
      ) ?? [],
  );
  if (slot) {
    const start = Date.parse(slot);
    validateLearnerSlot(room, learner, start, start + 3600000, others, exams);
  } else validateMakeupSchedule(room, learner, event, others, exams);
}

async function family(id: string) {
  const links =
    (await kvGet<ConsentRecord[]>("consent-links:v1:parent:" + id)) ?? [];
  if (
    !links.some(
      (l) => l.status === "approved" && guardianPermissions(l).assignments,
    )
  )
    reject("No guardian is currently authorized for assignment notices.", 403);
}
export async function updateDesk(actor: Account, input: Input) {
  const id = String(input.room);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail();
  const original = await roomFor(actor, id);
  const role =
    actor.role === "center" ? "center" : classroomRole(original, actor);
  const isOffer = input.action === "acceptOffer" && actor.role === "student";
  if (!role && !isOffer) return fail();
  let transfer: { learner: string; slot: string } | undefined;
  await editClassroom(
    id,
    async (r) => {
      if (input.revision !== digest(r))
        reject("Classroom changed. Refresh before saving.", 409);
      if (isOffer) {
        const member = r.pendingMembers?.find((m) => m.id === actor.id);
        if (
          !member ||
          !r.book?.offers.some(
            (o) => o.student === member.id && o.expires > Date.now(),
          ) ||
          !hasCenterEnrollmentConsent(r, member) ||
          !managementScopes(r).includes("enrollment") ||
          r.members.length >= (r.capacity ?? 200)
        )
          return fail();
        await roomFor(actor, id);
        r.members.push(member);
        r.pendingMembers = r.pendingMembers?.filter((m) => m.id !== actor.id);
      } else {
        if (
          role === "center" &&
          r.members.some((m) => !hasCenterEnrollmentConsent(r, m))
        )
          reject("Reconfirm center access for this roster.", 403);
        const moving = ["move", "resolve", "reviewPlacement"].includes(String(input.action));
        const groups = moving ? structuredClone(r.book?.groups ?? []) : [];
        if (input.action==="regrade" && role==="teacher") {
          recordDeskRevision(r, actor.id, input);
        } else amend(r, actor.id, role!, input);
        if (moving) {
          transfer = undefined;
          for (const group of r.book?.groups ?? []) {
            const prior = groups.find(g => g.id === group.id);
            const learner = group.members.find(id => !prior?.members.includes(id));
            if (learner) transfer = { learner, slot: group.slot };
          }
        }
      }
      return { changed: true, result: true };
    },
    async (previous) => {
      await current(actor);
      if (input.action === "makeup" || input.action === "makeupAccept")
        await checkSchedule(
          previous,
          input.action === "makeupAccept" ? actor.id : String(input.student),
          input.event,
        );
      if (transfer) await checkSchedule(previous, transfer.learner, null, transfer.slot);
      if (role === "center") await authorizedManagedRoom(actor, id);
      if (isOffer) {
        const managed = original.centerManagement;
        const center =
          managed && (await kvGet<Account>("user:" + managed.centerId));
        if (!center || center.role !== "center" || center.suspended)
          return fail();
        const active = await authorizedManagedRoom(center, id);
        if (
          !active.book?.offers.some(
            (o) => o.student === actor.id && o.expires > Date.now(),
          )
        )
          return fail();
      }
      if (input.action === "guardian") await family(String(input.student));
    },
  );
}
