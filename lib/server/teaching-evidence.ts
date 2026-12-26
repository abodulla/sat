import "server-only";
import { randomUUID } from "node:crypto";
import { editClassroom } from "../classrooms";
import { masteryQuestions, publicQuestion } from "../questions";
import { questionVersion, originalVersion } from "./academic-version";
import { activeAt } from "../domain/permissions";
import { independent } from "../domain/academic-evidence";
import { reviewSkill } from "../domain/review-skill";
import { firstExposureTimes } from "../domain/learning-evidence";
import { gradeClassroomAnswer } from "../domain/classroom-grading";
import { validateRubric } from "../domain/teacher-rubric";
import {
  outcome,
  reteaching,
  releasedWork,
  optionCounts,
  rubricVersion,
  type AcademicRoom,
  type Lesson,
  type Calibration,
} from "../domain/teaching-evidence";
import { resolvedAccountRole, type Account } from "./auth/accounts";
import { loggedInAccount } from "./auth/sessions";
import { entitlements, entitlementActor } from "./entitlements";
import { requireFeature } from "./entitlements/http";
import { getWorkspace } from "./workspaces";
import { classroomRole } from "./classroom-access";
import { catalogExclusions } from "./catalog-review";
import { availableRecovery, claimRecovery } from "./practice-draw";
import { kvGet } from "./storage";
import { reject } from "./errors";

type Input = Record<string, unknown>;
const forbidden = (): never =>
  reject("This classroom duty is unavailable. Reload your permissions.", 403);
const stale = (): never =>
  reject("This evidence changed. Refresh before continuing.", 409);
const shortText = (x: unknown, max: number) => {
  if (typeof x !== "string" || x.trim().length < 10 || x.trim().length > max)
    reject("Enter at least 10 characters within the stated limit.");
  return x.trim();
};
async function validInstructor(id: string) {
  const user = await kvGet<Account>("user:" + id);
  return user &&
    !user.suspended &&
    !user.deletedAt &&
    !user.emailVerificationRequired &&
    (await resolvedAccountRole(user)) === "instructor"
    ? user
    : null;
}
function grants(room: AcademicRoom) {
  return (
    room.teachingGrants?.filter(
      (g) =>
        g.staffId !== room.teacherId &&
        g.accepted &&
        activeAt(g) &&
        g.scopes.includes("grading"),
    ) ?? []
  );
}
async function roleFor(room: AcademicRoom, actor: Account) {
  const role = classroomRole(room, actor);
  if (role === "teacher") return role;
  if (!(await validInstructor(room.teacherId))) return forbidden();
  if (role === "student") return role;
  if (
    actor.role === "instructor" &&
    grants(room).some((g) => g.staffId === actor.id)
  )
    return "grader" as const;
  return forbidden();
}
function current(
  room: AcademicRoom,
  actor: Account,
  role: "teacher" | "student" | "grader",
) {
  const state = room.teachingEvidence ?? { lessons: [], samples: [] };
  const work = releasedWork(room);
  const byId = new Map(work.map((s) => [s.id, s]));
  const rows = state.lessons.flatMap((lesson) => {
    const source = byId.get(lesson.submission);
    if (
      !source ||
      source.studentId !== lesson.learner ||
      role === "grader" ||
      (role === "student" && source.studentId !== actor.id)
    )
      return [];
    const original = source.review.find(
      (q) => originalVersion(room, source.id, q) === lesson.version,
    );
    if (!original || reviewSkill(original) !== lesson.skill) return [];
    return [{ lesson, source, corrected: original.isCorrect }];
  });
  const active = grants(room);
  const samples = state.samples.filter(
    (s) =>
      role !== "student" &&
      byId.has(s.submission) &&
      s.owner === room.teacherId &&
      (role === "teacher" ||
        (s.peer === actor.id &&
          active.some((g) => g.id === s.grant && g.staffId === actor.id))),
  );
  return { state, work, byId, rows, samples, active };
}
function releaseScores(s: Calibration) {
  const owner = s.scores[s.owner],
    peer = s.scores[s.peer];
  return owner && peer ? { owner, peer } : undefined;
}
async function view(
  room: AcademicRoom,
  actor: Account,
  role: "teacher" | "student" | "grader",
) {
  const { work, rows, samples, byId, active } = current(room, actor, role);
  const title = (id: string) =>
    room.assignments.find((a) => a.id === id)!.title;
  const instructor = role === "teacher";
  const graders = instructor
    ? await Promise.all(
        active.map(async (g) => {
          const peer = await validInstructor(g.staffId);
          return peer ? { id: g.id, name: peer.name } : null;
        }),
      )
    : [];
  const advanced =
    role !== "student" ||
    !rows.some((r) => r.lesson.level === "advanced") ||
    (await entitlements.snapshot(entitlementActor(actor))).features[
      "analytics.advanced"
    ].allowed;
  const holds =
    role === "student" && rows.length
      ? await catalogExclusions()
      : new Set<string>();
  return {
    role,
    graders: graders.filter((g) => g !== null),
    assignments: instructor
      ? work.map((s) => ({
          id: s.id,
          name: s.studentName,
          title: title(s.assignmentId),
          mistakes:
            room.assignments.find((a) => a.id === s.assignmentId)?.kind ===
            "assignment"
              ? s.review.flatMap((q) => {
                  const skill = reviewSkill(q);
                  if (
                    !skill ||
                    !independent(q) ||
                    q.isCorrect ||
                    rows.some(
                      (r) =>
                        r.lesson.learner === s.studentId &&
                        r.lesson.skill === skill &&
                        ((r.lesson.submission === s.id &&
                          r.lesson.version ===
                            originalVersion(room, s.id, q)) ||
                          (!r.corrected &&
                            !outcome(r.lesson, r.source).verified)),
                    )
                  )
                    return [];
                  return [
                    { skill, version: questionVersion(q), prompt: q.prompt },
                  ];
                })
              : [],
        }))
      : [],
    options: instructor ? optionCounts(work, questionVersion) : [],
    outcomes: instructor ? reteaching(rows) : [],
    lessons: rows
      .filter((r) => advanced || r.lesson.level !== "advanced")
      .map(({ lesson, source, corrected }) => {
        const { id, skill, assigned, completed, level, instruction, checks } =
          lesson;
        const last = checks.at(-1);
        const question =
          role === "student" &&
          !corrected &&
          last &&
          !last.answer &&
          !holds.has("question:" + last.id)
            ? masteryQuestions.find((q) => q.id === last.id)
            : undefined;
        const progress = outcome(lesson, source);
        return {
          id,
          skill,
          assigned,
          completed,
          level,
          instruction,
          corrected,
          title: title(source.assignmentId),
          learner: source.studentName,
          progress,
          waiting: !!last && !last.answer,
          question: question ? publicQuestion(question) : undefined,
          ready:
            !progress.checkAfter ||
            progress.correct < progress.required - 1 ||
            progress.checkAfter <= Date.now(),
          results: checks.flatMap((c) =>
            c.answer
              ? [
                  {
                    at: c.answer.at,
                    correct: c.answer.item.isCorrect,
                    independent: independent(c.answer.item),
                  },
                ]
              : [],
          ),
        };
      }),
    samples: samples.map((s) => {
      const source = byId.get(s.submission)!;
      return {
        id: s.id,
        title: title(source.assignmentId),
        opened: s.opened,
        rubric: s.rubric,
        active: active.some((g) => g.id === s.grant && g.staffId === s.peer),
        submitted: !!s.scores[actor.id],
        scores: releaseScores(s),
        decision: s.decision,
        answers: source.review.map((q) => ({
          passage: q.passage,
          prompt: q.prompt,
          answer:
            q.answerType === "numeric"
              ? q.numericResponse
              : q.options[q.selected],
        })),
      };
    }),
  };
}
export type TeachingData = Awaited<ReturnType<typeof view>>;

async function draw(lesson: Lesson, actor: Account, now: number) {
  const [data, holds] = await Promise.all([
    getWorkspace(actor.id),
    catalogExclusions(),
  ]);
  const seen = new Set([
    ...firstExposureTimes(data).keys(),
    ...(data.activePractice?.questionIds ?? []),
    ...lesson.checks.map((c) => c.id),
  ]);
  const pool = masteryQuestions.filter(
    (q) =>
      q.skill === lesson.skill &&
      !seen.has(q.id) &&
      !holds.has("question:" + q.id),
  );
  // The claim is account-wide and idempotent across a room CAS retry.
  const token = "lesson:" + lesson.id + ":" + lesson.checks.length;
  for (const q of await availableRecovery(actor.id, pool, token)) {
    if (await claimRecovery(actor.id, q.id, token)) {
      lesson.checks.push({ id: q.id, issued: now });
      return;
    }
  }
  reject("Insufficient evidence. No fresh checks remain for this skill.", 409);
}

export async function teachingEvidence(
  id: string,
  actor: Account,
  input?: Input,
) {
  return editClassroom<TeachingData>(
    id,
    async (room: AcademicRoom) => {
      const role = await roleFor(room, actor);
      if (role === "teacher") await requireFeature(actor, "analytics.advanced");
      if (role === "student") await requireFeature(actor, "mastery.recovery");
      if (!input)
        return { changed: false, result: await view(room, actor, role) };
      const { state, byId, rows, samples, active } = current(room, actor, role);
      const now = Date.now();
      const action = input.action;
      if (action === "sample" || action === "attach") {
        if (role !== "teacher") return forbidden();
        const source = byId.get(String(input.submission)) ?? stale();
        if (action === "sample") {
          const grant = active.find((g) => g.id === input.grant) ?? forbidden();
          if (!(await validInstructor(grant.staffId))) return forbidden();
          if (
            samples.some(
              (s) =>
                s.submission === source.id &&
                (s.decision || active.some((g) => g.id === s.grant)),
            )
          )
            return stale();
          state.samples.push({
            id: randomUUID(),
            submission: source.id,
            grant: grant.id,
            peer: grant.staffId,
            owner: actor.id,
            rubric: rubricVersion,
            prior: source.teacherRubric,
            opened: now,
            scores: {},
          });
        } else {
          if (
            room.assignments.find((a) => a.id === source.assignmentId)?.kind !==
            "assignment"
          )
            return stale();
          const question =
            source.review.find((q) => questionVersion(q) === input.version) ??
            stale();
          const skill = reviewSkill(question);
          if (
            !skill ||
            !independent(question) ||
            question.isCorrect ||
            rows.some(
              (r) =>
                r.lesson.learner === source.studentId &&
                r.lesson.skill === skill &&
                ((r.lesson.version ===
                  originalVersion(room, source.id, question) &&
                  r.lesson.submission === source.id) ||
                  (!r.corrected && !outcome(r.lesson, r.source).verified)),
            )
          )
            return stale();
          state.lessons.push({
            id: randomUUID(),
            submission: source.id,
            learner: source.studentId,
            version: originalVersion(room, source.id, question),
            skill,
            assigned: now,
            level: input.level === "advanced" ? "advanced" : "standard",
            instruction: shortText(input.instruction, 1200),
            checks: [],
          });
        }
      } else if (action === "score" || action === "decide") {
        if (role === "student") return forbidden();
        const sample = samples.find((s) => s.id === input.id) ?? forbidden();
        if (
          sample.decision ||
          !active.some(
            (g) => g.id === sample.grant && g.staffId === sample.peer,
          ) ||
          !(await validInstructor(sample.peer))
        )
          return forbidden();
        if (action === "score") {
          if (sample.scores[actor.id]) return stale();
          try {
            sample.scores[actor.id] = validateRubric({ scores: input.scores });
          } catch {
            reject("Choose an integer from 0 to 4 for each criterion.");
          }
        } else {
          if (role !== "teacher" || !releaseScores(sample)) return forbidden();
          const selected = input.selected;
          if (
            selected !== "keep" &&
            selected !== "owner" &&
            selected !== "peer"
          )
            reject("Choose a review decision.");
          sample.decision = {
            time: now,
            by: actor.id,
            selected,
            reason: shortText(input.reason, 600),
          };
        }
      } else if (
        action === "complete" ||
        action === "draw" ||
        action === "answer"
      ) {
        if (role !== "student") return forbidden();
        const { lesson, source, corrected } =
          rows.find((r) => r.lesson.id === input.id) ?? forbidden();
        if (corrected) return stale();
        if (lesson.level === "advanced")
          await requireFeature(actor, "analytics.advanced");
        const progress = outcome(lesson, source);
        const last = lesson.checks.at(-1);
        if (action === "complete") {
          if (lesson.completed) return stale();
          lesson.completed = now;
        } else if (action === "draw") {
          if (
            !lesson.completed ||
            progress.verified ||
            (last && !last.answer) ||
            input.attempt !== lesson.checks.length
          )
            return stale();
          if (
            progress.checkAfter &&
            progress.correct >= progress.required - 1 &&
            now < progress.checkAfter
          )
            reject(
              "The independent check opens 48 hours after your first correct answer.",
              409,
            );
          await draw(lesson, actor, now);
        } else {
          if (!last || last.answer || last.id !== input.question)
            return stale();
          const question =
            masteryQuestions.find((q) => q.id === last.id) ?? stale();
          if ((await catalogExclusions()).has("question:" + last.id))
            return stale();
          if (
            typeof input.selected !== "number" ||
            !Number.isInteger(input.selected) ||
            input.selected < 0 ||
            input.selected >= question.options.length ||
            !["independent", "assisted", "guess"].includes(
              String(input.method),
            ) ||
            typeof input.method !== "string"
          )
            reject("Choose an answer and state how you worked.");
          const item = gradeClassroomAnswer(question, input.selected, false);
          last.answer = {
            at: now,
            item: {
              ...item,
              assisted: input.method === "assisted" || input.assisted === true,
              guessed: input.method === "guess" || input.guessed === true,
            },
          };
        }
      } else reject("Choose a valid classroom action.");
      room.teachingEvidence = state;
      return { changed: true, result: await view(room, actor, role) };
    },
    async (previous) => {
      const current = await loggedInAccount();
      if (current?.id !== actor.id || current.role !== actor.role)
        return forbidden();
      await roleFor(previous, current);
    },
  );
}
