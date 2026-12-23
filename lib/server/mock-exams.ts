import { miniHolds } from "./active-mini-exams";
import { miniExamQuestions } from "./mini-exams";
import { catalogExclusions } from "./catalog-review";
import "server-only";
import { examChoices,examNumeric,sectionChoices,sectionNumeric } from "./exam-bank";
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { activeQuestions, legacyActiveQuestions, questions, publicQuestion } from "../questions";
import { satExamMathInputQuestions } from "../domain/math-response";
import { activeMathResponseQuestions } from "./sat-math-content";
import {
  cloudEnabled,
  kvGet,
  kvSet,
  kvCompareAndSet,
  rateLimited,
} from "./storage";
import {
  createExamStartLimiter,
  mutateExamSnapshot,
  completeExam,
  createExamQuestionSets,
  createMixedExamQuestionSets,
  selectAdaptiveMixedMathQuestions,
  gradeExamModule,
  examModules,
  isMiniExam,
  selectAdaptiveQuestions,
  validateExamAnswers,
  scheduledSatBreak,
  breakCanResume,
} from "../domain/mock-exams";
import type {
  ExamFormat,
  MockExamModuleResult,
  MockExamResult,
  MockExamView,
  PublishedSatAttempt,
} from "../domain/exam-types";
import { examCompletions } from "./exam-completions";
import { ExamCompletionUnavailableError } from "./exam-completion-store";
import { publicSatForm,isSatFormModuleIndex,type CuratedSatForm } from "../domain/published-sat-forms";

interface ExamSession {
  /** New attempts belong to the authenticated student; 24h legacy attempts
   * without this field keep token-based access for signed-in students. */
  ownerId?: string;
  format?: ExamFormat;
  publishedForm?: PublishedSatAttempt;
  contentEdition?: "mini-v1" | "phase3" | "exam-v1" | "sections-v1";
  /** Versioned opt-in: pre-upgrade sessions never gain a surprise break. */
  breakMode?: "sat-10m";
  mathInputMode?: "mixed-v1";
  /** While present, Math questions remain hidden and its timer has not started. */
  breakUntil?: string;
  id: string;
  tokenHash: string;
  startedAt: string;
  expiresAt: number;
  moduleIndex: number;
  moduleStartedAt: string;
  guessedIds?: string[];
  answeredAt?: Record<string,string>;
  extended?:boolean;
  questionSets: string[][];
  /** Freeze the eligible pool when the attempt begins, including adaptive draws. */
  withheld?:string[];
  answers: Record<string, number | string>;
  modules: MockExamModuleResult[];
  result: MockExamResult | null;
}
function choicesFor(session: ExamSession) {
  if(session.contentEdition==="sections-v1") return sectionChoices;
  return session.contentEdition==="exam-v1" ? examChoices : questions;
}
function numericQuestionsFor(session: ExamSession) {
  if (session.mathInputMode !== "mixed-v1") return [];
  if(session.contentEdition==="sections-v1") return sectionNumeric;
  if(session.contentEdition==="exam-v1") return examNumeric;
  return session.contentEdition === "phase3"
    ? activeMathResponseQuestions
    : satExamMathInputQuestions;
}
const SESSION_SECONDS = 60 * 60 * 24;
// Route bundles and development recompiles share the same process-local fallback.
const runtime = globalThis as typeof globalThis & {
  __satStudioExamStartLimiter?: ReturnType<typeof createExamStartLimiter>;
  __satStudioExamRequestLimiter?: ReturnType<typeof createExamStartLimiter>;
  __satStudioExamStartIpLimiter?: ReturnType<typeof createExamStartLimiter>;
  __satStudioExamRequestIpLimiter?: ReturnType<typeof createExamStartLimiter>;
  __satStudioMockExams?: {
    memory: Map<string, ExamSession>;
    pending: Map<string, Promise<unknown>>;
  };
};
const state = (runtime.__satStudioMockExams ??= {
  memory: new Map<string, ExamSession>(),
  pending: new Map<string, Promise<unknown>>(),
});
const { memory, pending } = state;
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const storageKey = (id: string) => "mock-exam:" + id;
const limitStart = (runtime.__satStudioExamStartLimiter ??=
  createExamStartLimiter());
const limitStartIp = (runtime.__satStudioExamStartIpLimiter ??=
  createExamStartLimiter(1000));
export async function isMockExamStartLimited(address: string, userId: string) {
  const account = digest(userId), ip = digest(address);
  return cloudEnabled
    ? await rateLimited("exam-start-user:" + account, 10, 3600) ||
      await rateLimited("exam-start-ip:" + ip, 1000, 3600)
    : limitStart(account) || limitStartIp(ip);
}
const limitRequest = (runtime.__satStudioExamRequestLimiter ??=
  createExamStartLimiter(3000, 3_600_000, 10000));
const limitRequestIp = (runtime.__satStudioExamRequestIpLimiter ??=
  createExamStartLimiter(60000, 3_600_000, 10000));
export async function isMockExamRequestLimited(address: string, userId: string) {
  const account = digest(userId), ip = digest(address);
  return cloudEnabled
    ? await rateLimited("exam-request-user:" + account, 3000, 3600) ||
      await rateLimited("exam-request-ip:" + ip, 60000, 3600)
    : limitRequest(account) || limitRequestIp(ip);
}
export class MockExamOverloadError extends Error {}
/** A missing, expired, incorrectly signed or foreign-owned exam is equally unavailable. */
export class MockExamUnavailableError extends Error {}
function assertCapabilityFormat(id: string, token: string) {
  if (!/^[a-f0-9-]{36}$/i.test(id) || !/^[a-f0-9]{64}$/i.test(token))
    throw new MockExamUnavailableError("This exam session is unavailable.");
}
async function persist(session: ExamSession) {
  if (cloudEnabled)
    await kvSet(storageKey(session.id), session, SESSION_SECONDS);
  else {
    memory.set(session.id, structuredClone(session));
    if (memory.size > 1000) memory.delete(memory.keys().next().value!);
  }
}
async function load(id: string, token: string, authenticatedUserId: string) {
  assertCapabilityFormat(id, token);
  const session = cloudEnabled
    ? await kvGet<ExamSession>(storageKey(id))
    : memory.get(id);
  if (!session || (session.expiresAt < Date.now() &&
      !(session.result && session.ownerId === authenticatedUserId)))
    throw new MockExamUnavailableError(
      "This exam session expired. Local sessions also expire when the server restarts; please start another mock.",
    );
  if (
    !timingSafeEqual(
      Buffer.from(session.tokenHash, "hex"),
      Buffer.from(digest(token), "hex"),
    )
  )
    throw new MockExamUnavailableError("This exam session is unavailable.");
  // Owner ID is never accepted from the client and never appears in views.
  if (session.ownerId && session.ownerId !== authenticatedUserId)
    throw new MockExamUnavailableError("This exam session is unavailable.");
  return structuredClone(session);
}
function view(session: ExamSession): MockExamView {
  const format = session.format ?? "compact";
  const definitions = examModules(format,session.publishedForm?.moduleIndex,session.publishedForm?.section);
  const module = definitions[session.moduleIndex];
  const onBreak = Boolean(session.breakUntil);
  return {
    format,
    ...(session.publishedForm?{publishedForm:session.publishedForm}:{}),
    id: session.id,
    startedAt: session.startedAt,
    serverNow: new Date().toISOString(),
    ...(session.breakUntil ? { breakUntil: session.breakUntil } : {}),
    moduleIndex: session.moduleIndex,
    totalModules: definitions.length,
    completedModules: session.modules.map(({ title, correct, total }) => ({
      title,
      // Showing partial scores during an active adaptive exam misrepresents test-day flow.
      correct: session.result ? correct : null,
      total,
    })),
    module: module && !onBreak
      ? {
          title: module.title,
          section: module.section,
          deadline: new Date(
            Date.parse(session.moduleStartedAt) + module.durationSeconds * (session.extended ? 1500 : 1000),
          ).toISOString(),
          durationSeconds: module.durationSeconds*(session.extended?1.5:1),
          ...(session.extended?{extended:true}:{}),
          questions: session.questionSets[session.moduleIndex].map(id => {
            const numeric = numericQuestionsFor(session).find(q => q.id === id);
            if (numeric) return {
              id: numeric.id, section: "math" as const,
              category: numeric.category, skill: numeric.skill, difficulty: numeric.difficulty ?? "Medium",
              passage: "", prompt: numeric.prompt, options: [],
              answerType: "numeric" as const,
            };
            const choice = choicesFor(session).find(q => q.id === id);
            if (!choice) throw Error("Exam question is unavailable.");
            return publicQuestion(choice);
          }),
          answers: session.answers,
          answeredAt:session.answeredAt??{},
          guessedIds:session.guessedIds??[],
        }
      : null,
    result: session.result,
  };
}
/** Serialize mutations in this server instance; module indexes also make resubmission idempotent. */
async function locked<T>(id: string, operation: () => Promise<T>): Promise<T> {
  if (!pending.has(id) && pending.size >= 1000)
    throw new MockExamOverloadError(
      "The exam service is busy. Please retry shortly.",
    );
  const prior = pending.get(id) ?? Promise.resolve();
  const next = prior.catch(() => {}).then(operation);
  pending.set(id, next);
  try {
    return await next;
  } finally {
    if (pending.get(id) === next) pending.delete(id);
  }
}
export async function startMockExam(format: ExamFormat, ownerId: string, form:CuratedSatForm|undefined, standaloneModule:number|undefined,section:"rw"|"math"|undefined, consumeMini:()=>Promise<unknown>) {
  const holds = await catalogExclusions();
  if (form && holds.has("exam:"+form.id)) throw Error("This form is under review. Choose another form.");
  const available=(q:{id:string})=>!holds.has("question:"+q.id);
  const choices=examChoices.filter(available), numeric=examNumeric.filter(available);
  const withheld=[...examChoices,...examNumeric].filter(q=>!available(q)).map(q=>q.id);
  const reserved=form?.id.startsWith("studio-sections-");
  if(reserved && !section)throw Error("Choose a complete subject section.");
  if(section && (!form || standaloneModule!==undefined)) throw Error("Invalid SAT section.");
  if((form&&format!=="sat-practice")||(standaloneModule!==undefined&&(!form||!isSatFormModuleIndex(standaloneModule))))
    throw Error("Invalid SAT form selection.");
  const publishedForm:PublishedSatAttempt|undefined=form?{form:publicSatForm(form),...(section?{section}:{}),...(standaloneModule!==undefined?{moduleIndex:standaloneModule}:{})}:undefined;
  const mini = isMiniExam(format) ? await miniExamQuestions(ownerId, format, holds) : null;
  if (mini) {
    const [module] = examModules(format);
    const eligible = new Set(activeQuestions.filter(q => q.section === module.section && available(q)).map(q => q.id));
    if (mini.length !== 1 || mini[0].length !== module.count ||
        new Set(mini[0]).size !== module.count || mini[0].some(id => !eligible.has(id)))
      throw Error("Your mini exam is unavailable. Refresh your skill recommendations.");
  }
  const now = new Date().toISOString(),
    accessToken = randomBytes(32).toString("hex");
  const session: ExamSession = {
    ownerId,
    format,
    contentEdition: mini ? "mini-v1" : reserved?"sections-v1":"exam-v1",
    ...(publishedForm?{publishedForm}:{}),
    ...((format === "sat-practice" || format === "sat-adaptive")&&standaloneModule===undefined && !section ? { breakMode: "sat-10m" as const } : {}),
    ...((format === "sat-practice" || format === "sat-adaptive") ? { mathInputMode: "mixed-v1" as const } : {}),
    id: randomUUID(),
    tokenHash: digest(accessToken),
    startedAt: now,
    expiresAt: Date.now() + SESSION_SECONDS * 1000,
    moduleIndex: 0,
    moduleStartedAt: now,
    ...(withheld.length?{withheld}:{}),
    questionSets: mini ?? (form
      ? (section?form.questionSets.slice(section==="rw"?0:2,section==="rw"?2:4):standaloneModule===undefined?form.questionSets:[form.questionSets[standaloneModule]]).map(set=>[...set])
      : format === "sat-practice" || format === "sat-adaptive"
      ? createMixedExamQuestionSets(choices, numeric, Math.random, format)
      : createExamQuestionSets(choices, Math.random, format)),
    answers: {},
    modules: [],
    result: null,
  };
  if (mini) {
    // Reserve through the longest permitted duration, including a possible
    // extension. Abandoned attempts age out without a browser callback.
    const duration = examModules(format)[0].durationSeconds;
    await miniHolds.update(ownerId, session.id, {
      ids: mini[0], until: Date.parse(now) + duration * 1500,
    });
  }
  try {
    if (mini) await consumeMini();
    await persist(session);
  } catch (error) {
    if (mini) await releaseMini(ownerId, session.id);
    throw error;
  }
  return { accessToken, exam: view(session) };
}

async function releaseMini(ownerId: string, id: string) {
  // Cleanup is best effort. A transient error must not turn a confirmed
  // submission into a failed submission. The hold also has a hard deadline.
  try { await miniHolds.update(ownerId, id); }
  catch { console.warn("Mini exam question release delayed."); }
}
export async function getMockExam(id: string, token: string, authenticatedUserId: string) {
  const session = await load(id, token, authenticatedUserId);
  if (session.result && cloudEnabled) {
    try {
      // Also upgrades a still-existing legacy completion to durable ownership.
      if (!await examCompletions.commit(authenticatedUserId, session, session))
        throw new ExamCompletionUnavailableError();
      await examCompletions.recoverOne(authenticatedUserId, session.id);
    } catch { throw new ExamCompletionUnavailableError(); }
  }
  if (session.result && isMiniExam(session.format)) await releaseMini(authenticatedUserId, id);
  return view(session);
}
export async function updateMockExam(
  id: string,
  token: string,
  input: Record<string, unknown>,
  authenticatedUserId: string,
) {
  assertCapabilityFormat(id, token);
  const updated = await locked(id, () =>
    mutateExamSnapshot(
      () => load(id, token, authenticatedUserId),
      (session) => {
        const format = session.format ?? "compact";
        const definitions = examModules(format,session.publishedForm?.moduleIndex,session.publishedForm?.section);
        if (
          !Number.isInteger(input.moduleIndex) ||
          Number(input.moduleIndex) < 0 ||
          Number(input.moduleIndex) >= definitions.length
        )
          throw Error("Invalid exam module.");
        if (Number(input.moduleIndex) < session.moduleIndex)
          return { value: view(session) };
        if (input.moduleIndex !== session.moduleIndex || session.result)
          throw Error("This exam module is not active.");
        if (input.action === "resume") {
          if (!session.breakUntil) return { value: view(session) };
          if (!breakCanResume(session.breakUntil))
            throw Error("The scheduled 10-minute break has not finished.");
          delete session.breakUntil;
          // The Math module clock begins on explicit resume, not during the break.
          session.moduleStartedAt = new Date().toISOString();
          return { replacement: session, value: view(session) };
        }
        if (input.action !== "save" && input.action !== "save-one" &&
            input.action !== "recover-one" && input.action !== "extend" && input.action !== "mark-guess" && input.action !== "submit")
          throw Error("Unknown exam action.");
        if (session.breakUntil)
          throw Error("Finish the scheduled break and resume Math first.");
        const module = definitions[session.moduleIndex],
          now = Date.now();
        const deadline =
          Date.parse(session.moduleStartedAt) + module.durationSeconds * (session.extended ? 1500 : 1000);
        if(input.action==="extend"){
          // The route rechecks the signed-in account’s approval on every request.
          if(session.extended)return {value:view(session)};
          if(now>=deadline)throw Error("The deadline has passed.");
          session.extended=true;
          return {replacement:session,value:view(session)};
        }
        // A background tab may still be counting down the original deadline.
        if(input.action==="submit" && input.auto===true && now<deadline)
          return {value:view(session)};
        if (now < deadline) {
          const previousAnswers=session.answers;
          const assigned = session.questionSets[session.moduleIndex].map(id => {
            const choice = choicesFor(session).find(q => q.id === id);
            const numeric = numericQuestionsFor(session).find(q => q.id === id);
            const item = choice ?? numeric;
            if (!item) throw Error("Exam question is unavailable.");
            return item;
          });
          if (input.action==="mark-guess") {
            const id=input.questionId;
            if(typeof id!=="string" || !assigned.some(q=>q.id===id) || typeof input.guessed!=="boolean")
              throw Error("Invalid guess marker.");
            const guesses=new Set(session.guessedIds);
            if (input.guessed) guesses.add(id);
            else guesses.delete(id);
            session.guessedIds=[...guesses];
          } else if (input.action === "save-one" || input.action === "recover-one") {
            // Patch just one assigned question; never erase other saved answers.
            const changed = validateExamAnswers(assigned, [{
              id: input.questionId,
              answer: input.answer,
            }]);
            if (input.action === "save-one" && Object.hasOwn(input,"expectedAnswer")) {
              const questionId = input.questionId as string;
              const actual = session.answers[questionId] ?? null;
              if (actual !== input.expectedAnswer && actual !== changed[questionId])
                throw Error("Another device changed this answer. Reload to compare saved answers.");
            }
            if (input.action === "recover-one") {
              // Browser recovery is conditional: it cannot overwrite a newer
              // answer from another tab after the recovery prompt was shown.
              // Absence of expectedAnswer explicitly means "previously blank".
              const questionId = input.questionId as string;
              const wasSaved = Object.hasOwn(session.answers, questionId);
              const expectedSaved = Object.hasOwn(input, "expectedAnswer");
              if (wasSaved !== expectedSaved ||
                  (wasSaved && session.answers[questionId] !== input.expectedAnswer))
                throw Error("Saved exam answer changed in another tab. Review the latest server copy before restoring.");
            }
            session.answers = { ...session.answers, ...changed };
          } else {
            // Older clients may send a full snapshot. During submission,
            // retain valid server-confirmed answers not present in a partial
            // browser snapshot, rather than silently deleting them.
            // Explicit -1 / empty numeric input still clears an answer.
            const checked = validateExamAnswers(assigned, input.answers);
            if (input.expectedAnswers !== undefined) {
              const expected = input.expectedAnswers;
              if (!expected || typeof expected!=="object" || Array.isArray(expected))
                throw Error("Invalid saved-answer snapshot.");
              for (const [questionId,value] of Object.entries(checked)) {
                const previous = (expected as Record<string,unknown>)[questionId];
                if (previous !== session.answers[questionId] && value !== session.answers[questionId])
                  throw Error("Saved answers changed on another device. Reload before submitting.");
              }
            }
            session.answers = { ...session.answers, ...checked };
          }
          for(const [questionId,value] of Object.entries(session.answers)){
            if(value===previousAnswers[questionId])continue;
            session.answeredAt??={};
            if(value===-1||String(value).trim()==="") delete session.answeredAt[questionId];
            else session.answeredAt[questionId]=new Date(now).toISOString();
          }
        }
        if (input.action !== "submit" && now >= deadline)
          return { value: view(session) };
        // Late payloads cannot change answers. Only answers saved before the deadline are graded.
        if (input.action === "submit") {
          const seconds = Math.floor(
            (now - Date.parse(session.moduleStartedAt)) / 1000,
          );
          session.modules.push(
            gradeExamModule(
              choicesFor(session),
              session.questionSets[session.moduleIndex],
              session.answers,
              session.moduleIndex,
              seconds,
              now >= deadline,
              format,
              numericQuestionsFor(session),
              session.publishedForm?.moduleIndex,
              session.publishedForm?.section,
            ),
          );
          for (const answer of session.modules.at(-1)!.review) {
            if (session.guessedIds?.includes(answer.id)) answer.guessed=true;
            if (session.answeredAt?.[answer.id]) answer.answeredAt=session.answeredAt[answer.id];
          }
          delete session.answeredAt;
          if(session.extended){
            const result=session.modules.at(-1)!;
            result.extended=true;
            result.seconds=Math.max(0,Math.min(seconds,module.durationSeconds*1.5));
            delete session.extended;
          }
          delete session.guessedIds;
          if ((format === "adaptive-practice" || format === "sat-adaptive") && (session.moduleIndex === 0 || session.moduleIndex === 2)) {
            const firstModule = session.modules[session.modules.length - 1];
            const eligible=(q:{id:string})=>!session.withheld?.includes(q.id);
            const choiceBank = session.contentEdition === "exam-v1" ? examChoices.filter(eligible) : session.contentEdition === "phase3" ? activeQuestions : legacyActiveQuestions;
            session.questionSets[session.moduleIndex + 1] =
              session.mathInputMode === "mixed-v1" && firstModule.section === "math"
                ? selectAdaptiveMixedMathQuestions(
                    choiceBank, numericQuestionsFor(session).filter(eligible), session.questionSets.flat(),
                    firstModule.correct, firstModule.total,
                  )
                : selectAdaptiveQuestions(
                    choiceBank, firstModule.section, session.questionSets.flat(),
                    firstModule.correct, firstModule.total,
                    definitions[session.moduleIndex + 1].count,
                  );
          }
          const breakUntil = scheduledSatBreak(
            format, session.breakMode === "sat-10m", session.moduleIndex, now,
          );
          session.moduleIndex++;
          session.answers = {};
          session.moduleStartedAt = new Date(now).toISOString();
          if (breakUntil) session.breakUntil = breakUntil;
          if (session.moduleIndex === definitions.length)
            session.result = completeExam(
              session.id,
              session.startedAt,
              new Date(now).toISOString(),
              session.modules,
              format,
              session.publishedForm,
            );
        }
        return { replacement: session, value: view(session) };
      },
      async (expected, replacement) => {
        if (cloudEnabled && replacement.result) {
          try { return await examCompletions.commit(authenticatedUserId, expected, replacement); }
          catch { throw new ExamCompletionUnavailableError(); }
        }
        if (cloudEnabled)
          return kvCompareAndSet(
            storageKey(id),
            expected,
            replacement,
            SESSION_SECONDS,
          );
        await persist(replacement);
        return true;
      },
    ),
  );
  if (updated.result && cloudEnabled) {
    try { await examCompletions.recoverOne(authenticatedUserId, id); }
    catch { throw new ExamCompletionUnavailableError(); }
  }
  if (updated.result && isMiniExam(updated.format)) await releaseMini(authenticatedUserId, id);
  return updated;
}
