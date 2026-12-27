import { CONCEPT_LESSONS, conceptLessonSkill } from "./concepts.ts";
import { SAT_SKILLS } from "./sat-skills.ts";
import type { Question } from "./types.ts";
import type { MathInputQuestion } from "./math-response.ts";
import { addStarterVocabulary } from "./vocabulary.ts";

// Operational coverage thresholds. These do not confer rights or editorial approval.
export function betaContentTargets(
  practice: readonly Question[],
  diagnostic: readonly Question[],
  mastery: readonly Question[],
  exam: readonly Question[],
  numeric: readonly MathInputQuestion[],
) {
  const skills = SAT_SKILLS.length;
  const count = (pool: readonly Question[], min: number) =>
    SAT_SKILLS.filter(
      (s) =>
        pool.filter(
          (q) =>
            q.skill === s.id &&
            q.category === s.domain &&
            q.section === s.section,
        ).length >= min,
    ).length;
  const metric = (name: string, actual: number, target: number) => ({
    name,
    actual,
    target,
    met: actual >= target,
  });
  const domains = new Set(SAT_SKILLS.map((s) => s.domain));
  return [
    metric(
      "Skills with six or more practice questions",
      count(practice, 6),
      skills,
    ),
    metric(
      "Skills with easy, medium and hard practice",
      SAT_SKILLS.filter(
        (s) =>
          new Set(
            practice
              .filter((q) => q.skill === s.id)
              .map((q) => q.difficulty.toLowerCase()),
          ).size === 3,
      ).length,
      skills,
    ),
    metric(
      "Domains with two diagnostics per difficulty",
      [...domains].filter((d) =>
        ["easy", "medium"].every(
          (t) =>
            diagnostic.filter(
              (q) => q.category === d && q.difficulty.toLowerCase() === t,
            ).length >= 2,
        ),
      ).length,
      domains.size,
    ),
    metric(
      "Skills with five recovery and two reserved checks",
      count(mastery, 7),
      skills,
    ),
    metric(
      "Protected reading and writing choices",
      exam.filter((q) => q.section === "rw").length,
      54,
    ),
    metric(
      "Protected math choices",
      exam.filter((q) => q.section === "math").length,
      32,
    ),
    metric("Protected numeric responses", numeric.length, 12),
    metric(
      "Skills with a linked lesson",
      SAT_SKILLS.filter((s) =>
        CONCEPT_LESSONS.some((l) => conceptLessonSkill(l) === s.id),
      ).length,
      skills,
    ),
    metric(
      "Lessons with two explained checks",
      CONCEPT_LESSONS.filter(
        (l) => l.checks.filter((q) => q.explanation.trim()).length >= 2,
      ).length,
      CONCEPT_LESSONS.length,
    ),
    metric(
      "Vocabulary cards with definitions and examples",
      addStarterVocabulary([]).filter(
        (q) => q.definition.trim() && q.example.trim(),
      ).length,
      40,
    ),
  ];
}

import { workshops, guides } from "../content/workshops.ts";
import {
  validCuratedSatForm,
  type CuratedSatForm,
} from "./published-sat-forms.ts";
import { DIAGNOSTIC_SECTIONS, DIAGNOSTIC_DIFFICULTIES } from "./diagnostic.ts";

/** Inventory counts only available work, independently of editorial approval. */
export function betaInventory(
  practice: readonly Question[],
  diagnostic: readonly Question[],
  choices: readonly Question[],
  numeric: readonly MathInputQuestion[],
  forms: readonly CuratedSatForm[],
  videos: ReadonlySet<string>,
  sectionPairs: readonly CuratedSatForm[] = [],
) {
  const metric = (name: string, actual: number, target: number) => ({
    name,
    actual,
    target,
    met: actual >= target,
  });
  const valid = (q: Question) =>
    !q.retired &&
    q.rights === "original" &&
    q.source?.trim() &&
    q.prompt.trim() &&
    q.options.length === 4 &&
    q.options.every((option) => option.trim()) &&
    new Set(q.options.map((option) => option.trim())).size === 4 &&
    q.options[q.correct]?.trim() &&
    q.explanation.trim();
  const pool = practice.filter(valid);
  const unique = new Set(
    pool.map((q) =>
      (q.passage + " " + q.prompt)
        .normalize("NFKC")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim(),
    ),
  );
  const ids = new Set<string>();
  const eligibleChoices = choices.filter(valid);
  const eligibleNumeric = numeric.filter(
    (q) =>
      q.rights === "original" &&
      q.source?.trim() &&
      q.prompt.trim() &&
      q.explanation.trim() &&
      Number.isFinite(q.answer),
  );
  // A section sliced from a counted full form is not independent.
  const independent = (form: CuratedSatForm) => {
    if (!validCuratedSatForm(form, eligibleChoices, eligibleNumeric)) return false;
    const items = form.questionSets.flat();
    if (items.some((id) => ids.has(id))) return false;
    for (const id of items) ids.add(id);
    return true;
  };
  const full = forms.filter(independent);
  const separate = sectionPairs.filter(independent);
  const complete = DIAGNOSTIC_SECTIONS.every((s) =>
    s.categories.every((category) =>
      DIAGNOSTIC_DIFFICULTIES.every((d) =>
        diagnostic.some(
          (q) =>
            valid(q) &&
            q.section === s.section &&
            q.category === category &&
            q.difficulty.toLowerCase() === d,
        ),
      ),
    ),
  );
  const cards = addStarterVocabulary([]).filter(
    (c) => c.definition.trim() && c.example.trim(),
  );
  return [
    metric(
      "Unique practice questions",
      Math.min(unique.size, new Set(pool.map((q) => q.id)).size),
      500,
    ),
    metric("Complete SAT practice exams", full.length, 2),
    metric("Diagnostic", Number(complete), 1),
    metric("Independent two-module section exams", separate.length * 2, 4),
    metric(
      "Vocabulary words",
      new Set(cards.map((c) => c.term.toLowerCase())).size,
      300,
    ),
    metric(
      "Written lessons",
      CONCEPT_LESSONS.filter(
        (l) => l.rule.trim() && l.example.trim() && l.checks.length === 2,
      ).length,
      30,
    ),
    metric(
      "Video lessons",
      workshops.filter((w) => w.cards.length && videos.has(w.skill)).length,
      10,
    ),
    metric("Flashcards", new Set(cards.map((c) => c.id)).size, 200),
    metric("Study guides", guides.filter((g) => g.steps.length >= 3).length, 5),
    metric(
      "Practice challenges",
      workshops.filter(
        (w) => pool.filter((q) => q.skill === w.skill).length >= 5,
      ).length,
      10,
    ),
  ];
}
