import "server-only";
import {logMark,offerCount} from "../domain/teaching";
import {activeAt, grantDates, windowFor, recordChange, endStaffDuties, reconcilePermissions, permissionEvent} from "../domain/permissions";
import {appendDecision} from "./permission-history";
import type {SiteCalendar} from "../domain/room-reservations";
import { createHash, randomUUID } from "node:crypto";
import { createClassroom, editClassroom } from "../classrooms";
import type { Classroom } from "../academy";
import {
  centerScopes,managementScopes,type CenterScope,dutyNames,projectDuties,type Duty,type DelegatedView,
  canManageCenterClassroom,
  rememberCancellation,
  hasCenterEnrollmentConsent,
  managedClassroomProjection,
  type CenterClassroomProposal,
  type CenterProposalView,
} from "../domain/center-management";
import {
  classroomEventDraft,
  upsertClassroomEvent,
} from "../domain/classroom-events";
import {
  validateAttendanceInput,
  upsertAttendance,
} from "../domain/classroom-attendance";
import { retryAtomicUpdate } from "../domain/atomic-update";
import { kvGet, kvSetNX, kvCompareAndSet, rateLimited } from "./storage";
import { resolvedAccountRole, type Account } from "./auth/accounts";
import { loggedInAccount } from "./auth/sessions";
import { ApplicationError } from "./errors";
import { hasApprovedCenterConsent, delegationConsent } from "./consent-links";
import { requireClassroomOwner } from "./classroom-access";

async function requireCurrent(actor:Account){
  const live=await loggedInAccount();
  if(!live||live.id!==actor.id||live.role!==actor.role)throw noDuty();
}
function requestedScopes(input:unknown):CenterScope[]|undefined{
  if(input===undefined)return undefined; // Existing clients approve the original full scope.
  if(!Array.isArray(input)||!input.length||input.some(s=>!centerScopes.includes(s))||new Set(input).size!==input.length)
    throw new ApplicationError("Choose one or more classroom responsibilities.",400);
  return input;
}
function authorizeAction(room:Classroom,action:unknown){
  const scope=action==="event"?"schedule":action==="capacity"?"enrollment":action;
  if(!managementScopes(room).includes(scope as CenterScope))
    throw new ApplicationError("The instructor has not authorized this classroom responsibility.",403);
}

const proposalKey = (id: string) => "center-class-proposal:v1:" + id;
const centerIndex = (id: string) => "center-class-proposals:v1:" + id;
const instructorIndex = (id: string) => "instructor-center-proposals:v1:" + id;
const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f-]{27,36}$/i.test(value);
const roomKey = (id: string) => "academy-room:" + id;

async function account(id: string) {
  const saved = await kvGet<Account>("user:" + id);
  return saved ? { ...saved, role: await resolvedAccountRole(saved) } : null;
}
function requireRole(actor: Account, role: "center" | "instructor") {
  if (actor.role !== role)
    throw new ApplicationError(
      "This workspace is not available to your account role.",
      403,
    );
}
export async function appendIndex(key: string, id: string) {
  await retryAtomicUpdate<string[], void>(
    () => kvGet<string[]>(key),
    (previous) => {
      if (previous?.includes(id)) return { result: undefined };
      if ((previous?.length ?? 0) >= 200)
        throw new ApplicationError(
          "This institutional request list has reached its limit. Existing records have been preserved.",
          400,
        );
      return { next: [...(previous ?? []), id], result: undefined };
    },
    (previous, next) =>
      previous === null
        ? kvSetNX(key, next)
        : kvCompareAndSet(key, previous, next),
  );
}
// Placement changes are written to the venue calendar, not the classroom.
// Keep even a move away and back from reviving a stale enrollment draft.
function managementRevision(room: Classroom, placement: string | undefined) {
  return createHash("sha256")
    .update(
      JSON.stringify({
        name: room.name,
        description: room.description,
        management: room.centerManagement,
        placement,
        staff: room.centerStaff ?? [],
        capacity:room.capacity??200,
        members: room.members,
        pending: room.pendingMembers ?? [],
        offers: room.book?.offers ?? [],
        events: room.events ?? [],
        attendance: room.attendance ?? [],
      }),
    )
    .digest("hex");
}
async function proposal(id: unknown): Promise<CenterClassroomProposal> {
  if (!validId(id))
    throw new ApplicationError("Choose a valid classroom proposal.", 400);
  const saved = await kvGet<CenterClassroomProposal>(proposalKey(id));
  if (!saved) throw new ApplicationError("Classroom proposal not found.", 404);
  return saved;
}
async function updateProposal(
  id: string,
  change: (current: CenterClassroomProposal) => CenterClassroomProposal,
) {
  return retryAtomicUpdate<CenterClassroomProposal, CenterClassroomProposal>(
    () => kvGet<CenterClassroomProposal>(proposalKey(id)),
    (current) => {
      if (!current)
        throw new ApplicationError("Classroom proposal not found.", 404);
      const next = change(current);
      return next === current ? { result: current } : { next, result: next };
    },
    (previous, next) =>
      previous !== null
        ? kvCompareAndSet(proposalKey(id), previous, next)
        : Promise.resolve(false),
  );
}

/** A center can propose only a new empty class; existing instructor classes are never converted. */
export async function proposeCenterClassroom(
  actor: Account,
  input: Record<string, unknown>,
) {
  requireRole(actor, "center");
  if (!validId(input.idempotencyKey) || !validId(input.instructorId))
    throw new ApplicationError(
      "Choose an instructor and retry the classroom request.",
      400,
    );
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const description =
    typeof input.description === "string" ? input.description.trim() : "";
  if (name.length < 3 || name.length > 85 || description.length > 500)
    throw new ApplicationError(
      "Enter a classroom name of 3–85 characters and a description of at most 500 characters.",
      400,
    );
  let proposedBranch:CenterClassroomProposal["proposedBranch"];
  if(input.branchId!==undefined){
    const state=await kvGet<SiteCalendar>("center-rooms:v1:"+actor.id);
    const branch=state?.branches?.find(b=>b.id===input.branchId);
    if(!branch)throw new ApplicationError("Choose a current branch.",403);
    proposedBranch={id:branch.id,name:branch.name};
  }
  const prior = await kvGet<CenterClassroomProposal>(
    proposalKey(input.idempotencyKey),
  );
  if (
    prior &&
    (prior.centerId !== actor.id ||
      prior.instructorId !== input.instructorId ||
      prior.proposedBranch?.id !== proposedBranch?.id ||
      prior.name !== name ||
      prior.description !== description)
  )
    throw new ApplicationError(
      "This request identity was already used. Start a new request.",
      409,
    );
  const teacher = await account(input.instructorId);
  if (
    teacher?.role !== "instructor" ||
    !(await hasApprovedCenterConsent(actor.id, teacher.id))
  )
    throw new ApplicationError(
      "The instructor must approve your center connection before you can propose a managed classroom.",
      403,
    );
  if (
    !prior &&
    (await rateLimited("center-class-proposal:" + actor.id, 12, 86400))
  )
    throw new ApplicationError(
      "Too many classroom requests. Try again later.",
      429,
    );
  const candidate: CenterClassroomProposal = prior ?? {
    id: input.idempotencyKey,
    centerId: actor.id,
    centerName: actor.name,
    ...(proposedBranch?{proposedBranch}:{}),
    instructorId: teacher.id,
    instructorName: teacher.name,
    name,
    description,
    createdAt: new Date().toISOString(),
    status: "pending",
  };
  // Reserve discovery indexes before committing the proposal. A failed index write
  // creates no hidden proposal; retrying the same identity repairs reservations.
  await appendIndex(centerIndex(actor.id), candidate.id);
  await appendIndex(instructorIndex(teacher.id), candidate.id);
  if (!prior && !(await kvSetNX(proposalKey(candidate.id), candidate))) {
    const winner = await proposal(candidate.id);
    if (
      winner.centerId !== actor.id ||
      winner.instructorId !== candidate.instructorId ||
      winner.proposedBranch?.id !== proposedBranch?.id ||
      winner.name !== name ||
      winner.description !== description
    )
      throw new ApplicationError(
        "This classroom request changed. Refresh before trying again.",
        409,
      );
  }
  return { proposal: await proposal(candidate.id) };
}

export async function withdrawCenterProposal(
  actor: Account,
  proposalId: unknown,
) {
  requireRole(actor, "center");
  const saved = await proposal(proposalId);
  if (saved.centerId !== actor.id)
    throw new ApplicationError("Classroom proposal not found.", 404);
  const updated = await updateProposal(saved.id, (current) => {
    if (current.status === "withdrawn") return current;
    if (current.status !== "pending")
      throw new ApplicationError(
        "Only pending proposals can be withdrawn.",
        409,
      );
    return {
      ...current,
      status: "withdrawn",
      decidedAt: new Date().toISOString(),
    };
  });
  if(saved.status==="pending")await appendDecision(permissionEvent(actor.id,"Proposal "+saved.id.slice(0,12),"Center classroom","Withdrawn","Center withdrew request"));
  return { proposal: updated };
}

/** An explicit instructor decision authorizes exactly this class and its administrative scope. */
export async function decideCenterProposal(
  actor: Account,
  input: Record<string, unknown>,
) {
  requireRole(actor, "instructor");
  const saved = await proposal(input.proposalId);
  if (saved.instructorId !== actor.id)
    throw new ApplicationError("Classroom proposal not found.", 404);
  if (input.action !== "approve" && input.action !== "decline")
    throw new ApplicationError("Choose approve or decline.", 400);
  if (
    input.action === "approve" &&
    !(await hasApprovedCenterConsent(saved.centerId, actor.id))
  )
    throw new ApplicationError(
      "An approved center connection is required before granting classroom management.",
      403,
    );
  const decision = input.action === "approve" ? "approved" : "declined";
  const accepted = await updateProposal(saved.id, (current) => {
    if (current.status === decision) return current;
    if (current.status !== "pending")
      throw new ApplicationError(
        "This classroom proposal has already been decided.",
        409,
      );
    return {
      ...current,
      status: decision,
      ...(decision==="approved"?windowFor({...input,startsAt:undefined}):{}),
      scopes:requestedScopes(input.scopes),
      decidedAt: new Date().toISOString(),
    };
  });
  if (accepted.status === "approved") {
    await createClassroom(actor, accepted.name, accepted.description, {
      id: accepted.id,
      centerManagement: {
        ...grantDates(accepted),
        scopes:accepted.scopes,
        centerId: accepted.centerId,
        centerName: accepted.centerName,
        proposalId: accepted.id,
        status: "active",
        instructorApprovedAt: accepted.decidedAt!,
        revision: randomUUID(),
      },
    });
  }
  if(saved.status==="pending" && decision==="declined")await appendDecision(permissionEvent(actor.id,"Proposal "+saved.id.slice(0,12),"Center classroom","Denied","Instructor declined request"));
  return { proposal: accepted };
}

export async function setCenterClassroomManagement(
  actor: Account,
  input: Record<string, unknown>,
) {
  requireRole(actor, "instructor");
  if (
    !validId(input.roomId) ||
    typeof input.enabled !== "boolean" ||
    typeof input.expectedRevision !== "string"
  )
    throw new ApplicationError(
      "Choose a valid classroom management preference.",
      400,
    );
  const current = await kvGet<Classroom>(roomKey(input.roomId));
  if (!current?.centerManagement || current.teacherId !== actor.id)
    throw new ApplicationError("Managed classroom not found.", 404);
  if (
    input.enabled &&
    !(await hasApprovedCenterConsent(
      current.centerManagement.centerId,
      actor.id,
    ))
  )
    throw new ApplicationError(
      "Restore an approved center connection before enabling management.",
      403,
    );
  const revision = randomUUID();
  const scopes=requestedScopes(input.scopes);
  const status = input.enabled ? "active" : "revoked";
  await editClassroom(current.id, (room) => {
    requireClassroomOwner(room, actor);
    if (
      !room.centerManagement ||
      room.centerManagement.revision !== input.expectedRevision
    )
      throw new ApplicationError(
        "Classroom management changed. Refresh and review the current permission.",
        409,
      );
    reconcilePermissions(room);
    const previous=room.centerManagement;
    if(input.enabled&&previous.status==="active"&&!activeAt(previous)&&input.renewExpired!==true)
      throw new ApplicationError("Classroom authority expired. Reload to approve a new grant.",409);
    const dates=input.enabled?windowFor({...input,startsAt:undefined}):grantDates(previous);
    endStaffDuties(room,actor.id,"Classroom authority changed");
    recordChange(room,actor.id,input.enabled?revision:previous.revision,"Center management",input.enabled?(previous.status==="active"?"Modified":"Approved"):"Revoked","Instructor updated classroom authority");
    const granted=scopes??room.centerManagement.scopes;
    if(!input.enabled || (granted && !granted.includes("schedule")))
      for(const event of room.events??[]) if(Date.parse(event.endsAt??event.startsAt)>Date.now()) delete event.venue;
    room.centerManagement = { ...room.centerManagement, ...dates, expiredAt:undefined,remindedAt:undefined,reviewVersion:undefined, scopes:granted, status, revision };
    return { changed: true, result: undefined };
  },async room=>{
    await requireCurrent(actor);
    if(input.enabled&&(!await hasApprovedCenterConsent(room.centerManagement!.centerId,actor.id)||
      (room.centerManagement?.status==="active"&&!activeAt(room.centerManagement)&&input.renewExpired!==true)))throw noDuty();
  });
  return { status, revision };
}

export async function listCenterProposals(actor: Account) {
  if (actor.role !== "center" && actor.role !== "instructor")
    throw new ApplicationError(
      "Institutional classroom access is not available to this account.",
      403,
    );
  const ids =
    (await kvGet<string[]>(
      actor.role === "center"
        ? centerIndex(actor.id)
        : instructorIndex(actor.id),
    )) ?? [];
  const approvals = new Map<string, Promise<boolean>>();
  const proposals = await Promise.all(
    ids.map(async (id) => {
      const saved = await kvGet<CenterClassroomProposal>(proposalKey(id));
      if (
        !saved ||
        (actor.role === "center"
          ? saved.centerId !== actor.id
          : saved.instructorId !== actor.id)
      )
        return null;
      const pair = saved.centerId + ":" + saved.instructorId;
      if (!approvals.has(pair))
        approvals.set(
          pair,
          hasApprovedCenterConsent(saved.centerId, saved.instructorId),
        );
      const connectionApproved = await approvals.get(pair)!;
      const room =
        saved.status === "approved"
          ? await kvGet<Classroom>(roomKey(saved.id))
          : null;
      const management =
        room?.centerManagement?.proposalId === saved.id
          ? {
              ...grantDates(room.centerManagement),
              expired:room.centerManagement.status==="active"&&!activeAt(room.centerManagement),
              scopes:room.centerManagement.scopes,
              status: activeAt(room.centerManagement)?room.centerManagement.status:"revoked" as const,
              revision: room.centerManagement.revision,
            }
          : undefined;
      return {
        ...saved,
        connectionApproved,
        ...(management ? { management } : {}),
      } satisfies CenterProposalView;
    }),
  );
  return {
    proposals: proposals
      .flatMap((item) => (item ? [item] : []))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}

export async function authorizedManagedRoom(actor: Account, id: unknown) {
  requireRole(actor, "center");
  if (!validId(id))
    throw new ApplicationError("Choose a valid classroom.", 400);
  const room = await kvGet<Classroom>(roomKey(id));
  if (!room || !canManageCenterClassroom(room, actor))
    throw new ApplicationError(
      "Center management is not active for this classroom.",
      403,
    );
  if (!(await hasApprovedCenterConsent(actor.id, room.teacherId)))
    throw new ApplicationError(
      "The instructor's center connection is no longer approved.",
      403,
    );
  const latest = await kvGet<Classroom>(roomKey(id));
  if (
    !latest ||
    !canManageCenterClassroom(latest, actor) ||
    latest.teacherId !== room.teacherId
  )
    throw new ApplicationError(
      "Classroom management changed. Refresh before continuing.",
      403,
    );
  return latest;
}
export async function placementFor(centerId:string,roomId:string){
  const calendar=await kvGet<SiteCalendar>("center-rooms:v1:"+centerId);
  const branch=calendar?.branches?.find(b=>b.classIds.includes(roomId));
  return {branch:branch?{id:branch.id,name:branch.name}:null,placement:calendar?.placements?.[roomId]};
}
export async function getManagedClassroom(actor: Account, id: unknown) {
  const room = await authorizedManagedRoom(actor, id);
  const {branch,placement}=await placementFor(actor.id,room.id);
  const classroom=managedClassroomProjection(room,actor,managementRevision(room,placement));
  classroom.branch=branch;
  classroom.staff=classroom.staff.filter(g=>{
    const saved=room.centerStaff?.find(s=>s.staffId===g.staffId);
    return saved?.placement===placement && (g.branchId??null)===(branch?.id??null);
  });
  return {classroom,serverTime:Date.now()};
}

export async function mutateManagedClassroom(
  actor: Account,
  id: unknown,
  input: Record<string, unknown>,
  delegate?: Account,
) {
  const authorized = await authorizedManagedRoom(actor, id);
  if (typeof input.expectedRevision !== "string")
    throw new ApplicationError(
      "Load the current classroom before making changes.",
      428,
    );
  if (!/^[a-f0-9]{64}$/.test(input.expectedRevision))
    throw new ApplicationError("Invalid classroom revision.", 400);
  if(delegate)await checkedDuty(authorized,delegate,input);
  if(input.action==="staff") {
    const staffId=input.staffId;
    if(!validId(staffId)||staffId===authorized.teacherId)throw new ApplicationError("Select another connected instructor.");
    if(!Array.isArray(input.scopes)||input.scopes.some(s=>!dutyNames.includes(s)))throw new ApplicationError("Choose valid staff permissions.");
    const scopes=[...new Set<Duty>(input.scopes)];
    if(scopes.some(s=>!managementScopes(authorized).includes(s))) throw noDuty();
    const {branch,placement}=await placementFor(actor.id,authorized.id);
    const branchId=branch?.id??null;
    if(scopes.length && (input.branchId??null)!==branchId)throw new ApplicationError("Classroom branch changed. Reload first.",409);
    const dates=scopes.length?windowFor(input,Date.now(),authorized.centerManagement?.expiresAt):{};
    if(scopes.length){
      if(!await delegationConsent(actor.id,staffId))throw new ApplicationError("An approved center connection is required.",403);
      await appendIndex(dutyKey(staffId),authorized.id);
    }
    const grantId=randomUUID();
    await editClassroom(authorized.id,async room=>{
      if(!canManageCenterClassroom(room,actor)||managementRevision(room,placement)!==input.expectedRevision)
        throw new ApplicationError("Classroom permissions changed. Reload first.",409);
      reconcilePermissions(room);
      const prior=room.centerStaff?.find(g=>g.staffId===staffId);
      if(!prior&&!scopes.length)throw noDuty();
      if(prior)recordChange(room,actor.id,prior.id,"Staff duties",scopes.length?"Modified":prior.accepted?"Revoked":"Withdrawn",scopes.length?"Replacement requires acceptance":"Center removed duties");
      room.centerStaff=(room.centerStaff??[]).filter(g=>g.staffId!==staffId);
      if(scopes.length){
        const [consent,ownerConsent]=await Promise.all([delegationConsent(actor.id,staffId),delegationConsent(actor.id,room.teacherId)]);
        if(!consent||!ownerConsent)throw new ApplicationError("The center connection is no longer active.",403);
        if(room.centerStaff.length>=20)throw new ApplicationError("This classroom already has 20 staff members.");
        recordChange(room,actor.id,grantId,"Staff duties","Pending","Center invitation for "+scopes.join(", "));
        room.centerStaff.push({staffId,scopes,...dates,branchId,placement,id:grantId,consent,ownerConsent,management:room.centerManagement!.revision,accepted:false});
      }
      return {changed:true,result:true};
    },async room=>{
      await requireCurrent(actor);
      const [site,ownerCurrent,staffCurrent]=await Promise.all([placementFor(actor.id,room.id),delegationConsent(actor.id,room.teacherId),scopes.length?delegationConsent(actor.id,staffId):true]);
      if(!ownerCurrent||!staffCurrent)throw noDuty();
      if(!canManageCenterClassroom(room,actor)||site.placement!==placement||site.branch?.id!==branch?.id||
        (dates.expiresAt!==undefined&&dates.expiresAt<=Date.now()))throw noDuty();
    });
    return getManagedClassroom(actor,id);
  }
  if (!["enrollment", "event", "attendance","capacity"].includes(String(input.action)))
    throw new ApplicationError("Unsupported classroom management action.", 400);
  const {placement} = await placementFor(actor.id, authorized.id);
  const now = new Date().toISOString();
  authorizeAction(authorized,input.action);
  const eventAction = input.eventAction;
  if (
    input.action === "event" &&
    !["create", "update", "delete"].includes(String(eventAction))
  )
    throw new ApplicationError("Choose a valid schedule action.", 400);
  let eventDraft: ReturnType<typeof classroomEventDraft> | null = null;
  try {
    if (input.action === "event" && eventAction !== "delete")
      eventDraft = classroomEventDraft(input);
  } catch (error) {
    throw new ApplicationError((error as Error).message, 400);
  }
  const eventId =
    input.action === "event" && eventAction === "create"
      ? randomUUID()
      : input.eventId;
  if (input.action === "event" && !validId(eventId))
    throw new ApplicationError("Choose a valid schedule event.", 400);
  let attendance: ReturnType<typeof validateAttendanceInput> | null = null;
  try {
    if (input.action === "attendance")
      attendance = validateAttendanceInput({ ...input, note: "" });
  } catch (error) {
    throw new ApplicationError((error as Error).message, 400);
  }
  await editClassroom(authorized.id, async (room) => {
    authorizeAction(room,input.action);
    if(!(await hasApprovedCenterConsent(actor.id,room.teacherId)))throw noDuty();
    if(delegate)await checkedDuty(room,delegate,input);
    // This check runs inside every fresh-room CAS attempt, including after a concurrent revocation.
    if (!canManageCenterClassroom(room, actor))
      throw new ApplicationError("Classroom management has been revoked.", 403);
    if (managementRevision(room,placement) !== input.expectedRevision)
      throw new ApplicationError(
        "Classroom records changed. Refresh before saving to preserve the latest work.",
        409,
      );
    if(input.action==="capacity"){
      const capacity=input.capacity;
      if(typeof capacity!=="number"||!Number.isInteger(capacity)||capacity<1||capacity>200||capacity<room.members.length+offerCount(room))
        throw new ApplicationError("Choose 1–200 seats without displacing enrolled learners or active seat offers.",400);
      room.capacity=capacity;
    } else if (input.action === "enrollment") {
      if (
        !validId(input.studentId) ||
        (input.decision !== "approve" && input.decision !== "reject")
      )
        throw new ApplicationError(
          "Choose a valid enrollment request and decision.",
          400,
        );
      const pending = room.pendingMembers ?? [];
      const member = pending.find((item) => item.id === input.studentId);
      if (!member || !hasCenterEnrollmentConsent(room, member))
        throw new ApplicationError(
          "This student has not acknowledged the center's enrollment access.",
          409,
        );
      if (input.decision === "approve") {
        if (room.members.length+offerCount(room,member.id) >= (room.capacity??200))
          throw new ApplicationError("Classroom enrollment is full. The request remains on the waiting list.", 400);
        if (!room.members.some((item) => item.id === member.id))
          room.members.push(member);
      }
      room.pendingMembers = pending.filter((item) => item.id !== member.id);
    } else if (input.action === "event") {
      const events = room.events ?? [];
      const previous = events.find((event) => event.id === eventId);
      if (room.book?.sessions.some((session) => session.id === eventId))
        throw new ApplicationError("Use the lesson tools to change sessions and notify learners.", 409);
      if (eventDraft?.endsAt && events.some((event) =>
        event.id !== eventId && event.endsAt &&
        Date.parse(event.startsAt) < Date.parse(eventDraft!.endsAt!) &&
        Date.parse(event.endsAt) > Date.parse(eventDraft!.startsAt)
      ))
        throw new ApplicationError("Schedule conflict. Choose a different time.", 409);
      if (previous?.venue && Date.parse(previous.endsAt??"")>Date.now())
        throw new ApplicationError("Cancel the linked room reservation first.",409);
      if (eventAction !== "create" && !previous)
        throw new ApplicationError("Calendar event not found.", 404);
      if (eventAction === "delete" && previous) rememberCancellation(room,previous);
      room.events =
        eventAction === "delete"
          ? events.filter((event) => event.id !== eventId)
          : upsertClassroomEvent(events, {
              id: eventId as string,
              ...eventDraft!,
              createdAt: previous?.createdAt ?? now,
              createdBy: previous?.createdBy ?? (delegate??actor).name.slice(0, 60),
            });
    } else if (attendance) {
      const member = room.members.find(
        (item) => item.id === attendance.studentId,
      );
      if (!member || !hasCenterEnrollmentConsent(room, member))
        throw new ApplicationError(
          "Only acknowledged, approved students can have center attendance recorded.",
          403,
        );
      const previous = room.attendance ?? [];
      const prior = previous.find(
        (mark) => mark.studentId === member.id && mark.date === attendance.date,
      );
      if(attendance.status!=="clear"||!prior?.note) logMark(room,(delegate??actor).id,attendance.studentId,attendance.date,attendance.status,input.reason,input.expected);
      if (attendance.status === "clear") {
        // Instructor notes cannot be deleted by a center that cannot inspect them.
        if (prior?.note)
          throw new ApplicationError(
            "Ask the instructor to clear this attendance record; it contains an instructor note.",
            409,
          );
        room.attendance = upsertAttendance(previous, {
          ...attendance,
          status: "clear",
        });
      } else
        room.attendance = upsertAttendance(previous, {
          ...attendance,
          status: attendance.status,
          note: prior?.note ?? "",
          updatedAt: now,
        });
    }
    return { changed: true, result: undefined };
  },async room=>{
    await requireCurrent(delegate??actor);
    if(delegate)await checkedDuty(room,delegate,input);
    else if(!await hasApprovedCenterConsent(actor.id,room.teacherId))throw noDuty();
    if ((await placementFor(actor.id, room.id)).placement !== placement)
      throw new ApplicationError("Classroom branch changed. Reload first.", 409);
    if(!canManageCenterClassroom(room,actor))throw noDuty();
  });
  // Check the current connection and per-class grant again before disclosing the updated roster.
  if(delegate){
    const latest=await authorizedManagedRoom(actor,authorized.id);
    const duty=await checkedDuty(latest,delegate,input);
    return {classroom:projectDuties(managedClassroomProjection(latest,actor,managementRevision(latest,duty.placement)),duty.scopes,registerDay(duty))};
  }
  return getManagedClassroom(actor, authorized.id);
}

const dutyKey=(id:string)=>"classroom-duties:v1:"+id;
const registerDay=(grant:{expiresAt?:number})=>grant.expiresAt===undefined?undefined:new Date().toISOString().slice(0,10);
const noDuty=()=>new ApplicationError("No active staff permission for this task.",403);
export async function checkedDuty(room:Classroom,staff:Account,input?:Record<string,unknown>){
  const mgmt=room.centerManagement;
  const grant=room.centerStaff?.find(g=>g.staffId===staff.id);
  if(staff.role!=="instructor"||!mgmt||mgmt.status!=="active"||!grant||grant.management!==mgmt.revision)throw noDuty();
  if(grant.scopes.some(s=>!managementScopes(room).includes(s)))throw noDuty();
  if(grant.expiresAt!==undefined && !(grant.expiresAt>Date.now()))throw noDuty();
  if(input){
    const scope=dutyNames.find(d=>(d==="schedule"?"event":d)===input.action);
    if(scope==="attendance"&&registerDay(grant)&&input.date!==registerDay(grant))throw noDuty();
    if(!activeAt(grant)||!scope||!grant.accepted||grant.id!==input.grantId||!grant.scopes.includes(scope))throw noDuty();
  }
  const [consent,ownerConsent,site]=await Promise.all([delegationConsent(mgmt.centerId,staff.id),delegationConsent(mgmt.centerId,room.teacherId),placementFor(mgmt.centerId,room.id)]);
  if(!activeAt(mgmt)||site.placement!==grant.placement||(grant.branchId??null)!==(site.branch?.id??null))throw noDuty();
  if(grant.expiresAt!==undefined && !(grant.expiresAt>Date.now()))throw noDuty();
  if(grant.consent!==consent||grant.ownerConsent!==ownerConsent)throw noDuty();
  return grant;
}
export async function staffClassrooms(staff:Account, input?:Record<string,unknown>){
  requireRole(staff,"instructor");
  const ids=await kvGet<string[]>(dutyKey(staff.id))??[];
  if(input){
    const id=input.roomId;
    if(!validId(id)||!ids.includes(id))throw noDuty();
    if(input.action==="accept-duty"||input.action==="decline-duty"){
      await editClassroom(id,async room=>{
        const grant=await checkedDuty(room,staff);
        if(input.grantId!==grant.id)throw noDuty();
        if(input.action==="accept-duty" && grant.accepted)throw noDuty();
        recordChange(room,staff.id,grant.id,"Staff duties",input.action==="accept-duty"?"Approved":grant.accepted?"Withdrawn":"Denied","Staff decision");
        if(input.action==="accept-duty")grant.accepted=true;
        else room.centerStaff=room.centerStaff?.filter(g=>g.id!==grant.id);
        return {changed:true,result:true};
      },async room=>{await requireCurrent(staff);await checkedDuty(room,staff)});
    }else{
      const room=await kvGet<Classroom>(roomKey(id));
      if(!room)throw noDuty();
      await checkedDuty(room,staff,input);
      const center=await account(room.centerManagement!.centerId);
      if(center?.role!=="center")throw noDuty();
      await mutateManagedClassroom(center,id,input,staff);
    }
  }
  const output=await Promise.all(ids.map(async id=>{
    try{
      const room=await kvGet<Classroom>(roomKey(id));
      if(!room)return null;
      const site=await placementFor(room.centerManagement?.centerId??"",room.id);
      const grant=await checkedDuty(room,staff);
      const center=room.centerManagement!;
      const actor={id:center.centerId,role:"center" as const};
      return {...grantDates(grant),accepted:grant.accepted,branch:site.branch?.name,id,name:room.name,center:center.centerName,grantId:grant.id,scopes:grant.scopes,expiresAt:grant.expiresAt,
        ...(grant.accepted&&activeAt(grant)?{classroom:projectDuties(managedClassroomProjection(room,actor,managementRevision(room,grant.placement)),grant.scopes,registerDay(grant))}:{})
      } satisfies DelegatedView;
    }catch(error){if(error instanceof ApplicationError&&error.status===403)return null;throw error;}
  }));
  const serverTime=Date.now();
  return {serverTime,duties:output.filter(d=>d&&(!d.expiresAt||d.expiresAt>serverTime))};
}
