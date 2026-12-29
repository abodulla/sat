import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { kvGet, kvCompareAndSet, kvSetNX, rateLimited } from "./storage";
import { loggedInAccount } from "./auth/sessions";
import {
  activeQuestions,
  diagnosticQuestions,
  masteryQuestions,
  legacyQuestions,
} from "../questions";
import { activeMathResponseQuestions } from "./sat-math-content";
import {
  examChoices,
  examNumeric,
  sectionChoices,
  sectionNumeric,
} from "./exam-bank";
import { publishedForms, sectionPairs } from "./published-sat-forms";
import { addStarterVocabulary } from "../domain/vocabulary";
import { CONCEPT_LESSONS, conceptLessonSkill } from "../domain/concepts";
import { workshops } from "../content/workshops";
import { duplicateAudit, reviewCandidate } from "../domain/duplicate-audit";
import { retryAtomicUpdate } from "../domain/atomic-update";
import { SAT_SKILLS } from "../domain/sat-skills";
import { ApplicationError, reject } from "./errors";
import {
  catalogRows,
  deliveryHolds,
  emptyReviews,
  instructorReports,
  questionIssues,
  reviewChange,
  type CatalogDetail,
  type CatalogEntry,
  type CatalogOverview,
  type InstructorReports,
  type ReviewLog,
} from "../domain/catalog-review";
import { body, fail, json, sameOrigin } from "../http";
import type { NextRequest } from "next/server";
import type { Account } from "./auth/accounts";
import type { Question } from "../domain/types";
import installedLibrary from "./installed-library.json";
import archived from "../content/archived-skills.json";

/** Reject protected overlap before a private or shared edition is saved.
 * Never return protected item details, IDs or matching text to the author. */
export function assertQuestionSafety(
  question: Parameters<typeof reviewCandidate>[1],
) {
  const { protectedOverlap } = duplicateAudit({
    practice: [reviewCandidate("candidate", question)],
    mastery: [],
    diagnostic: [],
    protected: [
      ...examChoices,
      ...examNumeric,
      ...sectionChoices,
      ...sectionNumeric,
      ...masteryQuestions,
      ...diagnosticQuestions,
    ],
  });
  if (protectedOverlap)
    reject(
      "This question is unavailable for reuse. Write an original question with a different context.",
    );
}

const digest = (material: unknown) =>
  createHash("sha256").update(JSON.stringify(material)).digest("hex");
const key = "content-governance:reviews:v1";
const read = () => kvGet<ReviewLog>(key);
const ref = (actor: string) => digest("reviewer:" + actor).slice(0, 12);
// Immutable inputs of a build. Only identifiers, version digests and review
// events are persisted. A new edition invalidates the old decision.
let cached: Map<string, CatalogEntry> | undefined;
function catalog() {
  if (cached) return cached;
  const entries = new Map<string, CatalogEntry>();
  const add = (entry: Omit<CatalogEntry, "version">, material: unknown) => {
    if (entries.has(entry.id)) throw new Error("Duplicate catalog ID.");
    const version = digest(material);
    // Frozen fingerprints of the library already in use at 93d1c6f. Never
    // regenerate at build time or treat this as academic approval.
    const installed =
      entry.channel === "Library" &&
      (installedLibrary as Record<string, string>)[entry.id] === version;
    entries.set(entry.id, { ...entry, version, installed });
  };
  const questions = {
    Practice: [...activeQuestions, ...activeMathResponseQuestions],
    Protected: [
      ...examChoices,
      ...examNumeric,
      ...sectionChoices,
      ...sectionNumeric,
    ],
    Mastery: masteryQuestions,
    Diagnostic: diagnosticQuestions,
    Archived: [...legacyQuestions, ...(archived as Question[])],
  };
  for (const channel of Object.keys(questions) as (keyof typeof questions)[]) {
    for (const q of questions[channel]) {
      const choice = "section" in q;
      const section = choice ? q.section : "math";
      const skill = SAT_SKILLS.find((s) => s.id === q.skill);
      // Protected, recovery and diagnostic keys remain in the offline packet.
      // Legacy items are not eligible for reuse, even after comparison.
      const visible = channel === "Practice" || channel === "Archived";
      add(
        {
          id: "question:" + q.id,
          kind: "Question",
          channel,
          section,
          skill: q.skill,
          difficulty: q.difficulty?.toLowerCase(),
          title: (skill?.label ?? q.category) + " · " + q.id,
          source: q.source ?? "Undocumented",
          rights: q.rights ?? "Missing",
          issues: questionIssues(q),
          preview: visible
            ? [
                ...(choice && q.passage ? [q.passage] : []),
                q.prompt,
                ...(choice
                  ? q.options.map(
                      (o, i) => String.fromCharCode(i + 65) + ". " + o,
                    )
                  : []),
                "Key · " +
                  (choice ? String.fromCharCode(65 + q.correct) : q.answer),
                q.explanation,
              ]
            : undefined,
        },
        q,
      );
    }
  }
  for (const lesson of CONCEPT_LESSONS) {
    const issues =
      lesson.rule.trim() &&
      lesson.example.trim() &&
      lesson.checks.every((c) => c.explanation.trim() && c.options[c.correct])
        ? []
        : ["incomplete lesson or checks"];
    add(
      {
        id: "lesson:" + lesson.id,
        kind: "Lesson",
        channel: "Library",
        section: lesson.section,
        title: lesson.title,
        skill: conceptLessonSkill(lesson),
        source: lesson.id,
        rights: "Authoring note",
        issues,
        preview: [
          lesson.summary,
          lesson.rule,
          lesson.example,
          ...lesson.tips,
          ...lesson.checks.flatMap((c) => [
            c.prompt,
            c.options.join(" · "),
            "Key · " + c.options[c.correct],
            c.explanation,
          ]),
        ],
      },
      lesson,
    );
  }
  for (const { term, definition, example, id } of addStarterVocabulary(
    [],
    "2000-01-01",
  )) {
    add(
      {
        id: "vocabulary:" + term.toLowerCase(),
        title: term,
        kind: "Vocabulary",
        channel: "Library",
        section: "rw",
        source: id,
        rights: "Source review",
        issues: definition.trim() && example.trim() ? [] : ["incomplete card"],
        preview: [definition, example],
      },
      { term, definition, example },
    );
  }
  for (const w of workshops) {
    const path = "/lessons/" + w.skill + ".webm";
    let film = "";
    try {
      const bytes = readFileSync(process.cwd() + "/lib/content" + path);
      if (bytes.length) film = createHash("sha256").update(bytes).digest("hex");
    } catch {
      /* An absent video is a blocking issue for this edition. */
    }
    add(
      {
        id: "video:" + w.skill,
        kind: "Video",
        channel: "Library",
        title: w.title,
        skill: w.skill,
        section: SAT_SKILLS.find((s) => s.id === w.skill)?.section,
        source: "film-" + w.skill,
        rights: "Studio production",
        issues:
          film &&
          w.cards.length &&
          w.cards.every(([label, text]) => label?.trim() && text?.trim())
            ? []
            : ["missing video or transcript"],
        preview: w.cards.map((c) => c.join(" · ")),
        video: film ? path : undefined,
      },
      { w, film },
    );
  }
  for (const form of [...publishedForms(), ...sectionPairs()]) {
    const members = form.questionSets.flat().map((id) => "question:" + id);
    add(
      {
        id: "exam:" + form.id,
        kind: "Exam",
        channel: "Protected",
        title: form.title,
        source: form.id,
        rights: form.rightsReview,
        issues: members
          .filter((id) => !entries.has(id))
          .map(() => "missing item"),
        members,
        preview: form.questionSets.map(
          (m, i) =>
            (i < 2 ? "Reading & Writing" : "Math") +
            " · Module " +
            ((i % 2) + 1) +
            " · " +
            m.length +
            " questions",
        ),
      },
      [form, members.map((id) => entries.get(id)?.version)],
    );
  }
  // Include retired material here to detect accidental reuse. The aggregate
  // active-only audit remains unchanged.
  duplicateAudit(
    {
      practice: [...questions.Practice, ...questions.Archived],
      mastery: questions.Mastery,
      diagnostic: questions.Diagnostic,
      protected: questions.Protected,
    },
    (match) => {
      const left = entries.get("question:" + match.left)!;
      const right = entries.get("question:" + match.right)!;
      add(
        {
          id: "comparison:" + digest(match),
          title: match.type + " · " + match.left + " / " + match.right,
          kind: "Comparison",
          channel: "Comparison",
          source: match.type,
          rights: "Comparison only",
          issues: [],
          pair: [left.id, right.id],
        },
        [match, left.version, right.version],
      );
    },
  );
  cached = entries;
  return entries;
}

export async function catalogExclusions() {
  const log = await read();
  return deliveryHolds(catalog(), log ?? emptyReviews());
}
const overview = (log: ReviewLog): CatalogOverview => ({
  revision: log.revision,
  rows: catalogRows(catalog(), log),
  alerts: log.alerts.map((a) => ({
    ...a,
    steps: a.steps.map((s) => ({ ...s, actor: ref(s.actor) })),
  })),
});
const reports = (log: ReviewLog, id: string): InstructorReports => ({
  revision: log.revision,
  alerts: instructorReports(log.alerts, id),
  items: catalogRows(catalog(), log)
    .filter((e) => e.channel === "Practice" && !e.blocked)
    .map(({ id, title, version }) => ({ id, title, version })),
});
function detail(id: string, log: ReviewLog): CatalogDetail {
  const entry = catalog().get(id);
  if (!entry) reject("Catalog item unavailable.", 404);
  const pair = entry.pair?.map((id) => catalog().get(id)!);
  // A practice match against a protected item must not indirectly reveal its wording.
  const hide = pair?.some((q) => !q.preview);
  return {
    entry,
    pair: hide ? pair?.map((q) => ({ ...q, preview: undefined })) : pair,
    history: log.decisions
      .filter((d) => d.id === id)
      .map((d) => ({ ...d, actor: ref(d.actor) })),
  };
}
async function recheck(actor: Account) {
  const current = await loggedInAccount();
  if (!current || current.id !== actor.id || current.role !== actor.role)
    reject("Reopen this workspace.", 403);
}
export async function handleCatalog(req: NextRequest, actor: Account) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  if (req.headers.get("x-sat-account") !== actor.id)
    return fail("Reopen this workspace.", 409);
  if (actor.role !== "admin" && actor.role !== "instructor")
    return fail("Review access required.", 403);
  try {
    let log: ReviewLog;
    if (req.method === "POST") {
      const input = await body(req, 4096).catch(() =>
        reject("Invalid review request."),
      );
      if (
        await rateLimited(
          "catalog:" + actor.id,
          actor.role === "admin" ? 150 : 25,
          300,
        )
      )
        reject("Please wait before submitting again.", 429);
      const at = new Date().toISOString(),
        id = randomUUID();
      log = await retryAtomicUpdate<ReviewLog, ReviewLog>(
        read,
        (old) => {
          const next = reviewChange(
            old ?? emptyReviews(),
            catalog(),
            actor,
            input,
            at,
            id,
          );
          return { next, result: next };
        },
        async (old, next) => {
          await recheck(actor);
          return old ? kvCompareAndSet(key, old, next) : kvSetNX(key, next);
        },
      );
    } else log = (await read()) ?? emptyReviews();
    await recheck(actor);
    if (actor.role === "instructor") return json(reports(log, actor.id));
    if (req.method === "GET" && req.nextUrl.searchParams.get("summary") === "1") {
      const pending = catalogRows(catalog(), log).filter(({ status }) =>
        status === "pending" || status === "changed" || status === "returned"
      ).length;
      return json({ pending });
    }
    const id = req.nextUrl.searchParams.get("id");
    return json(id ? detail(id, log) : overview(log));
  } catch (e) {
    return e instanceof ApplicationError
      ? fail(e.message, e.status)
      : fail("Review records are unavailable.", 503);
  }
}
