import {eligible,held,offerCount,workState} from "./teaching.ts";
import { learnerDeadline } from "./classroom-attempt-timing.ts";
import type { Classroom } from "../academy.ts";
import {
  classroomSubmissionKey,
  latestClassroomSubmissions,
} from "./classroom-submission-index.ts";
import { hasCenterEnrollmentConsent, managementScopes } from "./center-management.ts";
import { buildGradebook, csvField } from "./gradebook.ts";

export type ParentAssignmentSummary = {
  roomId: string;
  roomName: string;
  assignmentId: string;
  title: string;
  kind: "assignment" | "quiz" | "exam";
  dueAt: string | null;
  status:ReturnType<typeof workState>;
  summary?:string;extended?:boolean;
  submittedAt: string | null;
  correct: number | null;
  total: number | null;
  accuracy: number | null;
};

/** Whitelist shared fields; never spread classroom, question or submission data. */
export function parentAssignmentSummaries(
  rooms: readonly Classroom[],
  studentId: string,
  now = Date.now(),
): ParentAssignmentSummary[] {
  return rooms
    .filter((room) => room.members.some((member) => member.id === studentId))
    .flatMap((room) => {
      const mine = latestClassroomSubmissions({
        members: [{ id: studentId }],
        assignments: room.assignments,
        submissions: room.submissions,
      });
      return room.assignments.filter(a=>eligible(a,studentId)).map((assignment) => {
        const result = mine.get(
          classroomSubmissionKey(studentId, assignment.id),
        );
        const dueAt = learnerDeadline(assignment, studentId);
        const status=workState(assignment,studentId,result,now);
        const submission=status==="submitted"||status==="late"?result:undefined;
        const released = held(assignment, now) ? undefined : submission;
        const summary = released && room.book?.summaries[released.id];
        const deadline = dueAt ? Date.parse(dueAt) : NaN;
        return {
          roomId: room.id,
          roomName: room.name,
          assignmentId: assignment.id,
          title: assignment.title,
          kind: assignment.kind,
          dueAt: Number.isFinite(deadline)
            ? new Date(deadline).toISOString()
            : null,
          status,...(summary?{summary}:{}),...(assignment.extensions?.[studentId]?{extended:true}:{}),
          submittedAt: submission?.submittedAt ?? null,
          correct: released?.correct ?? null,
          total: released?.total ?? null,
          accuracy: released
            ? Math.round((released.correct / released.total) * 100)
            : null,
        } satisfies ParentAssignmentSummary;
      });
    })
    .sort((a, b) => {
      const order = { overdue: 0, pending: 1, submitted: 2,late:2,missing:0,incomplete:1,ungraded:1,saved:1,excused:3 };
      return (
        order[a.status] - order[b.status] ||
        (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999") ||
        a.roomName.localeCompare(b.roomName) ||
        a.title.localeCompare(b.title)
      );
    });
}

/** Titles are user-authored. Only the schedule command can mark a calendar notice. */
export function parentClassroomUpdates(
  rooms: readonly Classroom[],
  student: string,
  permissions: { attendance: boolean; assignments: boolean; calendar: boolean },
  now: number,
) {
  return rooms
    .filter((room) => room.members.some((m) => m.id === student))
    .flatMap((room) => [
      ...(room.book?.updates ?? [])
        .filter((m) => permissions.attendance && m.studentId === student)
        .map((m) => ({
          id: m.id, title: room.name + " attendance",
          body: m.date + " · " + m.status, at: m.at,
        })),
      ...(room.book?.posts ?? [])
        .filter((post) => Date.parse(post.when) <= now && (
          post.student
            ? permissions.assignments && post.student === student
            : permissions.calendar && post.sessionUpdate === true
        ))
        .map((post) => ({
          id: post.id, title: room.name + " · " + post.title,
          body: post.body, at: post.when,
        })),
    ])
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 40);
}

type Performance = {
  graded: number;
  ungraded: number;
  earned: number;
  possible: number;
  accuracy: number;
};

// Suppress before combining rooms so a filter cannot reveal a small class
// by subtracting its peers. Weight by possible points, rounding only once.
function combineResults(parts: Omit<Performance, "accuracy">[]): Performance | null {
  let graded = 0, ungraded = 0, earned = 0, possible = 0;
  for (const part of parts) {
    graded += part.graded;
    ungraded += part.ungraded;
    earned += part.earned;
    possible += part.possible;
  }
  return possible ? { graded, ungraded, earned, possible, accuracy: Math.round(100 * earned / possible) } : null;
}

export function centerPerformance(rooms: readonly CenterRoomSummary[]) {
  return combineResults(rooms.flatMap(room => room.performance ? [room.performance] : []));
}

function releasedPerformance(room: Classroom, now: number) {
  if (!managementScopes(room).includes("reporting")) return null;
  const learners = new Set<string>();
  const totals = { graded: 0, ungraded: 0, earned: 0, possible: 0 };
  const rows = buildGradebook({
    members: room.members.filter(m => hasCenterEnrollmentConsent(room, m)),
    assignments: room.assignments.filter(a => !held(a, now)),
    submissions: room.submissions,
  }, {}, new Date(now));
  for (const row of rows) {
    if (row.status === "excused") continue;
    if (row.correct === null || row.total === null) {
      totals.ungraded++;
      continue;
    }
    learners.add(row.studentId);
    totals.graded++;
    totals.earned += row.correct;
    totals.possible += row.total;
  }
  return learners.size >= 3 ? combineResults([totals]) : null;
}

export type CenterRoomSummary = {
  branch: { id: string; name: string } | null;
  capacity?: number;
  vacancies?: number;
  waitlist?: number;
  expiresAt?: number;
  nextOfferExpiry?: number;
  performance: Performance | null;
  id: string;
  name: string;
  instructorName: string;
  students: number;
  assignments: number;
  submissions: number;
  attendance: {
    recorded: number;
    present: number;
    late: number;
    absent: number;
    excused: number;
  };
  events: {
    id: string;
    title: string;
    venue?:string;
    startsAt: string;
    endsAt: string | null;
    kind: string;
  }[];
};

/** Counts only. Enrollment is seats per classroom, not unique people across a center. */
export function centerRoomSummary(
  room: Classroom,
  instructorName: string,
  branch: CenterRoomSummary["branch"] = null,
): CenterRoomSummary {
  const members = new Set(room.members.map((member) => member.id));
  const attendance = new Map<
    string,
    NonNullable<Classroom["attendance"]>[number]
  >();
  for (const mark of room.attendance ?? []) {
    if (
      !members.has(mark.studentId) ||
      !["present", "late", "absent", "excused"].includes(mark.status)
    )
      continue;
    const id = JSON.stringify([mark.studentId, mark.date]);
    const prior = attendance.get(id);
    if (!prior || Date.parse(mark.updatedAt) >= Date.parse(prior.updatedAt))
      attendance.set(id, mark);
  }
  const marks = [...attendance.values()];
  const capacity = room.capacity ?? 200;
  const vacancies = Math.max(0, capacity - room.members.length - offerCount(room));
  const now = Date.now();
  const offers = room.book?.offers.filter(o => o.expires > now &&
    room.pendingMembers?.some(member => member.id === o.student)) ?? [];
  const waitlist = vacancies ? 0 : (room.pendingMembers ?? []).filter(member =>
    hasCenterEnrollmentConsent(room, member) && !offers.some(o => o.student === member.id)
  ).length;
  return {
    id: room.id,
    name: room.name,
    instructorName,
    branch,
    ...(room.centerManagement?.expiresAt ? { expiresAt: room.centerManagement.expiresAt } : {}),
    ...(managementScopes(room).includes("enrollment") ? {
      capacity, vacancies, waitlist,
      ...(offers.length ? { nextOfferExpiry: Math.min(...offers.map(o => o.expires)) } : {}),
    } : {}),
    performance: releasedPerformance(room, Date.now()),
    students: members.size,
    assignments: room.assignments.length,
    submissions: latestClassroomSubmissions(room).size,
    attendance: {
      recorded: marks.length,
      present: marks.filter((mark) => mark.status === "present").length,
      late: marks.filter((mark) => mark.status === "late").length,
      absent: marks.filter((mark) => mark.status === "absent").length,
      excused: marks.filter((mark) => mark.status === "excused").length,
    },
    events: (room.events ?? [])
      .filter((event) => Number.isFinite(Date.parse(event.startsAt)))
      .map((event) => ({
        id: event.id,
        title: event.title,
        ...(event.venue?{venue:event.venue.name+' · '+event.venue.location}:{}),
        startsAt: event.startsAt,
        endsAt: event.endsAt ?? null,
        kind: event.kind,
      }))
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)),
  };
}

export function centerReportCsv(rooms: readonly CenterRoomSummary[]): string {
  const rows: (string | number | null)[][] = [
    [
      "Instructor",
      "Classroom",
      "Enrollment seats",
      "Assignments",
      "Current submissions",
      "Recorded sessions",
      "Attendance marks",
      "Present",
      "Late",
      "Absent",
      "Excused",
      "Branch",
      "Released results",
      "Ungraded",
      "Points earned",
      "Points possible",
      "Accuracy (%)",
    ],
    ...rooms.map((room) => [
      room.instructorName,
      room.name,
      room.students,
      room.assignments,
      room.submissions,
      room.events.length,
      room.attendance.recorded,
      room.attendance.present,
      room.attendance.late,
      room.attendance.absent,
      room.attendance.excused,
      room.branch?.name ?? "",
      room.performance?.graded ?? null,
      room.performance?.ungraded ?? null,
      room.performance?.earned ?? null,
      room.performance?.possible ?? null,
      room.performance?.accuracy ?? null,
    ]),
  ];
  return (
    "\uFEFF" +
    rows.map((row) => row.map(csvField).join(",")).join("\r\n") +
    "\r\n"
  );
}

export type CenterScheduleEntry = CenterRoomSummary["events"][number] & {
  roomId: string;
  roomName: string;
  instructorName: string;
};
export type CenterScheduleFilter = {
  roomId?: string;
  period?: "upcoming" | "past" | "all";
  from?: string;
  to?: string;
  sessionsOnly?: boolean;
};
export function centerScheduleEntries(
  rooms: readonly CenterRoomSummary[],
  filter: CenterScheduleFilter = {},
  now = Date.now(),
): CenterScheduleEntry[] {
  return rooms
    .filter((room) => !filter.roomId || room.id === filter.roomId)
    .flatMap((room) =>
      room.events.map((event) => ({
        ...event,
        roomId: room.id,
        roomName: room.name,
        instructorName: room.instructorName,
      })),
    )
    .filter((event) => {
      const start = Date.parse(event.startsAt);
      const end = event.endsAt ? Date.parse(event.endsAt) : start;
      if (
        !Number.isFinite(start) ||
        (filter.sessionsOnly && !["lesson", "exam"].includes(event.kind))
      )
        return false;
      if (filter.period === "upcoming" && end < now) return false;
      if (filter.period === "past" && end >= now) return false;
      // Date inputs use the viewer's local day, matching the displayed schedule.
      if (filter.from && start < new Date(filter.from + "T00:00:00").getTime())
        return false;
      if (filter.to && start > new Date(filter.to + "T23:59:59.999").getTime())
        return false;
      return true;
    })
    .sort(
      (a, b) =>
        Date.parse(a.startsAt) - Date.parse(b.startsAt) ||
        a.roomId.localeCompare(b.roomId),
    );
}

/** A calendar download contains only the same consent-approved event fields as the page. */
export function centerScheduleIcs(
  entries: readonly CenterScheduleEntry[],
  generatedAt = new Date(),
): string {
  const timestamp = (value: string) =>
    new Date(value)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}Z$/, "Z");
  const escape = (value: string) =>
    value
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/[,;]/g, (match) => "\\" + match);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SAT Studio//Shared teaching schedule//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const event of entries) {
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + escape(event.roomId + "-" + event.id + "@sat-studio"),
      "DTSTAMP:" + timestamp(generatedAt.toISOString()),
      "DTSTART:" + timestamp(event.startsAt),
    );
    if (event.endsAt && Number.isFinite(Date.parse(event.endsAt)))
      lines.push("DTEND:" + timestamp(event.endsAt));
    lines.push(
      ...(event.venue?["LOCATION:"+escape(event.venue)]:[]),
      "SUMMARY:" + escape(event.title),
      "DESCRIPTION:" + escape(event.roomName + " · " + event.instructorName),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  // Fold long Unicode lines by UTF-8 byte length without splitting code points.
  return (
    lines
      .map((line) => {
        let part = "",
          bytes = 0;
        const folded: string[] = [];
        for (const character of line) {
          const size = new TextEncoder().encode(character).length;
          if (bytes + size > 73) {
            folded.push(part);
            part = " ";
            bytes = 1;
          }
          part += character;
          bytes += size;
        }
        folded.push(part);
        return folded.join("\r\n");
      })
      .join("\r\n") + "\r\n"
  );
}
