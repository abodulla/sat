import { catalogExclusions } from "@/lib/server/catalog-review";
import { eligible, followUpRules } from "@/lib/domain/teaching";
import { learnerDeadline } from "@/lib/domain/classroom-attempt-timing";
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import {
  getRoomForUser,
  assignmentBank,
  publishClassroomFollowUp,
  editClassroom,
} from "@/lib/classrooms";
import { loggedInAccount, kvGet, kvSetNX } from "@/lib/cloud";
import { kvCompareAndSet } from "@/lib/server/storage";
import {
  accountContextConflict,
  body,
  fail,
  json,
  sameOrigin,
} from "@/lib/http";
import { requireClassroomOwner } from "@/lib/server/classroom-access";
import { ApplicationError } from "@/lib/server/errors";
import { activeQuestions } from "@/lib/questions";
import { publicClassQuestion } from "@/lib/academy";

export const runtime = "nodejs";
type Note = { text: string; revision: string };
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in required.", 401);
    if (user.role !== "instructor")
      return fail("Instructor access required.", 403);
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    const { id } = await params;
    const { room } = await getRoomForUser(id, user);
    requireClassroomOwner(room, user);
    const input = await body(req, 8192);
    if (input.action === "extend" || input.action === "release") {
      await editClassroom(id, (current) => {
        requireClassroomOwner(current, user);
        const activity = current.assignments.find(
          (item) => item.id === input.assignmentId,
        );
        if (!activity) throw new ApplicationError("Activity not found.", 404);
        if(activity.rules?.examId)throw new ApplicationError("Common exam timing and release are controlled by the approved plan.",403);
        if (input.action === "release") {
          if (!activity.withholdSolutions)
            return { changed: false, result: true };
          if ((activity.releaseAt ?? null) !== input.expectedRelease)
            throw new ApplicationError(
              "Release schedule changed. Refresh first.",
              409,
            );
          delete activity.withholdSolutions;
          delete activity.releaseAt;
        } else {
          const learnerId = input.learnerId;
          if (
            learnerId !== undefined &&
            (typeof learnerId !== "string" ||
              !current.members.some((member) => member.id === learnerId) ||
              !eligible(activity, learnerId))
          )
            throw new ApplicationError("Choose an enrolled recipient.", 400);
          const dueAt = learnerId
            ? learnerDeadline(activity, learnerId)
            : activity.dueAt;
          if (!dueAt || input.expectedDue !== dueAt)
            throw new ApplicationError("Deadline changed. Refresh first.", 409);
          const next =
            typeof input.deadline === "string"
              ? Date.parse(input.deadline)
              : NaN;
          if (
            !Number.isFinite(next) ||
            next <= Math.max(Date.now(), Date.parse(dueAt))
          )
            throw new ApplicationError("Choose a later deadline.");
          if (activity.releaseAt && Date.parse(activity.releaseAt) < next)
            throw new ApplicationError(
              "The deadline cannot pass scheduled solution release.",
            );
          const deadline = new Date(next).toISOString();
          if (learnerId) {
            if (
              current.submissions.some(
                (s) =>
                  s.assignmentId === activity.id && s.studentId === learnerId,
              )
            )
              throw new ApplicationError(
                "This learner has already submitted.",
                409,
              );
            activity.extensions = {
              ...activity.extensions,
              [learnerId]: deadline,
            };
          } else {
            activity.dueAt = deadline;
            for (const [id, date] of Object.entries(activity.extensions ?? {}))
              if (Date.parse(date) <= next) delete activity.extensions![id];
          }
        }
        return { changed: true, result: true };
      });
      return json({ updated: true });
    }
    if (input.action === "preview" || input.action === "follow-up") {
      const source = room.assignments.find((a) => a.id === input.assignmentId);
      if (!source) return fail("Activity not found.", 404);
      if (input.action === "preview")
        return json({ questions: assignmentBank(source).map(publicClassQuestion) });
      const freshId = randomUUID();
      const title = ("Follow-up · " + source.title).slice(0, 120);
      const skills = new Set(
        assignmentBank(source).flatMap((q) => (q.skill ? [q.skill] : [])),
      );
      if (!skills.size)
        return fail("Choose an activity with mapped SAT skills.");
      const holds=await catalogExclusions();
      const result = await publishClassroomFollowUp(
        id,
        user,
        (current, used) => {
          const activity = current.assignments.find((a) => a.id === source.id);
          if (!activity) throw new ApplicationError("Activity changed.", 409);
          const existing = current.assignments.find(
            (a) => a.followUpOf === source.id,
          );
          if (existing) return { changed: false, result: existing.id };
          const rules = followUpRules(current, activity);
          if (!rules.recipients.length)
            throw new ApplicationError("No assigned learners are currently eligible.", 409);
          if (input.expectedRecipients !== undefined &&
              JSON.stringify(input.expectedRecipients) !== JSON.stringify(rules.recipients))
            throw new ApplicationError("Recipients changed. Refresh before publishing.", 409);
          if (current.assignments.length >= 150)
            throw new ApplicationError("Classroom activity limit reached.");
          const candidates = activeQuestions.filter(
            (q) => q.skill && skills.has(q.skill) && !used.has(q.id) && !holds.has("question:"+q.id),
          );
          // Interleave skills before filling the remaining slots.
          const counts = new Map<string, number>();
          const questionIds = candidates
            .map((q) => {
              const round = counts.get(q.skill!) ?? 0;
              counts.set(q.skill!, round + 1);
              return { id: q.id, round };
            })
            .sort((a, b) => a.round - b.round)
            .slice(0, 5)
            .map((q) => q.id);
          if (!questionIds.length)
            throw new ApplicationError(
              "No new questions remain for these skills.",
              409,
            );
          current.assignments.push({
            id: freshId,
            followUpOf: source.id,
            rules,
            title,
            description: "Review the skills from " + source.title,
            section: source.section,
            kind: "assignment",
            difficulty: "all",
            questionIds,
            customQuestions: [],
            durationMinutes: source.durationMinutes,
            dueAt: null,
            createdAt: new Date().toISOString(),
            materialsDeclaration: "original",
          });
          return { changed: true, result: freshId };
        },
      );
      return json({ id: result });
    }
    const submission = room.submissions.find(
      (s) => s.id === input.submissionId,
    );
    if (!submission) return fail("Submission not found.", 404);
    // Separate owner-only storage. No private note enters a submission, export or grading projection.
    const key = ["instructor-note", user.id, id, submission.id].join(":");
    const note = await kvGet<Note>(key);
    if (input.action === "read-note") return json({ note });
    if (
      input.action !== "save-note" ||
      typeof input.text !== "string" ||
      input.text.length > 1000
    )
      return fail("Enter up to 1,000 characters.");
    if (input.revision !== (note?.revision ?? null))
      return fail(
        "Another tab edited this note. Reopen it before saving.",
        409,
      );
    const next = { text: input.text.trim(), revision: randomUUID() };
    if (
      !(note
        ? await kvCompareAndSet(key, note, next)
        : await kvSetNX(key, next))
    )
      return fail("Note changed. Reopen it before saving.", 409);
    return json({ note: next });
  } catch (e) {
    return e instanceof ApplicationError
      ? fail(e.message, e.status)
      : fail("Classroom tools are unavailable.", 503);
  }
}
