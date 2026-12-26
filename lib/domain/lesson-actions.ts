import type { Classroom } from "../academy.ts";
import { reject } from "../server/errors.ts";
import {
  book,
  eligible,
  held,
  moveGroup,
  noteChange,
  importPreview,
  offerCount,
  sanitizedFeedback,
  checkOpen,
  type Decision,
} from "./teaching.ts";
import {
  classroomEventDraft,
  upsertClassroomEvent,
} from "./classroom-events.ts";
import { validateTeacherFeedback } from "./teacher-feedback.ts";
import { learnerDeadline } from "./classroom-attempt-timing.ts";
import {
  rememberCancellation,
  hasCenterEnrollmentConsent,
  managementScopes,
} from "./center-management.ts";

export type Input = Record<string, unknown>;
export function field(v: unknown, min = 1, max = 120) {
  if (typeof v !== "string" || v.trim().length < min || v.trim().length > max)
    reject("Check the required text and length.");
  return v.trim();
}
export function integer(v: unknown, max = 200, min = 1) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max)
    reject("Choose a valid whole number.");
  return n;
}
export function instant(v: unknown) {
  const n = Date.parse(field(v));
  if (!Number.isFinite(n)) reject("Choose a valid time.");
  return new Date(n).toISOString();
}
function selected<T extends { id: string }>(items: T[], id: unknown) {
  const item = items.find((x) => x.id === id);
  if (!item) reject("Selection changed. Refresh first.", 409);
  return item;
}
const id = () => crypto.randomUUID();
export const overlaps = (a: string, b: string, c: string, d: string) =>
  Date.parse(a) < Date.parse(d) && Date.parse(c) < Date.parse(b);
// Recheck the learner's timetable without exposing other classrooms or exam details.
export function validateMakeupSchedule(
  room: Classroom,
  learner: string,
  eventId: unknown,
  otherRooms: Classroom[] = [],
  intervals: { start: number; end: number }[] = [],
) {
  selected(room.members, learner);
  const target = selected(room.events ?? [], eventId);
  const start = Date.parse(target.startsAt);
  const end = Date.parse(target.endsAt ?? "");
  if (target.kind !== "lesson" || !(start > Date.now() && end > start))
    reject("Choose a future lesson with a start and end time.", 409);
  validateLearnerSlot(room, learner, start, end, otherRooms, intervals, target.id);
  return target;
}

// Group transfers replace the learner's old group within this classroom.
// A makeup lesson must also respect that existing group.
export function validateLearnerSlot(
  room: Classroom, learner: string, start: number, end: number,
  otherRooms: Classroom[], intervals: {start: number; end: number}[], eventId?: string,
) {
  const busy = (from: number, to: number) => from < end && start < to;
  const conflict = [room, ...otherRooms].some((r) => {
    if (!r.members.some((m) => m.id === learner)) return false;
    return (
      r.events?.some((event) => {
        if (r.id === room.id && event.id === eventId) return false;
        const from = Date.parse(event.startsAt);
        return event.endsAt
          ? busy(from, Date.parse(event.endsAt))
          : from >= start && from < end;
      }) ||
      r.assignments.some((task) => {
        // An assigned common exam blocks time even before seats are allocated.
        if (
          !task.rules?.examId ||
          !task.rules.starts ||
          !eligible(task, learner)
        )
          return false;
        const deadline = learnerDeadline(task, learner);
        return (
          !!deadline &&
          busy(Date.parse(task.rules.starts), Date.parse(deadline))
        );
      }) ||
      (r.id === room.id && !eventId ? false : r.book?.groups.some((group) => {
        const from = Date.parse(group.slot);
        return group.members.includes(learner) && busy(from, from + 3600000);
      }))
    );
  });
  if (conflict || intervals.some((i) => busy(i.start, i.end)))
    reject("Learner unavailable. Choose another lesson.", 409);
}

function checkMakeup(
  room: Classroom,
  learner: string,
  date: string,
  eventId: unknown,
  capacity: number,
) {
  const target = validateMakeupSchedule(room, learner, eventId);
  const { makeups } = book(room);
  if (
    !room.attendance?.some(
      (m) =>
        m.studentId === learner && m.date === date && m.status === "absent",
    ) ||
    makeups.some(
      (m) =>
        m.student === learner &&
        m.accepted &&
        (m.date === date || m.event === target.id),
    )
  )
    reject(
      "Choose a recorded absence and a lesson with no existing credit.",
      409,
    );
  const accepted = makeups.filter((m) => m.event === target.id && m.accepted);
  if (
    accepted.length >=
    Math.min(capacity, target.venue?.capacity ?? 200, room.capacity ?? 200)
  )
    reject("Replacement is full.", 409);
}

export function amend(
  room: Classroom,
  actor: string,
  role: "student" | "teacher" | "center",
  input: Input,
) {
  const action = field(input.action),
    b = book(room),
    now = Date.now(),
    at = new Date(now).toISOString();
  const student = () => selected(room.members, input.student).id;
  const task = () => selected(room.assignments, input.assignment);
  const event = () => selected(room.events ?? [], input.event);
  const submission = () => selected(room.submissions, input.submission);
  const scopes = managementScopes(room);
  const center = role === "center",
    teacher = role === "teacher";
  const allow = (ok: boolean) => {
    if (!ok) reject("Permission changed. Reload this classroom.", 403);
  };
  const enroll = teacher || (center && scopes.includes("enrollment"));
  const schedule = teacher || (center && scopes.includes("schedule"));
  if (center) allow(room.centerManagement?.centerId === actor);
  if (teacher) allow(room.teacherId === actor);
  if (role === "student") {
    selected(room.members, actor);
    if (action === "switch") {
      const group = selected(b.groups, input.group);
      if (
        group.members.includes(actor) ||
        b.moves.some((m) => m.student === actor && m.status === "pending")
      )
        reject("Already enrolled or a request is pending.");
      b.moves.push({
        id: id(),
        student: actor,
        group: group.id,
        time: instant(input.time),
        status: "pending",
      });
      return;
    }
    if (action === "vote") {
      const session = selected(b.sessions, input.event);
      event();
      if (
        !session.question ||
        session.votes[actor] ||
        !["Yes", "No", "Unsure"].includes(String(input.vote))
      )
        reject("The poll is unavailable or already answered.");
      session.votes[actor] = String(input.vote);
      return;
    }
    if (action === "makeupAccept") {
      const target = event(),
        offer = b.makeups.find(
          (m) =>
            m.student === actor &&
            m.event === target.id &&
            m.date === input.date &&
            !m.accepted,
        );
      if (!offer) reject("Replacement is no longer eligible.", 409);
      checkMakeup(room, actor, offer.date, target.id, offer.capacity);
      offer.accepted = true;
      return;
    }
    if (action === "retry") {
      const a = task();
      checkOpen(a, actor);
      const prior = room.submissions.find(
        (s) => s.studentId === actor && s.assignmentId === a.id,
      );
      const rules = a.rules,
        round = rules?.retry?.[actor] ?? 0,
        deadline = learnerDeadline(a, actor);
      if (
        !prior ||
        !rules ||
        rules.ticket ||
        round + 1 >= (rules.attempts ?? 1) ||
        (deadline && Date.parse(deadline) <= now)
      )
        reject("No further attempts available.");
      b.oldAttempts.push(prior);
      room.submissions = room.submissions.filter((s) => s !== prior);
      (rules.retry ??= {})[actor] = round + 1;
      if (rules.active) delete rules.active[actor];
      return;
    }
    reject("This action is unavailable.", 403);
  }
  if (action === "group") {
    allow(enroll);
    const name = field(input.name, 2, 70),
      capacity = integer(input.capacity);
    if (b.groups.length >= 40 || b.groups.some((g) => g.name === name))
      reject("Check the group name and limit.");
    const members = [
      ...new Set(
        Array.isArray(input.members)
          ? input.members.map((m) => selected(room.members, m).id)
          : [],
      ),
    ];
    if (members.length > capacity) reject("Group is full.");
    b.groups.push({
      id: id(),
      name,
      capacity,
      members,
      slot: instant(input.slotTime),
    });
    return;
  }
  if (action === "move" || action === "resolve") {
    allow(enroll);
    const request =
      action === "resolve" ? selected(b.moves, input.request) : undefined;
    if (request && request.status !== "pending")
      reject("Request already resolved.", 409);
    if (request && input.decision === "deny") {
      request.status = "denied";
      return;
    }
    const member = request?.student ?? student(),
      group = selected(b.groups, request?.group ?? input.group);
    if (input.confirm !== true)
      reject("Review changes before moving the learner.");
    // The preferred-time control has minute precision. Existing group slots
    // can include seconds, which must not invalidate an unchanged preference.
    if (request && group.slot.slice(0, 16) !== request.time.slice(0, 16))
      reject(
        "The requested time differs from this group. Review with the learner first.",
      );
    const previous = b.groups
      .filter((g) => g.members.includes(member))
      .map((g) => g.name);
    moveGroup(room, member, group.id);
    noteChange(
      room,
      actor,
      "Transfer",
      member,
      input.reason,
      previous.join(", "),
      group.name,
    );
    if (request) request.status = "accepted";
    return;
  }
  if (action === "placement") {
    allow(center && enroll);
    const learner = student(),
      group = selected(b.groups, input.group);
    b.recommendations = b.recommendations.filter((r) => r.student !== learner);
    b.recommendations.push({
      student: learner,
      group: group.id,
      evidence: field(input.evidence, 4, 300),
      missing: field(input.missing),
      author: actor,
    });
    return;
  }
  if (action === "reviewPlacement") {
    allow(teacher);
    const r = b.recommendations.find(
      (r) => r.student === student() && !r.reviewed,
    );
    if (!r || r.author === actor)
      reject("Independent teacher review is required.");
    if (input.decision === "approve") moveGroup(room, r.student, r.group);
    r.reviewed = actor;
    noteChange(
      room,
      actor,
      "Placement",
      r.student,
      input.reason,
      "Proposed",
      input.decision === "approve" ? "Approved" : "Declined",
    );
    return;
  }
  if (action === "offer") {
    allow(center && enroll);
    const rows = importPreview(
      field(input.rows, 1, 16000),
      room.members,
      room.pendingMembers ?? [],
    );
    const ready = rows.filter((r) => r.status === "Ready");
    if (!ready.length || input.confirm !== true)
      reject("Preview valid pending requests before offering seats.");
    b.offers = b.offers.filter(
      (o) =>
        o.expires > now && room.pendingMembers?.some((m) => m.id === o.student),
    );
    for (const row of ready) {
      if (
        !hasCenterEnrollmentConsent(
          room,
          selected(room.pendingMembers ?? [], row.id),
        )
      )
        reject("Enrollment consent required.", 403);
      if (b.offers.some((o) => o.student === row.id)) continue;
      if (room.members.length + offerCount(room) >= (room.capacity ?? 200))
        reject("Too few available places. Choose fewer learners.", 409);
      b.offers.push({ student: row.id, expires: now + 86400000 });
    }
    return;
  }
  if (action === "makeup") {
    allow(schedule && (teacher || scopes.includes("attendance")));
    const target = event(),
      who = student(),
      date = field(input.date);
    const capacity = integer(
      input.capacity,
      Math.min(target.venue?.capacity ?? 200, room.capacity ?? 200),
    );
    if (b.makeups.some((m) => m.event === target.id && m.capacity !== capacity))
      reject("Use the same replacement capacity.");
    checkMakeup(room, who, date, target.id, capacity);
    if (b.makeups.some((m) => m.student === who && m.event === target.id))
      reject("A replacement for this lesson already exists.", 409);
    // A new choice supersedes only this learner's pending offer for this absence.
    b.makeups = b.makeups.filter(
      (m) => m.student !== who || m.date !== date || m.accepted,
    );
    b.makeups.push({
      student: who,
      date,
      event: target.id,
      capacity,
      accepted: false,
    });
    return;
  }
  if (action === "session" || action === "cancel" || action === "reschedule") {
    allow(schedule);
    if (input.confirm !== true) reject("Confirm the affected audience.");
    const current = action === "session" ? undefined : event();
    const existing = current && b.sessions.find((s) => s.id === current.id);
    const series = existing?.series ?? id();
    const affected = current
      ? input.series === true && existing
        ? b.sessions
            .filter((s) => s.series === series)
            .map((s) => selected(room.events ?? [], s.id))
        : [current]
      : [];
    if (affected.some((e) => e.venue))
      reject("Release linked physical bookings before changing times.");
    if (current && !existing) reject("Use the calendar to manage this event.");
    const removed = new Set(affected.map((e) => e.id));
    let events = (room.events ?? []).filter((e) => !removed.has(e.id));
    if (action === "cancel") {
      for (const session of affected) rememberCancellation(room, session, now);
      b.sessions = b.sessions.filter((s) => !removed.has(s.id));
      room.events = events;
      b.makeups = b.makeups.filter((m) => m.accepted || !removed.has(m.event));
    } else {
      const start = instant(input.start),
        minutes = integer(input.minutes, 720),
        count = current ? affected.length : integer(input.repeat, 12);
      const link = field(input.link ?? "", 0, 350);
      if (link && !/^https:\/\/[^\s]+$/i.test(link))
        reject("Use an HTTPS meeting link.");
      if (input.file) {
        allow(teacher);
        if (selected(room.files ?? [], input.file).private)
          reject("Select a shared file.");
      }
      for (let i = 0; i < count; i++) {
        const prior = affected[i],
          key = prior?.id ?? id(),
          offset =
            prior && current
              ? Date.parse(prior.startsAt) - Date.parse(current.startsAt)
              : i * 604800000;
        const t = Date.parse(start) + offset;
        if (t <= now) reject("Choose a future session.");
        const draft = classroomEventDraft({
          title: prior?.title ?? input.title,
          kind: "lesson",
          description: prior?.description ?? "",
          startsAt: new Date(t).toISOString(),
          endsAt: new Date(t + minutes * 60000).toISOString(),
        });
        if (
          events.some(
            (e) =>
              e.endsAt &&
              overlaps(e.startsAt, e.endsAt, draft.startsAt, draft.endsAt!),
          )
        )
          reject("Session conflict. Try the next free hour.", 409);
        events = upsertClassroomEvent(events, {
          ...draft,
          id: key,
          createdAt: at,
          createdBy: actor,
        });
        if (!prior)
          b.sessions.push({
            id: key,
            series,
            link,
            file: String(input.file ?? ""),
            office: input.office === true,
            question: field(input.question ?? "", 0, 250),
            votes: {},
          });
      }
      room.events = events;
    }
    b.posts.push({
      sessionUpdate: true,
      id: id(),
      title:
        action === "cancel"
          ? "Session cancelled"
          : current
            ? "Session time changed"
            : "New session",
      body:
        (current?.title ?? String(input.title)) +
        " · " +
        new Date(
          action === "cancel" ? current!.startsAt : instant(input.start),
        ).toLocaleString("en-US", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "UTC",
        }) + " UTC",
      when: at,
    });
    return;
  }
  allow(teacher);
  if (action === "priority") {
    b.priority = field(input.text, 1, 180);
    return;
  }
  if (action === "pin") {
    const f = selected(room.files ?? [], input.file);
    if (f.private) reject("Only shared files can be pinned.");
    b.pins = b.pins.includes(f.id)
      ? b.pins.filter((k) => k !== f.id)
      : [f.id, ...b.pins];
    return;
  }
  if (action === "notice" || action === "guardian") {
    const who = action === "guardian" ? student() : undefined;
    b.posts.push({
      id: id(),
      title: field(input.title, 3),
      body: field(input.text, 3, 800),
      when: input.when ? instant(input.when) : at,
      student: who,
    });
    return;
  }
  if (action === "template") {
    if (b.templates.length >= 60) reject("Template limit reached.");
    b.templates.push({
      id: id(),
      language: input.language === "Arabic" ? "Arabic" : "English",
      body: sanitizedFeedback(
        field(input.text, 3, 800),
        room.members.map((m) => m.name),
      ),
    });
    return;
  }
  if (action === "draft" || action === "release") {
    const s = submission(),
      a = selected(room.assignments, s.assignmentId);
    if (action === "draft") {
      const value = input.template
        ? selected(b.templates, input.template).body
        : field(input.text, 3, 1000);
      b.drafts[s.id] = validateTeacherFeedback(value);
      return;
    }
    if (held(a) || !b.drafts[s.id] || input.confirm !== true)
      reject("Preview your draft and wait for the release window.");
    s.teacherFeedback = b.drafts[s.id];
    s.feedbackUpdatedAt = at;
    s.feedbackRevision = id();
    delete b.drafts[s.id];
    if (input.summary) b.summaries[s.id] = field(input.summary, 3, 300);
    else delete b.summaries[s.id];
    return;
  }
  if (action === "extendAudience") {
    const a = task(),
      who = student();
    if (
      a.rules?.examId ||
      !a.rules?.recipients ||
      a.rules.recipients.includes(who)
    )
      reject("Choose a learner outside the targeted audience.");
    a.rules.recipients.push(who);
    if (a.rules.forms) a.rules.forms[who] = "A";
    return;
  }
  if (action === "status") {
    const a = task(),
      who = student(),
      next = String(input.state);
    if (
      !eligible(a, who) ||
      !["excused", "incomplete", "ungraded", "missing", "normal"].includes(next)
    )
      reject("Invalid grading decision.");
    const states = ((a.rules ??= {}).decisions ??= {});
    noteChange(
      room,
      actor,
      "Work status",
      a.id + "/" + who,
      input.reason,
      states[who] ?? "normal",
      next,
    );
    if (next === "normal") delete states[who];
    else states[who] = next as Decision;
    return;
  }
  if (action === "score") {
    const s = submission(),
      value = integer(input.correct, s.total, 0);
    noteChange(
      room,
      actor,
      "Grade",
      s.id,
      input.reason,
      String(s.correct),
      String(value),
    );
    s.correct = value;
    return;
  }
  if (action === "regrade") {
    const a = task(),
      q = field(input.question),
      index = integer(input.index, 3, 0);
    if (a.rules?.examId) reject("Common exams require a shared answer key.");
    if (input.confirm !== true) reject("Review affected results first.");
    const responses = room.submissions.filter(
      (s) => s.assignmentId === a.id && s.review.some((item) => item.id === q),
    );
    if (!responses.length) reject("Question unavailable.");
    ((a.rules ??= {}).revisedKeys ??= {})[q] = index;
    for (const s of responses) {
      const item = selected(s.review, q);
      if (item.answerType === "numeric" || !item.options[index])
        reject("Choose a valid choice.");
      const after =
        s.correct - Number(item.isCorrect) + Number(item.selected === index);
      if (after < 0 || after > s.total)
        reject("Review manually adjusted scores first.");
      noteChange(
        room,
        actor,
        "Key revision",
        s.id + "/" + q,
        input.reason,
        String(s.correct),
        String(after),
      );
      item.isCorrect = item.selected === index;
      item.correct = index;
      s.correct = after;
    }
    return;
  }
  reject("Unknown classroom action.");
}
