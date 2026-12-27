import "server-only";
import { saveWithCalendarCheck } from "./server/instructor-calendar";
import {selection,delivery} from "./server/activity-delivery";
import {assignedQuestionIds,eligible,forLearner,logMark,offerCount,checkOpen} from "./domain/teaching";
import {recordChange,reconcilePermissions,endStaffDuties} from "./domain/permissions";
import {hasApprovedCenterConsent} from "./server/consent-links";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { kvGet, kvSet, kvSetNX, kvDel, type Account } from "./cloud";
import { kvCompareAndSet } from "./server/storage";
import { AtomicConflictError, retryAtomicUpdate } from "./domain/atomic-update";
import { accountBucket, ACCOUNT_INDEX_BUCKETS } from "./domain/account-directory";
import { activeQuestions, questions } from "./questions";
import { assertQuestionSafety, catalogExclusions } from "./server/catalog-review";
import { gradeClassroomAnswer } from "./domain/classroom-grading";
import {
  classLeaderboard,
  sanitizeAssignment,
  publicClassQuestion,
  type Classroom,
  type ClassAssignment,
  type ClassQuestion,
  type ClassroomSubmission,
  type Difficulty,
  type AssignmentKind,
  type CenterClassroomManagement,
} from "./academy";
import { canCreateClassroom, canJoinClassroom } from "./roles";
import {
  classroomRole,
  classroomMembershipStatus,
  requireClassroomOwner,
} from "./server/classroom-access";
import { operationId } from "./server/operation-id";
import { ApplicationError } from "./server/errors";
import {
  managementScopes,centerJoinConsent,
  rememberCancellation,
  hasCenterEnrollmentConsent,
  type CenterJoinPreview,
} from "./domain/center-management";
import { validateTeacherFeedback } from "./domain/teacher-feedback";
import { announcementDraft, orderedAnnouncements, pinAnnouncement, publishAnnouncement, type ClassroomAnnouncement } from "./domain/classroom-announcements";
import { classroomEventDraft, upsertClassroomEvent, type ClassroomEvent } from "./domain/classroom-events";
import {validateAttendanceInput,upsertAttendance,type AttendanceMark} from "./domain/classroom-attendance";
import {validateRubric,sameRubricContent} from "./domain/teacher-rubric";
import { assertCompleteClassroomQuestionSet, patchClassroomAnswerDraft, validateClassroomDraftAnswer, type ClassroomAnswerDraft } from "./domain/classroom-answer-drafts";
import { publishedBankSnapshots } from "./server/teacher-bank";
import { distinctQuestionChoices, questionMatchesActivity } from "./domain/classroom-question-selection";
import {
  learnerDeadline,
  classroomAttemptTimedOut,
  classroomSubmissionWindowClosed,
  classroomTimedAnswers,
} from "./domain/classroom-attempt-timing";

const indexKey = (uid: string) => `academy-index:${uid}`;
const adminClassroomIndexKey = (bucket: string) => `academy-admin-directory:v1:${bucket}`;
type AdminClassroomRef = { id: string; teacherId: string; createdAt: string };
const roomKey = (id: string) => `academy-room:${id}`;
const attemptKey = (room: string, assignment: string, uid: string) =>
  `academy-attempt:${room}:${assignment}:${uid}`;
const draftKey = (room: string, assignment: string, uid: string) =>
  `academy-draft:${room}:${assignment}:${uid}`;
const clean = (x: unknown, max = 120) =>
  String(x ?? "")
    .trim()
    .slice(0, max);
export const allowedRole = classroomRole;

/** All updates to a room use provider-atomic CAS, preserving unrelated writes. */
export async function editClassroom<T>(
  id: string,
  change: (room: Classroom) => { result: T; changed: boolean } | Promise<{ result: T; changed: boolean }>,
  beforeCommit?: (room: Classroom) => void | Promise<void>,
): Promise<T> {
  try {
    return await retryAtomicUpdate(
      () => kvGet<Classroom>(roomKey(id)),
      async (room) => {
        if (!room) throw new ApplicationError("Classroom not found.", 404);
        const edit = await change(room);
        if(edit.changed && room.events?.some(e=>e.venue&&Date.parse(e.endsAt??"")>Date.now()&&e.venue.capacity<room.members.length)){
          if(room.centerManagement && await hasApprovedCenterConsent(room.centerManagement.centerId,room.teacherId))
            throw new ApplicationError("A reserved room is full. Move the session to a larger room first.",409);
          for(const event of room.events) delete event.venue;
        }
        return { result: edit.result, ...(edit.changed ? { next: room } : {}) };
      },
      async (previous, next) => {
        if (!previous) throw new ApplicationError("Classroom not found.", 404);
        return saveWithCalendarCheck(previous, next, async () => {
          if (beforeCommit) await beforeCommit(previous);
          return kvCompareAndSet(roomKey(id), previous, next);
        });
      },
    );
  } catch (error) {
    if (error instanceof AtomicConflictError)
      throw new ApplicationError(error.message, 409);
    throw error;
  }
}
/** Serialize this owner's follow-up publications across rooms, including
 * overlapping rosters. The lease uses no student data and expires on failure.
 * Never consult another instructor's classes or an individual practice log. */
export async function publishClassroomFollowUp(
  id: string,
  owner: Account,
  change: (room: Classroom, used: Set<string>) => { result: string; changed: boolean },
) {
  const key = "follow-up-publisher:" + owner.id;
  const token = randomUUID();
  for (let attempt = 0; attempt < 30; attempt++) {
    const start = Date.now();
    const previous = await kvGet<string>(key);
    const acquired = previous === null
      ? await kvSetNX(key, token, 90)
      : previous === "free" && await kvCompareAndSet(key, previous, token, 90);
    if (!acquired) {
      await new Promise(resolve => setTimeout(resolve, 100));
      continue;
    }
    try {
      const ids = (await kvGet<string[]>(indexKey(owner.id))) ?? [];
      const others = await Promise.all(ids.filter(roomId => roomId !== id).map(async roomId => {
        const other = await kvGet<Classroom>(roomKey(roomId));
        if (!other || other.teacherId !== owner.id) return null;
        return {
          members: other.members.map(m => m.id),
          questions: other.assignments.flatMap(assignedQuestionIds),
        };
      }));
      return await editClassroom(id, current => {
        requireClassroomOwner(current, owner);
        if (Date.now() - start > 60000)
          throw new ApplicationError("Classroom review timed out. Try again.", 409);
        const roster = new Set(current.members.map(m => m.id));
        const used = new Set(current.assignments.flatMap(assignedQuestionIds));
        for (const other of others) {
          if (!other?.members.some(member => roster.has(member))) continue;
          for (const question of other.questions) used.add(question);
        }
        return change(current, used);
      });
    } finally {
      // A failed cleanup can only delay another publication until expiry.
      await kvCompareAndSet(key, token, "free", 1).catch(() => false);
    }
  }
  throw new ApplicationError("Another follow-up is being published. Refresh and retry.", 409);
}

async function indexClassroomForAdmin(room: Classroom) {
  const key = adminClassroomIndexKey(accountBucket(room.id));
  const entry: AdminClassroomRef = {
    id: room.id,
    teacherId: room.teacherId,
    createdAt: room.createdAt,
  };
  await retryAtomicUpdate<AdminClassroomRef[], null>(
    () => kvGet<AdminClassroomRef[]>(key),
    (current) => current?.some((item) => item.id === room.id)
      ? { result: null }
      : { next: [...(current ?? []), entry].slice(-500), result: null },
    (previous, next) => previous === null
      ? kvSetNX(key, next)
      : kvCompareAndSet(key, previous, next),
  );
}

/** Admin overview only: classroom metadata and aggregate counts, never student records. */
function relationshipSnapshot(room:Classroom) {
  const references=new Map<string,{reference:string;approved:number;pending:number}>();
  for(const [status,list] of [["approved",room.members],["pending",room.pendingMembers??[]]] as const){
    for(const member of list){
      const ref=references.get(member.id)??{reference:createHash("sha256").update(room.id+":"+member.id).digest("hex").slice(0,16),approved:0,pending:0};
      ref[status]++;
      references.set(member.id,ref);
    }
  }
  const revision=createHash("sha256").update(JSON.stringify([room.teacherId,room.members,room.pendingMembers,room.centerManagement,room.centerStaff,room.resolutions])).digest("hex");
  return {references,revision};
}

export async function resolveClassroomRelationship(actor:Account,input:Record<string,unknown>) {
  const {id,expected,action,reason,reference}=input;
  if(actor.role!=="admin"||input.confirmed!==true)throw new ApplicationError("Administrator confirmation required.",403);
  if(typeof id!=="string"||!/^[a-f0-9-]{36}$/i.test(id)||typeof reason!=="string"||reason.trim().length<8||reason.length>240||
    !["remove","deduplicate","revoke","uphold"].includes(String(action)))throw new ApplicationError("Review the resolution and provide a reason.",400);
  return editClassroom(id,room=>{
    const {revision,references}=relationshipSnapshot(room);
    if(expected!==revision)throw new ApplicationError("Relationships changed. Refresh before resolving.",409);
    if(actor.id===room.teacherId||actor.id===room.centerManagement?.centerId||references.has(actor.id))
      throw new ApplicationError("Independent review required.",403);
    const match=[...references].find(([,v])=>v.reference===reference);
    if(action==="revoke"){
      if(reference)throw new ApplicationError("Choose center management for this decision.",400);
      if(room.centerManagement?.status!=="active")throw new ApplicationError("Management is inactive.",409);
      reconcilePermissions(room);
      recordChange(room,actor.id,room.centerManagement.revision,"Center management","Revoked",reason.trim());
      room.centerManagement={...room.centerManagement,status:"revoked",revision:randomUUID()};
      endStaffDuties(room,actor.id,"Management revoked");
      for(const event of room.events??[])if(Date.parse(event.endsAt??event.startsAt)>Date.now())delete event.venue;
    }else if(action==="remove"||action==="deduplicate"){
      if(!match)throw new ApplicationError("Select the enrollment under review.",400);
      const [student,{approved,pending}]=match;
      if(action==="deduplicate" && approved+pending<2)throw new ApplicationError("No duplicate enrollment.",409);
      // Never promote a waiting learner or transfer consent across members.
      let kept=false;
      const retain=(m:Classroom["members"][number])=>{
        if(m.id!==student)return true;
        if(action==="remove"||kept)return false;
        kept=true;return true;
      };
      room.members=room.members.filter(retain);
      room.pendingMembers=room.pendingMembers?.filter(retain);
    }else if(action!=="uphold"||(!match&&!room.centerManagement))throw new ApplicationError("Select a relationship.",400);
    if(action!=="revoke")recordChange(room,actor.id,match?.[1].reference??room.centerManagement!.revision,
      "Relationship "+action,action==="remove"?"Revoked":action==="uphold"?"Retained":"Modified",reason.trim());
    const decision={at:new Date().toISOString(),by:actor.id,action,reason,reference:action==="revoke"?undefined:match?.[1].reference} as import("./academy").RelationshipDecision;
    room.resolutions=[...(room.resolutions??[]),decision];
    return {changed:true,result:decision};
  });
}

export async function listAdminClassrooms(page: number, limit = 10) {
  const shards = await Promise.all(
    ACCOUNT_INDEX_BUCKETS.map((bucket) =>
      kvGet<AdminClassroomRef[]>(adminClassroomIndexKey(bucket)),
    ),
  );
  const refs = shards.flatMap((shard) => shard ?? [])
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
  const selected = refs.slice(page * limit, (page + 1) * limit);
  const rows = await Promise.all(selected.map(async (ref) => {
    const [room, teacher] = await Promise.all([
      kvGet<Classroom>(roomKey(ref.id)),
      kvGet<Account>("user:" + ref.teacherId),
    ]);
    if (!room) return null;
    const {references,revision}=relationshipSnapshot(room);
    const management=room.centerManagement;
    const connected=management && await hasApprovedCenterConsent(management.centerId,room.teacherId);
    return {
      revision,relationships:[...references.values()],resolutions:room.resolutions??[],
      management:management?{center:management.centerName,status:connected?management.status:"disconnected",
        scopes:connected?managementScopes(room):[]}:undefined,
      id: room.id,
      name: room.name,
      instructorName: room.teacherName,
      instructorEmail: teacher?.email ?? null,
      createdAt: room.createdAt,
      approvedStudents: room.members.length,
      pendingEnrollments: room.pendingMembers?.length ?? 0,
      activities: room.assignments.length,
      submissionCount: room.submissions.length,
    };
  }));
  return {
    classrooms: rows.filter((row) => row !== null),
    page,
    limit,
    hasMore: refs.length > (page + 1) * limit,
    totalIndexed: refs.length,
    note: "Only indexed classrooms are shown. Existing classrooms are added when their instructor next opens the classroom workspace. Student identities, grades, answers, files, and private messages are excluded.",
  };
}

export async function userClassrooms(user: Account) {
  const ids = (await kvGet<string[]>(indexKey(user.id))) ?? [];
  const rooms = await Promise.all(
    ids.slice(0, 40).map((id) => kvGet<Classroom>(roomKey(id))),
  );
  if (user.role === "instructor") {
    await Promise.all(
      rooms
        .filter(
          (room): room is Classroom => !!room && room.teacherId === user.id,
        )
        .map((room) =>
          indexClassroomForAdmin(room).catch((error) => {
            console.warn("Admin classroom indexing skipped:", error);
          }),
        ),
    );
  }
  return rooms.flatMap((room) => {
    if (!room) return [];
    const status = classroomMembershipStatus(room, user);
    if (!status) return [];
    const owner = allowedRole(room, user) === "teacher";
    return [
      {
        id: room.id,
        name: room.name,
        description: room.description,
        code: owner ? room.code : null,
        teacherName: room.teacherName,
        ...(user.role === "student" ? {
          // Group a student's classrooms without disclosing the instructor's account ID.
          instructorGroup: createHash("sha256")
            .update(JSON.stringify([user.id, room.teacherId]))
            .digest("hex"),
        } : {}),
        center: room.centerManagement
          ? {
              id: room.centerManagement.centerId,
              name: room.centerManagement.centerName,
            }
          : null,
        role: owner ? "teacher" : "student",
        status,
        students: status === "approved" ? room.members.length : 0,
        assignments: status === "approved" ? room.assignments.filter(a=>owner||eligible(a,user.id)).length : 0,
        pendingRequests: owner ? (room.pendingMembers?.length ?? 0) : 0,
        completed:
          status === "approved"
            ? room.submissions.filter(
                (submission) => submission.studentId === user.id,
              ).length
            : 0,
      },
    ];
  });
}
async function addIndex(userId: string, id: string) {
  try {
    await retryAtomicUpdate(
      () => kvGet<string[]>(indexKey(userId)),
      (current) => {
        if (current?.includes(id)) return { result: null };
        if ((current?.length ?? 0) >= 40)
          throw new ApplicationError(
            "This account has reached its 40-classroom limit. Existing classrooms have been preserved.",
            400,
          );
        return { next: [...(current ?? []), id], result: null };
      },
      (current, next) =>
        current === null
          ? kvSetNX(indexKey(userId), next)
          : kvCompareAndSet(indexKey(userId), current, next),
    );
  } catch (error) {
    if (error instanceof AtomicConflictError)
      throw new ApplicationError(error.message, 409);
    throw error;
  }
}
export async function createClassroom(
  user: Account,
  name: string,
  description: string,
  context?: { id: string; centerManagement: CenterClassroomManagement },
  individual = false,
  operation?: unknown,
) {
  if (!canCreateClassroom(user.role))
    throw Error("Only instructor accounts can create classrooms.");
  if (name.length < 3 || name.length > 85)
    throw Error("Classroom name must be 3–85 characters.");
  const id = context?.id ?? operationId("class:"+user.id,operation);
  const replay = (existing:Classroom|null) => {
    if(!existing || !operation || context) return false;
    if(existing.teacherId !== user.id || existing.centerManagement || existing.name !== name ||
      existing.description !== description.slice(0,500) || Boolean(existing.capacity)!==individual)
      throw new ApplicationError("This draft was already submitted. Check your classrooms.",409);
    return true;
  };
  if(operation && !context) {
    const previous=await kvGet<Classroom>(roomKey(id));
    if(previous && replay(previous)) return previous;
  }
  if (context) {
    if (!/^[a-f\d-]{36}$/i.test(id))
      throw new ApplicationError("Invalid classroom proposal.", 400);
    const prior = await kvGet<Classroom>(roomKey(id));
    if (prior) {
      if (
        prior.teacherId !== user.id ||
        prior.centerManagement?.proposalId !==
          context.centerManagement.proposalId ||
        prior.centerManagement.centerId !== context.centerManagement.centerId
      )
        throw new ApplicationError(
          "This classroom identity is already in use.",
          409,
        );
      await addIndex(user.id, id);
      return prior;
    }
  }
  // Reserve an index slot before creation so simultaneous requests cannot commit
  // an undiscoverable classroom after the account's final slot is consumed.
  // Stable proposal identities also repair interrupted institutional creation.
  await addIndex(user.id, id);
  let code = "";
  let reserved = false;
  for (let i = 0; i < 8; i++) {
    code = randomBytes(5).toString("hex").toUpperCase();
    if (await kvSetNX("academy-code:" + code, id)) {
      reserved = true;
      break;
    }
  }
  if (!reserved) throw Error("Could not generate classroom code. Try again.");
  const room: Classroom = {
    id,
    name,
    description: description.slice(0, 500),
    ...(individual ? {capacity: 1} : {}),
    teacherId: user.id,
    teacherName: user.name,
    code,
    createdAt: new Date().toISOString(),
    members: [],
    pendingMembers: [],
    files: [],
    announcements: [],
    events: [],
    attendance: [],
    assignments: [],
    submissions: [],
    ...(context ? { centerManagement: context.centerManagement } : {}),
  };
  if (context) recordChange(room,user.id,context.centerManagement.revision,"Center management","Approved","Classroom proposal approved");
  if (!(await kvSetNX(roomKey(id), room))) {
    try {
      await kvDel("academy-code:" + code);
    } catch {}
    const existing = await kvGet<Classroom>(roomKey(id));
    if(existing && replay(existing)) return existing;
    if (
      context &&
      existing?.teacherId === user.id &&
      existing.centerManagement?.proposalId ===
        context.centerManagement.proposalId &&
      existing.centerManagement.centerId === context.centerManagement.centerId
    ) {
      await addIndex(user.id, id);
      return existing;
    }
    throw new ApplicationError(
      "Classroom creation conflicted. Try again.",
      409,
    );
  }
  await addIndex(user.id, id);
  try {
    await indexClassroomForAdmin(room);
  } catch (error) {
    // Directory indexing is best-effort; it must never make a committed
    // classroom creation appear to have failed. The next owner read retries it.
    console.warn("Admin classroom indexing skipped:", error);
  }
  return room;
}
/** Only the owning instructor can annotate a submitted attempt. */
export async function saveSubmissionFeedback(
  id: string, user: Account, submissionId: string, feedback: unknown,
  expectedFeedbackRevision: unknown,
) {
  if (typeof submissionId !== "string" || !/^[a-f\d-]{36}$/i.test(submissionId))
    throw new ApplicationError("Invalid submission.", 400);
  const value = validateTeacherFeedback(feedback);
  return editClassroom(id, (room) => {
    requireClassroomOwner(room, user);
    const item = room.submissions.find((s) => s.id === submissionId);
    if (!item) throw new ApplicationError("Submission not found.", 404);
    if (expectedFeedbackRevision === undefined)
      throw new ApplicationError("Reload this submission before updating feedback.", 428);
    if(expectedFeedbackRevision !== null &&
       (typeof expectedFeedbackRevision !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(expectedFeedbackRevision)))
      throw new ApplicationError("Invalid feedback revision.",400);
    // Replaying a lost successful response must not create a new revision.
    if (item.teacherFeedback === value) return {
      changed:false,
      result:{id:item.id,teacherFeedback:value,feedbackUpdatedAt:item.feedbackUpdatedAt,
        feedbackRevision:item.feedbackRevision??null},
    };
    if((item.feedbackRevision??null)!==expectedFeedbackRevision)
      throw new ApplicationError(
        "Instructor feedback changed in another tab. Review the latest version before saving.",409);
    item.teacherFeedback = value;
    item.feedbackUpdatedAt = new Date().toISOString();
    item.feedbackRevision = randomUUID();
    return {
      changed: true,
      result: {id:item.id,teacherFeedback:value,feedbackUpdatedAt:item.feedbackUpdatedAt,
        feedbackRevision:item.feedbackRevision},
    };
  });
}

/** Rubrics remain distinct from auto-graded objective results and are private. */
export async function saveSubmissionRubric(
  roomId:string,
  user:Account,
  submissionId:unknown,
  input:unknown,
) {
  if(typeof submissionId!=="string"||!/^[a-f\d-]{36}$/i.test(submissionId))
    throw new ApplicationError("Invalid submission.",400);
  const assessment=validateRubric(input);
  const expectedRevision=input&&typeof input==="object"&&!Array.isArray(input)
    ? (input as Record<string,unknown>).expectedRubricRevision
    : undefined;
  return editClassroom(roomId,room=>{
    requireClassroomOwner(room,user);
    const item=room.submissions.find(submission=>submission.id===submissionId);
    if(!item)throw new ApplicationError("Submission not found.",404);
    if(expectedRevision===undefined)
      throw new ApplicationError("Reload the latest rubric before grading.",428);
    if(expectedRevision!==null && (typeof expectedRevision!=="string"||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(expectedRevision)))
      throw new ApplicationError("Invalid rubric revision.",400);
    if(sameRubricContent(item.teacherRubric,assessment))
      return {changed:false,result:{id:submissionId,teacherRubric:item.teacherRubric}};
    if((item.teacherRubric?.revision??null)!==expectedRevision)
      throw new ApplicationError(
        "Rubric grading changed in another tab. Review the latest assessment before saving.",409);
    const saved={...assessment,revision:randomUUID()};
    item.teacherRubric=saved;
    return {changed:true,result:{id:submissionId,teacherRubric:saved}};
  });
}
async function classroomForJoinCode(user: Account, rawCode: string) {
  if (!canJoinClassroom(user.role))
    throw Error("Only student accounts can join classrooms.");
  const code = rawCode.toUpperCase().replace(/\s/g, "");
  if (!/^[A-F0-9]{10}$/.test(code))
    throw Error("Enter a valid 10-character classroom code.");
  const id = await kvGet<string>("academy-code:" + code);
  if (!id) throw Error("Classroom code not found.");
  const room = await kvGet<Classroom>(roomKey(id));
  if (!room || room.code !== code) throw Error("Classroom code not found.");
  return room;
}
export async function previewClassroomJoin(
  user: Account,
  rawCode: string,
): Promise<CenterJoinPreview> {
  const room = await classroomForJoinCode(user, rawCode);
  return {
    id: room.id,
    name: room.name,
    instructorName: room.teacherName,
    center: room.centerManagement
      ? {
          id: room.centerManagement.centerId,
          name: room.centerManagement.centerName,
          disclosureVersion: 1,
        }
      : null,
  };
}
export async function joinClassroom(
  user: Account,
  rawCode: string,
  centerConsent?: unknown,
) {
  const candidate = await classroomForJoinCode(user, rawCode);
  const id = candidate.id;
  const memberships = await kvGet<string[]>(indexKey(user.id));
  if (!memberships?.includes(id) && (memberships?.length ?? 0) >= 40)
    throw new ApplicationError(
      "This account has reached its 40-classroom limit. Existing enrollments have been preserved.",
      400,
    );
  const room = await editClassroom(id, (room) => {
    if (room.teacherId === user.id)
      throw Error("You already own this classroom.");
    if (room.members.some((member) => member.id === user.id))
      return { result: room, changed: false };
    let acknowledgment: ReturnType<typeof centerJoinConsent>;
    try {
      acknowledgment = centerJoinConsent(
        room,
        centerConsent,
        new Date().toISOString(),
      );
    } catch (error) {
      throw new ApplicationError((error as Error).message, 428);
    }
    // A center can keep a bounded waiting list. Admission still requires
    // consent and the owner or managing center to allocate an available seat.
    if (!room.centerManagement && room.members.length >= 200) throw Error("Classroom is full.");
    const pending = room.pendingMembers ?? [];
    const prior = pending.find((member) => member.id === user.id);
    if (prior) {
      if (acknowledgment && !hasCenterEnrollmentConsent(room, prior)) {
        room.pendingMembers = pending.map((member) =>
          member.id === user.id
            ? { ...member, centerConsent: acknowledgment }
            : member,
        );
        return { result: room, changed: true };
      }
      return { result: room, changed: false };
    }
    if (pending.length >= 200)
      throw Error(
        "Classroom request limit reached. Ask the instructor to review requests.",
      );
    room.pendingMembers = [
      ...pending,
      {
        id: user.id,
        name: user.name,
        joinedAt: new Date().toISOString(),
        ...(acknowledgment ? { centerConsent: acknowledgment } : {}),
      },
    ];
    return { result: room, changed: true };
  });
  await addIndex(user.id, id);
  return room;
}
export async function reviewMembership(
  id: string,
  user: Account,
  studentId: string,
  action: "approve" | "reject" | "remove",
  joinedAt?: unknown,
) {
  return editClassroom(id, (room) => {
    requireClassroomOwner(room, user);
    if (action === "remove") {
      const member = room.members.find(m => m.id === studentId);
      if (!member || typeof joinedAt !== "string" || member.joinedAt !== joinedAt)
        throw new ApplicationError("Enrollment changed. Refresh the roster.", 409);
      // Membership controls access. Preserve submissions and attendance history.
      room.members = room.members.filter(m => m.id !== studentId);
      return { result: room, changed: true };
    }
    const pending = room.pendingMembers ?? [];
    const applicant = pending.find((member) => member.id === studentId);
    if (!applicant) throw new ApplicationError("Student request not found.", 404);
    if (joinedAt !== undefined && applicant.joinedAt !== joinedAt)
      throw new ApplicationError("Enrollment changed. Refresh the roster.", 409);
    if (action === "approve") {
      if (room.centerManagement && !hasCenterEnrollmentConsent(room, applicant))
        throw new ApplicationError("The student must confirm center enrollment first.", 428);
      if (room.members.length+offerCount(room,studentId) >= (room.capacity??200))
        throw new ApplicationError("Classroom is full. The request remains on the waiting list.", 400);
      if (!room.members.some((member) => member.id === applicant.id))
        room.members.push(applicant);
    }
    room.pendingMembers = pending.filter((member) => member.id !== studentId);
    return { result: room, changed: true };
  });
}
export async function getRoomForUser(id: string, user: Account) {
  if (!/^[a-f\d-]{36}$/i.test(id)) throw Error("Invalid classroom.");
  const room = await kvGet<Classroom>(roomKey(id));
  if (!room) throw Error("Classroom not found.");
  const role = allowedRole(room, user);
  if (!role)
    throw new ApplicationError(
      "Instructor approval is required to access this classroom.",
      403,
    );
  if(role==="student"){
    room.assignments=room.assignments.filter(a=>eligible(a,user.id)).map(a=>forLearner(a,user.id));
    room.submissions=room.submissions.filter(s=>s.studentId===user.id&&room.assignments.some(a=>a.id===s.assignmentId)).map(s=>learnerSubmission(room.assignments.find(a=>a.id===s.assignmentId),s));
  }
  return { room, role };
}
export function safeRoom(
  room: Classroom,
  role: "teacher" | "student",
  uid: string,
) {
  return {
    id: room.id,
    name: room.name,
    description: room.description,
    teacherName: room.teacherName,
    center: room.centerManagement
      ? {
          id: room.centerManagement.centerId,
          name: room.centerManagement.centerName,
        }
      : null,
    createdAt: room.createdAt,
    role,
    code: role === "teacher" ? room.code : null,
    ...(room.capacity?{capacity:room.capacity}:{}),
    members: role === "teacher" ? room.members : [],
    pendingMembers: role === "teacher" ? (room.pendingMembers ?? []) : [],
    files: (room.files ?? []).filter(file => role === "teacher" || !file.private),
    announcements: orderedAnnouncements(room.announcements ?? []),
    events: room.events ?? [],
    attendance:
      role === "teacher"
        ? (room.attendance ?? [])
        : (room.attendance ?? []).filter((mark) => mark.studentId === uid).map(mark=>({...mark,note:""})),
    ...(role==="teacher"?{groups:room.book?.groups??[]} : {}),
    assignments: room.assignments.filter(a=>role==="teacher"||eligible(a,uid)).map((a) => ({
      ...(role==="teacher"?{rules:a.rules}:{}),
      ...sanitizeAssignment(a),
      ...(role === "teacher" ? (a.extensions ? { extensions: a.extensions } : {})
        : { dueAt: learnerDeadline(a, uid) }),
      questions: [],
      customQuestionCount: a.customQuestions.length,
      count: a.questionIds.length + a.customQuestions.length,
    })),
    submissions:
      role === "teacher"
        ? room.submissions
        : room.submissions.filter((s) => s.studentId === uid).map(s=>
            learnerSubmission(room.assignments.find(a=>a.id===s.assignmentId),s)) ,
    leaderboard: classLeaderboard(room),
  };
}

/** Instructor announcements are the only classroom-wide messages.
 * Approved students can read them via safeRoom; pending members cannot. */
export async function mutateAnnouncement(
  id: string,
  user: Account,
  input: Record<string, unknown>,
) {
  const action = input.action;
  if (action !== "publish" && action !== "delete" && action !== "pin")
    throw new ApplicationError("Invalid announcement action.", 400);
  const drafted = action === "publish"
    ? announcementDraft(input.title, input.body)
    : null;
  const targetId = action !== "publish" && typeof input.id === "string" && /^[a-f\d-]{36}$/i.test(input.id)
    ? input.id : null;
  if (action !== "publish" && !targetId)
    throw new ApplicationError("Choose a valid announcement.", 400);
  if (action === "pin" && typeof input.pinned !== "boolean")
    throw new ApplicationError("Choose whether to pin this announcement.", 400);
  // Pre-create outside the retry callback: CAS retries must not make new identities.
  const entry: ClassroomAnnouncement | null = drafted ? {
    id: randomUUID(), ...drafted,
    authorName: user.name.slice(0, 60),
    createdAt: new Date().toISOString(),
    pinned: false,
  } : null;
  const announcementId = targetId ?? "";
  return editClassroom<{ id: string }>(id, (room) => {
    requireClassroomOwner(room, user);
    const list = room.announcements ?? [];
    if (entry) {
      room.announcements = publishAnnouncement(list, entry);
      return { changed: true, result: { id: entry.id } };
    }
    if (!list.some((announcement) => announcement.id === announcementId))
      throw new ApplicationError("Announcement not found.", 404);
    if (action === "delete") {
      room.announcements = list.filter((announcement) => announcement.id !== targetId);
      return { changed: true, result: { id: announcementId } };
    }
    const pinned = input.pinned === true;
    if (list.find((announcement) => announcement.id === targetId)?.pinned === pinned)
      return { changed: false, result: { id: announcementId } };
    room.announcements = pinAnnouncement(list, announcementId, pinned);
    return { changed: true, result: { id: announcementId } };
  });
}

/** Only a class's owning instructor may create, edit, or delete its events. */
export async function mutateClassroomEvent(
  id: string,
  user: Account,
  input: Record<string,unknown>,
): Promise<{id:string}> {
  const action=input.action;
  if(action!=="create"&&action!=="update"&&action!=="delete")
    throw new ApplicationError("Invalid calendar action.",400);
  const targetId = typeof input.id==="string" && /^[a-f\d-]{36}$/i.test(input.id) ? input.id : null;
  if(action!=="create"&&!targetId)
    throw new ApplicationError("Select a valid calendar event.",400);
  const draft=action==="delete"?null:classroomEventDraft(input);
  // Generate exactly one stable identity per user request, outside CAS retry.
  const generatedId=action==="create"?randomUUID():targetId!;
  const timestamp=new Date().toISOString();
  return editClassroom<{id:string}>(id,async room=>{
    requireClassroomOwner(room,user);
    const previous=room.events??[];
    const linked=previous.find(event=>event.id===targetId);
    if(linked?.venue&&Date.parse(linked.endsAt??"")>Date.now()&&room.centerManagement&&await hasApprovedCenterConsent(room.centerManagement.centerId,room.teacherId))
      throw new ApplicationError("Ask your center to cancel the linked room reservation first.",409);
    if(action==="delete"){
      if(!previous.some(event=>event.id===targetId))
        throw new ApplicationError("Calendar event not found.",404);
      if(linked)rememberCancellation(room,linked);
      room.events=previous.filter(event=>event.id!==targetId);
      return {changed:true,result:{id:generatedId}};
    }
    const old=previous.find(event=>event.id===targetId);
    if(action==="update"&&!old)
      throw new ApplicationError("Calendar event not found.",404);
    const entry:ClassroomEvent={
      id:generatedId,...draft!,
      createdAt:old?.createdAt??timestamp,
      createdBy:old?.createdBy??user.name.slice(0,60),
    };
    room.events=upsertClassroomEvent(previous,entry);
    return {changed:true,result:{id:generatedId}};
  });
}

/** Instructor-only attendance mutations, preserving student privacy and atomic writes. */
export async function markClassroomAttendance(
  id: string,
  user: Account,
  input: Record<string,unknown>,
):Promise<{studentId:string;date:string;status:string}> {
  const draft=validateAttendanceInput(input);
  const updatedAt=new Date().toISOString();
  return editClassroom<{studentId:string;date:string;status:string}>(id,room=>{
    requireClassroomOwner(room,user);
    if(!room.members.some(member=>member.id===draft.studentId))
      throw new ApplicationError("Only approved students can have attendance recorded.",403);
    const previous=room.attendance??[];
    logMark(room,user.id,draft.studentId,draft.date,draft.status,input.reason,input.expected);
    if(draft.status==="clear") {
      if(!previous.some(mark=>mark.studentId===draft.studentId&&mark.date===draft.date))
        return {changed:false,result:{studentId:draft.studentId,date:draft.date,status:"clear"}};
      room.attendance=upsertAttendance(previous,{studentId:draft.studentId,date:draft.date,status:"clear"});
    } else {
      const current=previous.find(mark=>mark.studentId===draft.studentId&&mark.date===draft.date);
      // A status correction must not replace the private note with a blank default.
      const note = input.note === undefined ? current?.note ?? "" : draft.note;
      const entry:AttendanceMark={...draft,note,status:draft.status,updatedAt};
      if(current?.status===entry.status&&current.note===entry.note)
        return {changed:false,result:{studentId:draft.studentId,date:draft.date,status:draft.status}};
      room.attendance=upsertAttendance(previous,entry);
    }
    return {changed:true,result:{studentId:draft.studentId,date:draft.date,status:draft.status}};
  });
}
export async function addAssignment(
  room: Classroom,
  user: Account,
  input: Record<string, unknown>,
) {
  const id=operationId("assignment:"+room.id+":"+user.id,input.operation);
  const fingerprint=input.operation ? createHash("sha256").update(JSON.stringify(input)).digest("hex") : undefined;
  const prior=(current:Classroom)=>{
    const found = current.assignments.find(a=>a.id===id);
    if (found && (!fingerprint || found.submissionFingerprint!==fingerprint))
      throw new ApplicationError("This draft was already published. Review the classroom activity.",409);
    return found;
  };
  requireClassroomOwner(room,user);
  const saved=prior(room);
  if(saved) return saved;
  // Validate and construct outside the retry loop; commit against fresh room data.
  const title = clean(input.title, 120),
    description = clean(input.description, 1200),
    kind = clean(input.kind, 20) as AssignmentKind;
  if (title.length < 3)
    throw Error("Enter an assignment title (3+ characters).");
  if (!["assignment", "quiz", "exam"].includes(kind))
    throw Error("Invalid activity kind.");
  const section = clean(input.section, 10) as "rw" | "math" | "all";
  if (!["rw", "math", "all"].includes(section)) throw Error("Invalid section.");
  const difficulty = clean(input.difficulty, 10) as Difficulty;
  if (!["all", "easy", "medium", "hard"].includes(difficulty))
    throw Error("Invalid difficulty.");
  const count = Number(input.count),
    durationMinutes = Number(input.durationMinutes);
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 40 ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 1 ||
    durationMinutes > 180
  )
    throw Error("Invalid question count or time limit.");
  const dueAt = clean(input.dueAt, 36) || null;
  if (dueAt && (!Number.isFinite(Date.parse(dueAt)) || dueAt.length < 16))
    throw Error("Invalid deadline.");
  const rights =
    input.materialsDeclaration === "authorized"
      ? "authorized"
      : input.materialsDeclaration === "original"
        ? "original"
        : null;
  if (!rights)
    throw Error(
      "Confirm content is original or you have redistribution rights.",
    );
  const held = await catalogExclusions();
  const pool = activeQuestions.filter(
    (q) =>
      !held.has("question:" + q.id) &&
      (section === "all" || q.section === section) &&
      (difficulty === "all" || q.difficulty.toLowerCase() === difficulty),
  );
  const parallel=(input.delivery as {parallel?:boolean}|undefined)?.parallel===true;
  const customQuestions: ClassQuestion[] = [];
  if (Array.isArray(input.customQuestions))
    for (const raw of input.customQuestions.slice(0, 40)) {
      if (typeof raw !== "object" || raw === null)
        throw Error("Invalid custom question.");
      const q = raw as Record<string, unknown>;
      const prompt = clean(q.prompt, 1800),
        passage = clean(q.passage, 2500),
        explanation = clean(q.explanation, 1800);
      const options = Array.isArray(q.options)
        ? q.options.map((x) => clean(x, 500))
        : [];
      const correct = Number(q.correct),
        qSection = clean(q.section, 10) as "rw" | "math";
      if (
        prompt.length < 8 ||
        options.length !== 4 ||
        options.some((o) => !o) ||
         !distinctQuestionChoices(options) ||
        !Number.isInteger(correct) ||
        correct < 0 ||
        correct > 3 ||
        !["rw", "math"].includes(qSection) ||
        explanation.length < 8
      )
        throw Error(
          "Every teacher question needs a prompt, four options, one correct answer, and an explanation.",
        );
      if(section!=="all"&&qSection!==section)
        throw Error("Teacher question section must match the activity section.");
      assertQuestionSafety({ prompt, passage });
      customQuestions.push({
        id: "teacher-" + randomUUID(),
        section: qSection,
        category: clean(q.category, 90) || "Teacher material",
        difficulty,
        passage,
        prompt,
        options,
        correct,
        explanation,
      });
    }
  // Save instructor bank questions as immutable snapshots: later edits must not
  // silently change a quiz that students have already started or submitted.
  const reusableQuestions = await publishedBankSnapshots(user, input.bankQuestionIds ?? []);
  if(reusableQuestions.some(question=>!questionMatchesActivity({section,difficulty},question)))
    throw Error("Selected saved questions must match the activity section and difficulty.");
  const allCustomQuestions = [...reusableQuestions, ...customQuestions];
  if (allCustomQuestions.length > count)
    throw Error("Selected teacher questions exceed the assessment question count.");
  const needed = Math.max(0, count - allCustomQuestions.length),
    {ids:questionIds,alternate}=selection(pool,id,needed,parallel);
  assertCompleteClassroomQuestionSet(questionIds.length + allCustomQuestions.length, count);
  const scheduled=input.withholdSolutions===true?clean(input.releaseAt,36):"";
  if(scheduled&&(!Number.isFinite(Date.parse(scheduled))||Date.parse(scheduled)<=Date.now()||
    (dueAt&&Date.parse(scheduled)<Date.parse(dueAt))))
    throw new ApplicationError("Choose a future solution release at or after the deadline.");
  const assignment: ClassAssignment = {
    ...(input.withholdSolutions===true?{withholdSolutions:true,
       ...(scheduled?{releaseAt:new Date(scheduled).toISOString()}:{})}:{}),
    id, ...(fingerprint?{submissionFingerprint:fingerprint}:{}),
    title,
    description,
    kind,
    section,
    difficulty,
    questionIds,
    customQuestions: allCustomQuestions.slice(0, count),
    durationMinutes,
    dueAt,
    createdAt: new Date().toISOString(),
    materialsDeclaration: rights,
  };
  delivery(room,input,assignment,alternate);
  if(input.preview===true)return assignment;
  if(input.delivery){
   const expected=createHash("sha256").update(JSON.stringify([id,questionIds,alternate,assignment.rules,title,description,kind,durationMinutes,dueAt,assignment.withholdSolutions??false,assignment.releaseAt??"",allCustomQuestions.map(({id,...q})=>q)])).digest("hex");
   if(input.confirmation!==expected)throw new ApplicationError("Review the updated learner preview before publishing.",409);
  }
  return editClassroom(room.id, (current) => {
    requireClassroomOwner(current, user);
    const existing=prior(current);
    if(existing) return {result:existing,changed:false};
    if (current.assignments.length >= 150)
      throw Error("Classroom activity limit reached.");
    delivery(current,input,assignment,alternate);
    current.assignments.push(assignment);
    return { result: assignment, changed: true };
  });
}
// Never return an unreleased review through the initial grade, roster detail or retry.
function learnerSubmission(activity:ClassAssignment|undefined,submission:ClassroomSubmission){
  if(activity && (!activity.withholdSolutions || (activity.releaseAt&&Date.parse(activity.releaseAt)<=Date.now())))
    return submission;
  const {teacherFeedback,feedbackUpdatedAt,feedbackRevision,teacherRubric,...published}=submission;
  return {...published,review:[]};
}
export function assignmentBank(a: ClassAssignment): ClassQuestion[] {
  const bank = questions.filter((q) => a.questionIds.includes(q.id));
  return [...bank, ...a.customQuestions].map(q=>a.rules?.revisedKeys?.[q.id]!==undefined?{...q,correct:a.rules.revisedKeys[q.id]}:q);
}
export async function startAttempt(
  room: Classroom,
  user: Account,
  assignmentId: string,
) {
  room = (await getRoomForUser(room.id, user)).room;
  if (!canJoinClassroom(user.role) || allowedRole(room, user) !== "student")
    throw Error("Only enrolled students can take assignments.");
  const a = room.assignments.find((a) => a.id === assignmentId);
  if (!a) throw Error("Activity not found.");
  checkOpen(a,user.id);
  const dueAt = learnerDeadline(a, user.id);
  if (dueAt && Date.now() > Date.parse(dueAt))
    throw Error("This activity is past its deadline.");
  if (
    room.submissions.some(
      (s) => s.assignmentId === assignmentId && s.studentId === user.id,
    )
  )
    throw Error("You already submitted this activity.");
  if(!a.rules?.active?.[user.id]){
    await editClassroom(room.id,current=>{
      const task=current.assignments.find(t=>t.id===a.id);
      if(!task||allowedRole(current,user)!=="student") throw new ApplicationError("Classroom access changed.",403);
      checkOpen(task,user.id);
      ((task.rules??={}).active??={})[user.id]=true;
      return {changed:true,result:true};
    });
  }
  const round=a.rules?.retry?.[user.id]??0;
  const attemptId=round?a.id+"."+round:a.id;
  const key = attemptKey(room.id, attemptId, user.id);
  let startedAt = await kvGet<string>(key);
  if (!startedAt) {
    startedAt = new Date().toISOString();
    await kvSetNX(key, startedAt);
    startedAt = (await kvGet<string>(key)) ?? startedAt;
  }
  if (classroomSubmissionWindowClosed(startedAt,a.durationMinutes))
    throw Error(
      "This timed attempt has expired. Ask your teacher for a new assignment.",
    );
  const bank = assignmentBank(a);
  return {
    assignment: {
      id: a.id,
      title: a.title,
      description: a.description,
      kind: a.kind,
      durationMinutes: a.durationMinutes,
      dueAt,
    },
    startedAt,
    questions: bank.map(publicClassQuestion),
    // Per-account draft: only this approved learner can resume these answers.
    round,answers: (await kvGet<ClassroomAnswerDraft>(draftKey(room.id,attemptId,user.id))) ?? {},
  };
}

/** Save a single assignment choice under the approved student's private key.
 * CAS retries guarantee two rapid saves for different questions cannot erase
 * each other; the server checks the original assignment and its deadline.
 */
export async function saveAttemptResponse(
  room: Classroom, user: Account, assignmentId: string,
  questionId: unknown, answer: unknown, round:unknown=0,
) {
  const attempt = await startAttempt(room,user,assignmentId);
  if(round!==attempt.round)throw new ApplicationError("Attempt changed. Reopen the assignment.",409);
  const validated = validateClassroomDraftAnswer(
    attempt.questions,questionId,answer,
  );
  if (classroomAttemptTimedOut(attempt.startedAt,attempt.assignment.durationMinutes))
    throw new ApplicationError(
      "Quiz time expired. Only answers saved before the deadline count.",409,
    );
  const key = draftKey(room.id,round?assignmentId+"."+round:assignmentId,user.id);
  try {
    return await retryAtomicUpdate<ClassroomAnswerDraft,typeof validated>(
      () => kvGet<ClassroomAnswerDraft>(key),
      previous => {
        if (classroomAttemptTimedOut(attempt.startedAt,attempt.assignment.durationMinutes))
          throw new ApplicationError("Quiz time expired. Late answers cannot be saved.",409);
        return {
          next: patchClassroomAnswerDraft(previous,validated.questionId,validated.answer),
          result: validated,
        };
      },
      (previous,next) => previous === null
        ? kvSetNX(key,next,24*60*60)
        : kvCompareAndSet(key,previous,next,24*60*60),
    );
  } catch (error) {
    if (error instanceof AtomicConflictError)
      throw new ApplicationError(error.message,409);
    throw error;
  }
}
export async function submitAttempt(
  room: Classroom,
  user: Account,
  assignmentId: string,
  answers: { id: string; answer: number | string }[],
  optInLeaderboard: boolean,
  alias: string,round:unknown=0,
) {
  room = (await getRoomForUser(room.id, user)).room;
  const a = room.assignments.find((a) => a.id === assignmentId);
  if (!a) throw Error("Activity not found.");
  if (
    !canJoinClassroom(user.role) ||
    room.teacherId === user.id ||
    !room.members.some((m) => m.id === user.id)
  )
    throw Error("Only enrolled students can submit.");
  // A successful grading response can be lost over the network. A retry must
  // return the committed private grade even after the due date or timer closes.
  if((a.rules?.retry?.[user.id]??0)!==round)throw new ApplicationError("Attempt changed.",409);
  const attemptId=round?a.id+"."+round:a.id;
  const existing = room.submissions.find(
    (s) => s.assignmentId === a.id && s.studentId === user.id,
  );
  if (existing) return learnerSubmission(a,existing);
  const dueAt = learnerDeadline(a, user.id);
  if (dueAt && Date.now() > Date.parse(dueAt))
    throw Error("This activity has closed.");
  const startedAt = await kvGet<string>(attemptKey(room.id, attemptId, user.id));
  if (!startedAt) throw Error("Start the activity before submitting.");
  const seconds = Math.floor((Date.now() - Date.parse(startedAt)) / 1000);
  if (classroomSubmissionWindowClosed(startedAt,a.durationMinutes))
    throw Error("Time limit exceeded.");
  const bank = assignmentBank(a);
  if (
    !Array.isArray(answers) ||
    answers.length !== bank.length ||
    new Set(answers.map((x) => x.id)).size !== bank.length ||
    answers.some((x) => !bank.some((q) => q.id === x.id))
  )
    throw Error("Submit an answer or skip (-1) for every assigned question.");
  // The one-minute grace period is for network retries, not for editing.
  // After the deadline, grade only the student's private autosaved choices.
  const timedOut = classroomAttemptTimedOut(startedAt,a.durationMinutes);
  const serverDraft = timedOut
    ? await kvGet<ClassroomAnswerDraft>(draftKey(room.id,attemptId,user.id))
    : null;
  const gradedAnswers = timedOut
    ? classroomTimedAnswers(bank,serverDraft)
    : answers;
  const review = gradedAnswers.map(({id, answer}) =>
    gradeClassroomAnswer(bank.find(item => item.id === id)!, answer, timedOut));
  const correct = review.filter(item => item.isCorrect).length;
  const submission: ClassroomSubmission = {
    id: randomUUID(),
    assignmentId: a.id,
    studentId: user.id,
    studentName: user.name,
    submittedAt: new Date().toISOString(),
    startedAt,
    seconds,
    correct,
    total: review.length,
    review,
    optInLeaderboard: !!optInLeaderboard,
    alias: clean(alias, 25) || "Learner",
  };
  const saved = await editClassroom(room.id, (current) => {
    if (
      !canJoinClassroom(user.role) ||
      current.teacherId === user.id ||
      !current.members.some((member) => member.id === user.id)
    ) throw Error("Only enrolled students can submit.");
    const liveAssignment = current.assignments.find((item) => item.id === assignmentId);
    if (!liveAssignment) throw Error("Activity not found.");
    // Concurrent submissions may commit while the current request retries
    // CAS. Resolve the winner before re-evaluating a now-expired deadline.
    if((liveAssignment.rules?.retry?.[user.id]??0)!==round)throw new ApplicationError("Attempt changed.",409);
    const priorSubmission = current.submissions.find(
      item => item.assignmentId === a.id && item.studentId === user.id,
    );
    if (priorSubmission)
      return {result:priorSubmission,changed:false};
    const liveDueAt = learnerDeadline(liveAssignment, user.id);
    if (liveDueAt && Date.now() > Date.parse(liveDueAt))
      throw Error("This activity has closed.");
    checkOpen(liveAssignment,user.id);
    if (classroomSubmissionWindowClosed(startedAt,liveAssignment.durationMinutes+(liveAssignment.rules?.extra?.[user.id]??0)))
      throw Error("Time limit exceeded.");
    current.submissions.push(submission);
    return { result: submission, changed: true };
  });
  // Cleanup is best-effort; a completed grade must never be rolled back
  // if removing the short-lived draft encounters a storage interruption.
  try { await kvDel(draftKey(room.id,attemptId,user.id)); } catch {}
  return learnerSubmission(a,saved);
}
