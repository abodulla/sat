import type {
  Answer,
  Impact,
  Preview,
  Correction,
} from "../domain/academic-review.ts";
import type { Data } from "../domain/types.ts";
import { outcome, type AcademicRoom } from "../domain/teaching-evidence.ts";
import { completedMistakes } from "../domain/completed-mistakes.ts";
import { masteryRecoveryCycles } from "../domain/mastery-cycle.ts";
import { reviewSkill } from "../domain/review-skill.ts";
import { workspaceRevision as digest } from "../domain/workspace-revisions.ts";
import { originalVersion, questionVersion } from "./academic-version.ts";
import { project } from "./academic-calculation.ts";

export function updateGrade(
  s: AcademicRoom["submissions"][number],
  row: Impact,
) {
  return {
    ...s,
    correct: row.after,
    review: s.review.map((q) =>
      questionVersion(q) === row.version ? row.updated : q,
    ),
  };
}

type Context = {
  room?: AcademicRoom;
  data?: Data;
  monthly: { count: number; revision: string };
  center: boolean;
};

// Rehearse the same projections used by the write/read paths. Only counts,
// never lesson text, consent identifiers or private skill histories, leave here.
export function bindImpact(
  rows: Answer[],
  record: Correction,
  draft: Omit<Preview, "effects">,
  { room, data, monthly, center }: Context,
): Preview {
  const changes = record.impacts;
  const identity = (r: Answer) => JSON.stringify([r.source, r.attempt, r.date]);
  const affected = new Set(changes.map(identity));
  const touched = (source: Answer["source"]) =>
    changes.filter((i) => i.source === source).length;
  const effects: Preview["effects"] = {
    practice: touched("practice"),
    exam: touched("exam"),
    classroom: touched("classroom"),
    unaffected: new Set(
      rows.filter((r) => !affected.has(identity(r))).map(identity),
    ).size,
    unchanged: changes.filter((i) => i.score === i.after).length,
    mistakesBefore: 0,
    mistakesAfter: 0,
    masteryRecords: 0,
    lessons: 0,
    checks: 0,
    baselineBefore: 0,
    baselineAfter: 0,
    students: 1,
    center,
    // Do not confirm the presence or absence of private family links in small groups.
    renewals: null,
  };
  let evidence: unknown;
  if (room) {
    const attempts = new Map(changes.map((i) => [i.attempt, i]));
    const work = room.submissions.filter((s) => attempts.has(s.id));
    effects.students = new Set(work.map((s) => s.studentId)).size;
    effects.mistakesBefore = changes.filter((i) => !i.item.isCorrect).length;
    effects.mistakesAfter = changes.filter((i) => !i.updated.isCorrect).length;
    const lessons =
      room.teachingEvidence?.lessons.filter((l) => {
        const i = attempts.get(l.submission);
        const s = work.find((s) => s.id === l.submission);
        if (
          !i ||
          !s ||
          s.studentId !== l.learner ||
          reviewSkill(i.item) !== l.skill ||
          !s.review.some(
            (q) =>
              originalVersion(room, s.id, q) === l.version &&
              reviewSkill(q) === l.skill,
          )
        )
          return false;
        const before = outcome(l, s),
          after = outcome(l, updateGrade(s, i));
        effects.checks += before.eligible;
        effects.baselineBefore += before.initial;
        effects.baselineAfter += after.initial;
        return true;
      }) ?? [];
    effects.lessons = effects.masteryRecords = lessons.length;
    evidence = [
      lessons,
      work.map((s) => [s.id, s.studentId, s.review]),
      room.centerManagement?.revision,
    ];
  } else if (data) {
    const after = project(data, [record]);
    function mistakes(d: Data) {
      return completedMistakes(d).filter((m) =>
        changes.some(
          (i) =>
            (i.source === "exam" ? "sat-exam" : "practice") ===
              m.session.source &&
            i.attempt === m.session.id &&
            i.date === m.session.date &&
            m.review.id === i.item.id,
        ),
      ).length;
    }
    effects.mistakesBefore = mistakes(data);
    effects.mistakesAfter = mistakes(after);
    const cycles = (d: Data) =>
      new Map(
        masteryRecoveryCycles(d).map((c) => [
          JSON.stringify([c.section, c.category, c.skill]),
          c,
        ]),
      );
    const beforeCycles = cycles(data),
      afterCycles = cycles(after);
    for (const key of new Set([...beforeCycles.keys(), ...afterCycles.keys()]))
      if (
        digest(beforeCycles.get(key) ?? null) !==
        digest(afterCycles.get(key) ?? null)
      )
        effects.masteryRecords++;
    evidence = [data.practices, data.mockExams, data.bookmarks];
  }
  if (effects.students >= 3 && monthly.count >= 3)
    effects.renewals = monthly.count;
  return {
    ...draft,
    effects,
    token: digest([draft.token, evidence, effects, monthly.revision]),
  };
}
