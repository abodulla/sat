import { reviewConflict, withInstructorCalendar } from "./review-schedule";
import "server-only";
import { createHash } from "node:crypto";
import { kvGet, kvSetNX, loggedInAccount, type Account } from "../cloud";
import { kvCompareAndSet } from "./storage";
import { activeQuestions } from "../questions";
import { publicClassQuestion, type Classroom } from "../academy";
import { editClassroom, userClassrooms } from "../classrooms";
import {
  authorizedManagedRoom,
  listCenterProposals,
} from "./center-management";
import {
  managementScopes,
  hasCenterEnrollmentConsent,
} from "../domain/center-management";
import { catalogExclusions } from "./catalog-review";
import { delegationConsent, listConsent } from "./consent-links";
import { type SiteCalendar } from "../domain/room-reservations";
import {
  allocate,
  currentCover,
  program,
  type Cover,
  type ExamPlan,
} from "../domain/academic-calendar";
import { logMark } from "../domain/teaching";
import {
  upsertAttendance,
  validateAttendanceInput,
} from "../domain/classroom-attendance";
import { type Input, integer, field, instant } from "../domain/lesson-actions";
import { reject } from "./errors";

const key = (center: string) => "center-rooms:v1:" + center;
const read = (id: string) => kvGet<SiteCalendar>(key(id));
const byId = (id: string) => kvGet<Classroom>("academy-room:" + id);
const hash = (v: unknown) =>
  createHash("sha256")
    .update(JSON.stringify(v ?? null))
    .digest("hex");
function requireAccess(ok: unknown): asserts ok {
  if (!ok) reject("This assignment is no longer authorized.", 403);
}
function future(time: unknown) {
  const n = Date.parse(instant(time));
  if (n <= Date.now()) reject("Choose a future time.");
  return n;
}
function pick<T extends { id: string }>(values: T[], id: unknown) {
  const v = values.find((x) => x.id === id);
  if (!v) reject("Refresh and choose a current record.", 409);
  return v;
}
const unique = (raw: unknown) => [
  ...new Set(Array.isArray(raw) ? raw.map((i) => field(i)) : []),
];
async function managed(center: string, id: string) {
  const owner = await kvGet<Account>("user:" + center);
  requireAccess(owner?.role === "center" && !owner.suspended);
  const room = await authorizedManagedRoom(owner, id);
  requireAccess(managementScopes(room).includes("schedule"));
  return room;
}
async function busy(teacher: string, start: number, end: number) {
  if (await reviewConflict(teacher,start,end)) return true;
  const classes = (await kvGet<string[]>("academy-index:" + teacher)) ?? [];
  return (await Promise.all(classes.map(byId))).some(
    (r) =>
      r?.teacherId === teacher &&
      r.events?.some(
        (e) =>
          Date.parse(e.startsAt) < end &&
          start < Date.parse(e.endsAt ?? e.startsAt),
      ),
  );
}
async function scheduleFor(center: string, actor: Account) {
  if (actor.role === "center") {
    requireAccess(actor.id === center);
    return;
  }
  requireAccess(
    actor.role === "instructor" && (await delegationConsent(center, actor.id)),
  );
}
async function validCover(
  center: string,
  s: SiteCalendar,
  c: Cover,
  actor: Account,
) {
  requireAccess(actor.role === "instructor" && currentCover(s, c, actor.id));
  const slot = pick(program(s).slots, c.slot),
    r = await managed(center, c.classId),
    event = r.events?.find((e) => e.id === c.event);
  requireAccess(
    r.centerManagement?.revision === c.management &&
      event?.endsAt &&
      Date.parse(event.startsAt) === c.from &&
      Date.parse(event.endsAt) === c.until &&
      (await delegationConsent(center, actor.id)) === slot.consent &&
      (await delegationConsent(center, r.teacherId)) === c.ownerConsent,
  );
  return { r, event, slot };
}
export async function coverFile(
  actor: Account,
  center: string,
  id: string,
  roomId: string,
  fileId: string,
) {
  const s = await read(center);
  requireAccess(s);
  const c = pick(program(s).cover, id);
  requireAccess(c.file === fileId && c.classId === roomId);
  return (await validCover(center, s, c, actor)).r;
}
async function mark(
  actor: Account,
  center: string,
  s: SiteCalendar,
  input: Input,
) {
  const c = pick(program(s).cover, input.cover);
  const verify = async () => {
    const latest = await read(center);
    requireAccess(latest);
    const fresh = pick(program(latest).cover, c.id),
      { slot, r } = await validCover(center, latest, fresh, actor);
    requireAccess(
      slot.register &&
        managementScopes(r).includes("attendance") &&
        currentCover(latest, fresh, actor.id),
    );
  };
  await verify();
  const date = new Date(c.from).toISOString().slice(0, 10);
  const m = validateAttendanceInput({ ...input, date, note: "" });
  if (m.status === "clear")
    reject("Only the classroom owner can clear this register.");
  const status = m.status;
  await editClassroom(
    c.classId,
    (r) => {
      const member = r.members.find((v) => v.id === m.studentId);
      requireAccess(member && hasCenterEnrollmentConsent(r, member));
      const prior = r.attendance?.find(
        (x) => x.date === date && x.studentId === member.id,
      );
      logMark(
        r,
        actor.id,
        m.studentId,
        date,
        status,
        input.reason,
        input.expected,
      );
      if (prior?.status !== status)
        r.book!.changes.push({
          actor: actor.id,
          at: new Date().toISOString(),
          action: "Cover register",
          record: c.id,
          reason: "Assigned session",
          before: prior?.status ?? "Unmarked",
          after: status,
        });
      r.attendance = upsertAttendance(r.attendance ?? [], {
        ...m,
        status,
        note: prior?.note ?? "",
        updatedAt: new Date().toISOString(),
      });
      return { changed: true, result: true };
    },
    verify,
  );
}
async function questionsFor(e: ExamPlan) {
  const holds = await catalogExclusions();
  const items = e.questions.map((id) =>
    activeQuestions.find((q) => q.id === id && !holds.has("question:" + id)),
  );
  if (items.some((q) => !q) || hash(items) !== e.form)
    reject("The reviewed exam form changed. Request a new review.", 409);
  return items.map((q) => publicClassQuestion(q!));
}
async function approvals(center: string, e: ExamPlan) {
  const active = new Set<string>();
  for (const classId of e.classes) {
    const r = await managed(center, classId);
    requireAccess(r.centerManagement?.revision === e.management[classId]);
    if (e.approvals.includes(r.teacherId)) active.add(r.teacherId);
  }
  return active.size;
}
async function install(
  center: string,
  e: ExamPlan,
  classId: string,
  actor: Account,
  input: Input,
) {
  const r = await managed(center, classId);
  requireAccess(
    e.accepted.includes(classId) &&
      actor.role === "instructor" &&
      actor.id === r.teacherId &&
      e.start > Date.now(),
  );
  await questionsFor(e);
  if ((await approvals(center, e)) < 2)
    reject("Two independent approvals are required.");
  const extra: Record<string, number> = {};
  for (const learner of unique(input.extra)) {
    requireAccess(r.members.some((m) => m.id === learner));
    extra[learner] = integer(input.minutes, 120);
  }
  const durationMinutes = (e.end - e.start) / 60000;
  const close = e.end + Math.max(0, ...Object.values(extra)) * 60000;
  if (close > e.release)
    reject("The release must follow the accommodated deadline.");
  await editClassroom(
    classId,
    (room) => {
      requireAccess(
        room.teacherId === actor.id &&
          room.centerManagement?.revision === e.management[classId] &&
          managementScopes(room).includes("schedule"),
      );
      if (room.assignments.some((a) => a.id === e.id))
        return { changed: false, result: true };
      if (room.assignments.length >= 150)
        reject("Classroom activity limit reached.");
      room.assignments.push({
        id: e.id,
        title: e.name,
        kind: "exam",
        description: "Common practice assessment · " + e.form.slice(0, 8),
        section: "all",
        difficulty: "all",
        durationMinutes,
        createdAt: new Date().toISOString(),
        questionIds: e.questions,
        customQuestions: [],
        materialsDeclaration: "authorized",
        dueAt: new Date(e.end).toISOString(),
        extensions: Object.fromEntries(
          Object.entries(extra).map(([student, m]) => [
            student,
            new Date(e.end + m * 60000).toISOString(),
          ]),
        ),
        releaseAt: new Date(e.release).toISOString(),
        withholdSolutions: true,
        rules: {
          starts: new Date(e.start).toISOString(),
          extra,
          examId: e.id,
          recipients: room.members.map((m) => m.id),
        },
      });
      return { changed: true, result: true };
    },
    async () => {
      requireAccess(
        (await loggedInAccount())?.id === actor.id &&
          (await approvals(center, e)) >= 2,
      );
    },
  );
}
export async function changeProgram(
  actor: Account,
  center: string,
  input: Input,
) {
  await scheduleFor(center, actor);
  const original = await read(center),
    s: SiteCalendar = structuredClone(original ?? { rooms: [], bookings: [] }),
    p = program(s);
  const action = field(input.action),
    id = crypto.randomUUID(),
    admin = actor.role === "center";
  if (action === "mark") {
    await mark(actor, center, s, input);
    return;
  }
  if (hash(original) !== input.revision)
    reject("Calendar changed. Refresh and try again.", 409);
  let record: string = id;
  if (action === "available") {
    requireAccess(!admin);
    const start = future(input.start),
      end = future(input.end),
      branch = pick(s.branches ?? [], input.branch);
    if (end <= start || end - start > 86400000)
      reject("Choose a window of up to one day.");
    p.slots.push({
      id,
      branch: branch.id,
      subject: field(input.subject),
      start,
      end,
      register: input.register === true,
      teacher: actor.id,
      name: actor.name,
      consent: (await delegationConsent(center, actor.id))!,
    });
  } else if (action === "withdrawSlot") {
    const slot = pick(p.slots, input.slot);
    requireAccess(slot.teacher === actor.id);
    for (const duty of p.cover) if (duty.slot === slot.id) duty.revoked = true;
    p.slots = p.slots.filter((x) => x !== slot);
    record = slot.id;
  } else if (action === "cover") {
    requireAccess(admin);
    const slot = pick(p.slots, input.slot),
      room = await managed(center, field(input.room)),
      event = pick(room.events ?? [], input.event);
    const from = Date.parse(event.startsAt),
      until = Date.parse(event.endsAt ?? "");
    requireAccess(
      (!slot.register || managementScopes(room).includes("attendance")) &&
        slot.consent === (await delegationConsent(center, slot.teacher)) &&
        slot.teacher !== room.teacherId &&
        s.branches?.some(
          (b) => b.id === slot.branch && b.classIds.includes(room.id),
        ),
    );
    if (
      !Number.isFinite(until) ||
      until <= Date.now() ||
      from < slot.start ||
      until > slot.end ||
      (await busy(slot.teacher, from, until)) ||
      p.cover.some(
        (c) =>
          !c.revoked &&
          (c.event === event.id ||
            (c.teacher === slot.teacher && c.from < until && from < c.until)),
      )
    )
      reject("The lesson and instructor must both be available.", 409);
    const file = room.book?.sessions.find((item) => item.id === event.id)?.file;
    p.cover.push({
      id,
      slot: slot.id,
      teacher: slot.teacher,
      from,
      until,
      classId: room.id,
      event: event.id,
      file,
      management: room.centerManagement!.revision,
      ownerConsent: (await delegationConsent(center, room.teacherId))!,
      placement: s.placements?.[room.id],
    });
  } else if (action === "revoke") {
    requireAccess(admin);
    const c = pick(p.cover, input.cover);
    c.revoked = true;
    record = c.id;
  } else if (action === "propose") {
    requireAccess(admin);
    const classes = unique(input.classes),
      start = future(input.start),
      end = start + integer(input.duration, 180) * 60000,
      release = future(input.release);
    if (classes.length < 2 || end > release)
      reject("Choose at least two classes and a release after the exam.");
    const management: Record<string, string> = {};
    for (const cid of classes) {
      const r = await managed(center, cid);
      management[cid] = r.centerManagement!.revision;
    }
    const excluded = await catalogExclusions(),
      count = integer(input.count, 40);
    const items = activeQuestions
      .filter(
        (q) =>
          !excluded.has("question:" + q.id) &&
          (input.section === "all" || input.section === q.section),
      )
      .slice(0, count);
    if (items.length !== count) reject("Too few reviewed questions.");
    p.exams.push({
      id,
      name: field(input.name, 3),
      classes,
      start,
      end,
      release,
      management,
      form: hash(items),
      questions: items.map((q) => q.id),
      approvals: [],
      accepted: [],
      seats: [],
    });
  } else {
    const exam = pick(p.exams, input.exam),
      classId = field(input.room),
      room = await managed(center, classId);
    record = exam.id;
    requireAccess(
      exam.classes.includes(room.id) &&
        room.centerManagement?.revision === exam.management[room.id],
    );
    if (action === "seat" || action === "unseat") {
      requireAccess(
        admin &&
          managementScopes(room).includes("enrollment") &&
          (await approvals(center, exam)) >= 2 &&
          exam.start > Date.now(),
      );
      if (action === "unseat") {
        const revoked = new Set(
          exam.seats.filter((x) => x.classId === room.id).map((x) => x.booking),
        );
        s.bookings = s.bookings.filter((b) => !revoked.has(b.id));
        exam.seats = exam.seats.filter((x) => x.classId !== room.id);
      } else {
        const a = room.assignments.find((a) => a.rules?.examId === exam.id);
        requireAccess(a);
        const roster = room.members
          .filter(
            (m) =>
              hasCenterEnrollmentConsent(room, m) &&
              eligibleForExam(a.rules!.recipients, m.id),
          )
          .map((m) => m.id);
        const occupiedUntil = Math.max(
          exam.end,
          ...roster.map((id) => Date.parse(a.extensions?.[id] ?? a.dueAt!)),
        );
        allocate(
          s,
          exam,
          room.id,
          field(input.venue),
          roster,
          unique(input.accessible),
          Date.now(),
          occupiedUntil,
        );
      }
    } else {
      requireAccess(
        !admin && actor.id === room.teacherId && Date.now() < exam.start,
      );
      await questionsFor(exam);
      if (action === "approve") {
        if (exam.approvals.includes(actor.id))
          reject("Each reviewer may approve once.");
        exam.approvals.push(actor.id);
      } else if (action === "participate") {
        if ((await approvals(center, exam)) < 2)
          reject("Two approvals required.");
        if (!exam.accepted.includes(room.id)) exam.accepted.push(room.id);
      } else reject("Unknown action.");
    }
  }
  p.history.push({
    actor: actor.id,
    record,
    at: new Date().toISOString(),
    action,
  });
  const live = await loggedInAccount();
  requireAccess(live?.id === actor.id && live.role === actor.role);
  await scheduleFor(center, actor);
  const save = () => original
    ? kvCompareAndSet(key(center), original, s)
    : kvSetNX(key(center), s);
  const cover = action === "cover" ? p.cover.find(c=>c.id===id) : undefined;
  const stored = cover ? await withInstructorCalendar(cover.teacher,async()=>{
    if (await reviewConflict(cover.teacher,cover.from,cover.until))
      reject("The lesson and instructor must both be available.",409);
    return save();
  }) : await save();
  if (!stored) reject("Calendar changed. Refresh and retry.", 409);
  if (action === "participate")
    await install(
      center,
      pick(p.exams, input.exam),
      field(input.room),
      actor,
      input,
    );
}
const eligibleForExam = (ids: string[] | undefined, id: string) =>
  !!ids?.includes(id);

export async function calendar(actor: Account, center: string) {
  await scheduleFor(center, actor);
  const original = await read(center),
    revision = hash(original),
    s: SiteCalendar = original ?? { rooms: [], bookings: [] };
  const p = program(s),
    admin = actor.role === "center";
  const ids = admin
    ? (await listCenterProposals(actor)).proposals
        .filter(
          (r) => r.management?.status === "active" && r.connectionApproved,
        )
        .map((r) => r.id)
    : (await userClassrooms(actor))
        .filter((r) => r.role === "teacher")
        .map((r) => r.id);
  const rooms = (
    await Promise.all(
      ids.map(async (id) => {
        const r = await byId(id);
        if (
          !r ||
          r.centerManagement?.centerId !== center ||
          !managementScopes(r).includes("schedule") ||
          (!admin && r.teacherId !== actor.id) ||
          !(await delegationConsent(center, r.teacherId))
        )
          return null;
        return r;
      }),
    )
  ).filter((r) => r !== null);
  const classes = rooms.map((r) => ({
    id: r.id,
    name: r.name,
    branch: s.branches?.find((b) => b.classIds.includes(r.id))?.id,
    members: r.members
      .filter(
        (m) =>
          !admin ||
          (managementScopes(r).includes("enrollment") &&
            hasCenterEnrollmentConsent(r, m)),
      )
      .map(({ id, name }) => ({ id, name })),
    events: (r.events ?? [])
      .filter((e) => e.endsAt && Date.parse(e.endsAt) > Date.now())
      .map((e) => ({
        id: e.id,
        name: e.title,
        start: Date.parse(e.startsAt),
        end: Date.parse(e.endsAt!),
      })),
  }));
  const slots = (
    await Promise.all(
      p.slots
        .filter(
          (slot) =>
            slot.end > Date.now() && (admin || slot.teacher === actor.id),
        )
        .map(async (slot) => {
          if (slot.consent !== (await delegationConsent(center, slot.teacher)))
            return null;
          const available: string[] = [];
          if (admin)
            for (const r of classes.filter((r) => r.branch === slot.branch)) {
              if (rooms.find((v) => v.id === r.id)?.teacherId === slot.teacher)
                continue;
              for (const e of r.events)
                if (
                  e.start >= slot.start &&
                  e.end <= slot.end &&
                  !p.cover.some(
                    (c) =>
                      c.teacher === slot.teacher &&
                      !c.revoked &&
                      c.from < e.end &&
                      e.start < c.until,
                  ) &&
                  !(await busy(slot.teacher, e.start, e.end))
                )
                  available.push(e.id);
            }
          return {
            id: slot.id,
            name: slot.name,
            branch: slot.branch,
            subject: slot.subject,
            start: slot.start,
            end: slot.end,
            register: slot.register,
            available,
          };
        }),
    )
  ).filter((x) => x !== null);
  const cover = await Promise.all(
    p.cover
      .filter(
        (c) =>
          !c.revoked &&
          c.until > Date.now() &&
          (admin ? ids.includes(c.classId) : c.teacher === actor.id),
      )
      .map(async (c) => {
        const info = {
          id: c.id,
          from: c.from,
          until: c.until,
          teacher: p.slots.find((v) => v.id === c.slot)?.name,
          room: c.classId,
        };
        if (admin || c.from > Date.now()) return { ...info, lesson: null };
        try {
          const { r, event, slot } = await validCover(center, s, c, actor);
          const date = new Date(c.from).toISOString().slice(0, 10);
          const file = r.files?.find((f) => f.id === c.file && !f.private);
          return {
            ...info,
            lesson: {
              title: event.title,
              date,
              link: r.book?.sessions.find((x) => x.id === event.id)?.link,
              file: file
                ? { id: file.id, name: file.name, revision: file.revision }
                : null,
              students:
                slot.register && managementScopes(r).includes("attendance")
                  ? r.members
                      .filter((m) => hasCenterEnrollmentConsent(r, m))
                      .map((m) => ({
                        id: m.id,
                        name: m.name,
                        mark:
                          r.attendance?.find(
                            (a) => a.date === date && a.studentId === m.id,
                          )?.status ?? "clear",
                      }))
                  : [],
            },
          };
        } catch {
          return { ...info, lesson: null };
        }
      }),
  );
  const exams = [];
  for (const e of p.exams) {
    const eligible = rooms.filter(
      (r) =>
        e.classes.includes(r.id) &&
        r.centerManagement?.revision === e.management[r.id],
    );
    if (!eligible.length) continue;
    const forms = await questionsFor(e).catch(() => []);
    const count = await approvals(center, e).catch(() => 0);
    exams.push({
      id: e.id,
      name: e.name,
      form: e.form.slice(0, 8),
      start: e.start,
      end: e.end,
      release: e.release,
      approved: count,
      mine: e.approvals.includes(actor.id),
      forms,
      participants: eligible.map((r) => {
        const a = r.assignments.find((a) => a.rules?.examId === e.id),
          results = r.submissions.filter((sub) => sub.assignmentId === a?.id);
        const score =
          Date.now() >= e.release &&
          results.length &&
          (!admin || managementScopes(r).includes("reporting"))
            ? Math.round(
                (100 * results.reduce((n, x) => n + x.correct / x.total, 0)) /
                  results.length,
              )
            : null;
        return {
          id: r.id,
          name: r.name,
          active: !!a,
          score,
          seats: e.seats
            .filter((x) => x.classId === r.id)
            .flatMap((x) => {
              const m = classes
                .find((cls) => cls.id === r.id)
                ?.members.find((y) => y.id === x.member);
              return m
                ? [
                    {
                      name: m.name,
                      number: x.number,
                      room: s.rooms.find((v) => v.id === x.roomId)?.name,
                    },
                  ]
                : [];
            }),
        };
      }),
    });
  }
  await scheduleFor(center, actor);
  return {
    revision,
    classes,
    slots,
    exams,
    cover,
    venues: admin ? s.rooms : [],
    branches: (s.branches ?? []).map((b) => ({ id: b.id, name: b.name })),
    history: p.history.filter((h) => admin || h.actor === actor.id).slice(-25),
  };
}
export type ProgramView = Awaited<ReturnType<typeof calendar>>;
export async function listPrograms(actor: Account) {
  if (actor.role === "center") return [{ id: actor.id, name: actor.name }];
  requireAccess(actor.role === "instructor");
  return (await listConsent("center", actor)).links
    .filter((l) => l.status === "approved")
    .map((l) => ({ id: l.id, name: l.name ?? "Learning center" }));
}
