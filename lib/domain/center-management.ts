import {activeAt,grantDates,type Window} from "./permissions.ts";
import { offerCount } from "./teaching.ts";
import type { Classroom, ClassroomMember } from "../academy.ts";
import type { AccountRole } from "../roles.ts";

export const centerScopes = ["enrollment","schedule","attendance","reporting"] as const;
export type CenterScope = typeof centerScopes[number];
export function managementScopes(room:Classroom):readonly CenterScope[]{
  return room.centerManagement?.status==="active" && activeAt(room.centerManagement) ? room.centerManagement.scopes??centerScopes : [];
}
// Keep only identifiers and times, in the same conditional write as the cancellation.
// A later management grant cannot inherit a previous grant's cancellations.
export function rememberCancellation(room: Classroom, event: NonNullable<Classroom["events"]>[number], now = Date.now()) {
  if (event.kind !== "lesson" || !room.centerManagement || !managementScopes(room).includes("schedule")) return;
  const management = room.centerManagement.revision;
  room.cancelledSessions = [
    {id:event.id, startsAt:event.startsAt, cancelledAt:now, management},
    ...(room.cancelledSessions ?? []).filter(s => s.management === management && now-s.cancelledAt < 30 * 86400000 && s.id !== event.id),
  ].slice(0,100);
}
/** A connection lets the center propose classes. Only a classroom grant shares reports. */
export function canReport(room: Classroom, centerId: string) {
  return (
    room.centerManagement?.centerId === centerId &&
    managementScopes(room).includes("reporting")
  );
}
export type CenterClassroomProposal = Window & {
  proposedBranch?: {id:string;name:string};
  scopes?:CenterScope[];
  id: string;
  centerId: string;
  centerName: string;
  instructorId: string;
  instructorName: string;
  name: string;
  description: string;
  createdAt: string;
  status: "pending" | "approved" | "declined" | "withdrawn";
  decidedAt?: string;
};
export type CenterProposalView = CenterClassroomProposal & {
  connectionApproved: boolean;
  management?: Window & { expired?:boolean; scopes?:CenterScope[]; status: "active" | "revoked"; revision: string };
};
export type CenterJoinPreview = {
  id: string;
  name: string;
  instructorName: string;
  center: { id: string; name: string; disclosureVersion: 1 } | null;
};
export const CENTER_ENROLLMENT_DISCLOSURE =
  "The center can view your name, enrollment and attendance, approve enrollment requests, and manage the classroom schedule. If reporting is approved, the center can see combined results for classes with at least three graded learners. Your answers, individual grades, private messages and instructor feedback stay with your instructor.";

export function canManageCenterClassroom(
  room: Classroom,
  actor: { id: string; role?: AccountRole },
): boolean {
  return (
    actor.role === "center" &&
    room.centerManagement?.centerId === actor.id &&
    room.centerManagement.status === "active" && activeAt(room.centerManagement)
  );
}
export function hasCenterEnrollmentConsent(
  room: Classroom,
  member: ClassroomMember,
): boolean {
  return Boolean(
    room.centerManagement &&
    member.centerConsent?.centerId === room.centerManagement.centerId &&
    member.centerConsent.version === 1 &&
    Number.isFinite(Date.parse(member.centerConsent.acknowledgedAt)),
  );
}
export function centerJoinConsent(
  room: Classroom,
  input: unknown,
  at: string,
): ClassroomMember["centerConsent"] {
  if (!room.centerManagement) return undefined;
  const consent =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : null;
  if (
    consent?.centerId !== room.centerManagement.centerId ||
    consent?.version !== 1
  )
    throw new Error(
      "Review and accept the center's enrollment and attendance access before requesting to join this classroom.",
    );
  return {
    centerId: room.centerManagement.centerId,
    version: 1,
    acknowledgedAt: at,
  };
}

/** Deliberately excludes submissions, questions, files, private messages and attendance notes. */
export function managedClassroomProjection(
  room: Classroom,
  actor: { id: string; role?: AccountRole },
  revision: string,
) {
  if (!canManageCenterClassroom(room, actor))
    throw new Error("Center classroom management is not authorized.");
  const visible = (member: ClassroomMember) => ({
    id: member.id,
    name: member.name,
    joinedAt: member.joinedAt,
    acknowledgedAt: member.centerConsent!.acknowledgedAt,
  });
  const members = room.members.filter((member) =>
    hasCenterEnrollmentConsent(room, member),
  );
  const memberIds = new Set(members.map((member) => member.id));
  const scopes=managementScopes(room);
  const enrollment=scopes.includes("enrollment");
  const attendance=scopes.includes("attendance");
  return {
    branch: null as {id:string;name:string} | null,
    id: room.id,
    name: room.name,
    description: room.description,
    teacherName: room.teacherName,
    code: enrollment?room.code:"",
    scopes,
    revision,
    ownerId:room.teacherId,
    staff:(room.centerStaff??[]).map(g=>({staffId:g.staffId,scopes:g.scopes,accepted:g.accepted,branchId:g.branchId,...grantDates(g)})),
    management: {
      ...grantDates(room.centerManagement!),
      status: room.centerManagement!.status,
      instructorApprovedAt: room.centerManagement!.instructorApprovedAt,
    },
    capacity:enrollment?room.capacity??200:0,
    full: enrollment && room.members.length + offerCount(room) >= (room.capacity ?? 200),
    members: enrollment||attendance ? members.map(visible):[],
    pendingMembers: (enrollment?room.pendingMembers ?? []:[])
      .filter((member) => hasCenterEnrollmentConsent(room, member))
      .map((member) => ({
        ...visible(member),
        offeredUntil: room.book?.offers.find(
          (offer) => offer.student === member.id && offer.expires > Date.now(),
        )?.expires,
      })),
    events: (scopes.includes("schedule")?room.events ?? []:[]).map((event) => ({
      id: event.id,
      title: event.title,
      session: !!room.book?.sessions.some((s) => s.id === event.id),
      description: event.description,
      ...(event.venue?{venue:event.venue.name+' · '+event.venue.location}:{}),
      kind: event.kind,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
    })),
    attendance: (attendance?room.attendance ?? []:[])
      .filter((mark) => memberIds.has(mark.studentId))
      .map((mark) => ({
        studentId: mark.studentId,
        date: mark.date,
        status: mark.status,
        updatedAt: mark.updatedAt,
      })),
  };
}
export type ManagedClassroomView = ReturnType<
  typeof managedClassroomProjection
>;

export const dutyNames = ["schedule","attendance","enrollment"] as const;
export type Duty = typeof dutyNames[number];
export type StaffDuty = Window & {
  branchId?:string|null; placement?:string;
  staffId:string; scopes:Duty[]; id:string; accepted:boolean;
  consent:string; ownerConsent:string; management:string;
};
export type DelegatedView = Window & {
  accepted?:boolean; branch?:string;
  id:string; center:string; name:string; grantId:string; scopes:Duty[];
  classroom?: ManagedClassroomView;
};

/** Narrow an already-authorized center view. Never pass codes, instructor
 * notes, submissions or another staff member's permissions to a delegate. */
export function projectDuties(view:ManagedClassroomView,permissions:readonly Duty[],registerDate?:string):ManagedClassroomView{
  const enrollment=permissions.includes("enrollment");
  const attendance=permissions.includes("attendance");
  return {...view,scopes:permissions,ownerId:"",code:"",description:"",
    members:attendance||enrollment?view.members:[],
    pendingMembers:enrollment?view.pendingMembers:[],
    events:permissions.includes("schedule")?view.events:[],
    attendance:attendance?view.attendance.filter(m=>!registerDate||m.date===registerDate):[],
    capacity:enrollment?view.capacity:0,full:enrollment&&view.full,
    staff:[],
  };
}
