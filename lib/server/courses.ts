import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { getRoomForUser, userClassrooms } from "../classrooms";
import { activeQuestions, publicQuestion } from "../questions";
import { gradePractice } from "../scoring";
import { hasCenterEnrollmentConsent } from "../domain/center-management";
import { CONCEPT_LESSONS, conceptLessonSkill } from "../domain/concepts";
import {
  cleanTemplate,
  courseLock,
  configureInstitutional,
  courseText,
  openingDates,
  type CourseActivity,
  type CourseResult,
  type CourseSource,
  type CourseTemplate,
  type CourseView,
  type LearnerActivity,
  type PortfolioItem,
} from "../domain/courses";
import { resolvedAccountRole, type Account } from "./auth/accounts";
import { ApplicationError, reject } from "./errors";
import { catalogExclusions } from "./catalog-review";
import { approvedCourse, approvedCourses } from "./resources";
import { kvCompareAndSet, kvGet, kvSetNX } from "./storage";

type Input = Record<string, unknown>;
type Delivery = CourseTemplate & {
  id: string;
  roomId: string;
  itemId: string;
  version: number;
  source?: CourseSource;
  opens: string[];
  selections: { ids: string[]; fingerprint: string }[];
  withdrawn?: boolean;
};
type Portfolio = {
  revision: number;
  portfolio: PortfolioItem[];
  assigned: Delivery[];
};
type Progress = Record<string, CourseResult>;
const portfolioKey = (uid: string) => "course-portfolio:v1:" + uid;
const progressKey = (student: string, delivery: string) =>
  "course-work:v1:" + student + ":" + delivery;
const read = async (uid: string) =>
  (await kvGet<Portfolio>(portfolioKey(uid))) ?? {
    revision: 0,
    portfolio: [],
    assigned: [],
  };
const today = () => new Date().toISOString().slice(0, 10);
const fingerprint = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const conflict = () =>
  reject("The sequence changed. Reload courses and try again.", 409);
const byId = new Map(activeQuestions.map((q) => [q.id, q]));
const lessons = new Map(CONCEPT_LESSONS.map((l) => [l.id, l]));

function itemFor(state: Portfolio, id: unknown, version: unknown) {
  const item = state.portfolio.find((p) => p.id === id);
  if (!item || item.version !== version) return conflict();
  return item;
}

export async function shareableCourses(accountId: string) {
  return (await read(accountId)).portfolio
    .filter((item) => !item.source)
    .map(({ id, title, version }) => ({ id, title, version }));
}
export async function courseTemplate(
  accountId: string,
  id: string,
  version: number,
): Promise<CourseTemplate> {
  const item = itemFor(await read(accountId), id, version);
  if (item.source)
    reject("Institutional sequences cannot be redistributed.", 403);
  return cleanTemplate(item);
}

async function ownedRoom(actor: Account, id: unknown) {
  if (actor.role !== "instructor" || typeof id !== "string")
    reject("Choose your classroom.", 403);
  const { role } = await getRoomForUser(id, actor);
  if (role !== "teacher")
    reject("Only the classroom owner can assign sequences.", 403);
  return id;
}

async function available(actor: Account, source?: CourseSource) {
  if (!source) return true;
  try {
    await approvedCourse(actor, source.roomId, source.templateId);
    return true;
  } catch (e) {
    if (
      e instanceof ApplicationError &&
      [400, 403, 404, 409, 410].includes(e.status)
    )
      return false;
    throw e;
  }
}

function selectMaterials(activities: CourseActivity[], excluded: Set<string>) {
  const used = new Set<string>();
  return activities.map((a) => {
    if (a.kind === "lesson") {
      const lesson = CONCEPT_LESSONS.find(
        (l) =>
          conceptLessonSkill(l) === a.skill && !excluded.has("lesson:" + l.id),
      );
      if (!lesson)
        reject(
          "A lesson is unavailable for this skill. Change the activity before assigning.",
        );
      return { ids: [lesson.id], fingerprint: fingerprint(lesson) };
    }
    const pool = activeQuestions.filter(
      (q) =>
        q.skill === a.skill &&
        !q.retired &&
        (q.rights === "original" || q.rights === "authorized") &&
        !excluded.has("question:" + q.id),
    );
    // Keep a quiz distinct from earlier practice in the same sequence.
    const selected = pool.filter((q) => !used.has(q.id)).slice(0, a.count);
    if (selected.length !== a.count)
      reject(
        "Too few distinct questions for this skill. Reduce the question count or choose another skill.",
      );
    selected.forEach((q) => used.add(q.id));
    return {
      ids: selected.map((q) => q.id),
      fingerprint: fingerprint(selected),
    };
  });
}

async function edit(actor: Account, input: Input) {
  const old = await read(actor.id);
  if (old.revision !== input.revision) conflict();
  const next = structuredClone(old);
  const { action, id, version } = input;
  const append = (
    template: CourseTemplate,
    collection: string,
    source?: CourseSource,
  ) => {
    if (next.portfolio.length >= 60)
      reject("Remove an unused sequence before adding another.");
    next.portfolio.unshift({
      ...template,
      id: randomUUID(),
      version: 1,
      collection,
      ...(source && { source }),
    });
  };
  if (action === "import") {
    const roomId = await ownedRoom(actor, input.roomId);
    const templateId = courseText(input.templateId, 200, 1);
    const template = await approvedCourse(actor, roomId, templateId);
    append(cleanTemplate(template), "Center templates", { roomId, templateId });
  } else if (action === "withdraw") {
    const delivery = next.assigned.find((d) => d.id === id && !d.withdrawn);
    if (!delivery) return conflict();
    await ownedRoom(actor, delivery.roomId);
    delivery.withdrawn = true;
  } else if (action === "save" && id === undefined) {
    append(cleanTemplate(input.template), courseText(input.collection, 60, 1));
  } else {
    const item = itemFor(next, id, version);
    if (item.source) {
      await ownedRoom(actor, item.source.roomId);
      if (!(await available(actor, item.source)))
        reject("The center withdrew this template.", 403);
    }
    if (action === "save") {
      const template = cleanTemplate(input.template);
      if (item.source) configureInstitutional(item, template);
      Object.assign(item, template, {
        collection: courseText(input.collection, 60, 1),
        version: item.version + 1,
      });
    } else if (action === "duplicate") {
      append(
        { ...cleanTemplate(item), title: item.title.slice(0, 93) + " (copy)" },
        item.collection,
        item.source,
      );
    } else if (action === "remove") {
      next.portfolio = next.portfolio.filter((p) => p.id !== item.id);
    } else if (action === "assign") {
      const roomId = await ownedRoom(actor, input.roomId);
      if (item.source && item.source.roomId !== roomId)
        reject("This template is approved for another classroom.", 403);
      if (next.assigned.length >= 120)
        reject(
          "The assignment limit has been reached. Existing work is preserved.",
        );
      if (
        next.assigned.some(
          (a) =>
            !a.withdrawn &&
            a.itemId === item.id &&
            a.version === item.version &&
            a.roomId === roomId,
        )
      )
        reject("This version is already assigned to this classroom.", 409);
      const selections = selectMaterials(
        item.activities,
        await catalogExclusions(),
      );
      next.assigned.unshift({
        ...cleanTemplate(item),
        selections,
        roomId,
        itemId: item.id,
        version: item.version,
        id: randomUUID(),
        opens: openingDates(item, input.opens, today()),
        ...(item.source && { source: item.source }),
      });
    } else reject("Choose a course action.");
  }
  const key = portfolioKey(actor.id);
  next.revision++;
  if (
    !(await (old.revision
      ? kvCompareAndSet(key, old, next)
      : kvSetNX(key, next)))
  )
    conflict();
}

function material(delivery: Delivery, index: number, excluded: Set<string>) {
  const { ids, fingerprint: expected } = delivery.selections[index];
  if (delivery.activities[index].kind === "lesson") {
    const lesson = lessons.get(ids[0]);
    if (
      !lesson ||
      excluded.has("lesson:" + lesson.id) ||
      fingerprint(lesson) !== expected
    )
      return null;
    const { title, summary, rule, example } = lesson;
    return { lesson: { title, summary, rule, example } };
  }
  const questions = ids.map((id) => byId.get(id)!);
  if (
    questions.some((q) => !q || excluded.has("question:" + q.id)) ||
    fingerprint(questions) !== expected
  )
    return null;
  return { questions };
}

async function classroomForLearner(actor: Account, roomId: string) {
  const { room, role } = await getRoomForUser(roomId, actor);
  if (role !== "student")
    reject("Only enrolled students can complete sequences.", 403);
  const owner = await kvGet<Account>("user:" + room.teacherId);
  if (
    !owner ||
    owner.suspended ||
    owner.deletedAt ||
    owner.emailVerificationRequired ||
    (await resolvedAccountRole(owner)) !== "instructor"
  )
    return null;
  return {
    owner: { ...owner, role: "instructor" as const },
    consented: room.members.some(
      (m) => m.id === actor.id && hasCenterEnrollmentConsent(room, m),
    ),
  };
}

async function complete(actor: Account, input: Input, excluded: Set<string>) {
  if (input.action !== "complete" || typeof input.roomId !== "string")
    reject("Student access only.", 403);
  const classroom = await classroomForLearner(actor, input.roomId);
  if (!classroom) reject("The instructor is unavailable.", 403);
  const { owner, consented } = classroom;
  const delivery = (await read(owner.id)).assigned.find(
    (d) => d.roomId === input.roomId && d.id === input.id && !d.withdrawn,
  );
  if (
    !delivery ||
    (delivery.source && !consented) ||
    !(await available(owner, delivery.source))
  )
    reject("This course is unavailable.", 403);
  const index = delivery.activities.findIndex((a) => a.id === input.activityId);
  const a = delivery.activities[index];
  if (!a) reject("Choose an activity.");
  const key = progressKey(actor.id, delivery.id);
  const old = await kvGet<Progress>(key);
  if (old?.[a.id]) return; // A retry cannot replace a grade.
  if (courseLock(a, delivery.opens[index], old ?? {}, today()))
    reject("Complete prerequisites and check the opening date.", 403);
  const content = material(delivery, index, excluded);
  if (!content) reject("This activity is under review.", 403);
  const result: CourseResult = { completedAt: new Date().toISOString() };
  if (content.questions) {
    const answers = input.answers;
    if (
      !Array.isArray(answers) ||
      answers.length !== a.count ||
      answers.some(
        (answer, i) =>
          !Number.isInteger(answer) ||
          answer < 0 ||
          answer >= content.questions[i].options.length,
      )
    )
      reject("Choose one answer per question.");
    const grade = gradePractice(
      content.questions,
      content.questions.map((q, i) => ({ id: q.id, answer: answers[i] })),
    );
    result.correct = grade.correct;
    result.review = grade.review;
  }
  const next = { ...old, [a.id]: result };
  if (!(await (old ? kvCompareAndSet(key, old, next) : kvSetNX(key, next))))
    conflict();
}

function learnerStep(
  delivery: Delivery,
  index: number,
  progress: Progress,
  excluded: Set<string>,
): LearnerActivity {
  const a = delivery.activities[index],
    opens = delivery.opens[index],
    result = progress[a.id];
  const base = { ...a, opens };
  if (result) return { ...base, result };
  const locked = courseLock(a, opens, progress, today());
  if (locked) return { ...base, locked };
  const content = material(delivery, index, excluded);
  if (!content) return { ...base, locked: "Unavailable for review" };
  if (content.lesson) return { ...base, lesson: content.lesson };
  return { ...base, questions: content.questions.map(publicQuestion) };
}

export async function courseDesk(
  actor: Account,
  input?: Input,
): Promise<CourseView> {
  if (actor.role !== "student" && actor.role !== "instructor")
    reject("Only instructors and their students can access courses.", 403);
  if (actor.role === "instructor" && input) await edit(actor, input);
  const excluded =
    actor.role === "student" ? await catalogExclusions() : new Set<string>();
  if (actor.role === "student" && input) await complete(actor, input, excluded);
  const rooms = (await userClassrooms(actor)).filter(
    (r) => r.status === "approved",
  );
  const view: CourseView = {
    revision: 0,
    portfolio: [],
    rooms: [],
    assigned: [],
  };
  view.rooms = await Promise.all(
    rooms.map(async ({ id, name }) => ({
      id,
      name,
      templates:
        actor.role === "instructor" ? await approvedCourses(actor, id) : [],
    })),
  );
  if (actor.role === "instructor") {
    const state = await read(actor.id);
    view.revision = state.revision;
    const currentSource = ({ source }: { source?: CourseSource }) =>
      !source ||
      view.rooms.some(
        (r) =>
          r.id === source.roomId &&
          r.templates.some((t) => t.id === source.templateId),
      );
    view.portfolio = state.portfolio.filter(currentSource);
    view.assigned = state.assigned
      .filter(currentSource)
      .filter((d) => !d.withdrawn && rooms.some((r) => r.id === d.roomId))
      .map(
        ({ id, roomId, title, description, version, activities, opens }) => ({
          id,
          roomId,
          title,
          description,
          version,
          activities: activities.map((a, i) => ({ ...a, opens: opens[i] })),
        }),
      );
  } else {
    const classroomCourses = await Promise.all(
      rooms.map(async (room) => {
        const classroom = await classroomForLearner(actor, room.id);
        if (!classroom) return [];
        const { owner, consented } = classroom;
        const list = (await read(owner.id)).assigned.filter(
          (d) => d.roomId === room.id && !d.withdrawn,
        );
        const accepted = await Promise.all(
          list.map(async (d) => {
            if ((d.source && !consented) || !(await available(owner, d.source)))
              return [];
            const progress =
              (await kvGet<Progress>(progressKey(actor.id, d.id))) ?? {};
            return [
              {
                id: d.id,
                roomId: room.id,
                title: d.title,
                description: d.description,
                version: d.version,
                activities: d.activities.map((_, i) =>
                  learnerStep(d, i, progress, excluded),
                ),
              },
            ];
          }),
        );
        return accepted.flat();
      }),
    );
    view.assigned = classroomCourses.flat();
  }
  return view;
}
