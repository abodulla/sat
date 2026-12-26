import type {
  RoomDetail,
  StudentSubmission,
} from "../../features/classrooms/types.ts";
import {
  latestClassroomSubmissions,
  classroomSubmissionKey,
} from "./classroom-submission-index.ts";
import { eligible, held } from "./teaching.ts";
import { independent } from "./academic-evidence.ts";
import { reviewSkill, skillLabel } from "./review-skill.ts";
import { teacherIntelligence } from "./teacher-intelligence.ts";
import type { Counts } from "./student-analytics.ts";

const empty = (): Counts => ({ correct: 0, total: 0 });
function add(target: Counts, row: Counts) {
  target.correct += row.correct;
  target.total += row.total;
}

/** Input is the owner's current, server-authorized room. Distinct learners,
 * assigned pairs and graded questions are three different denominators. */
export function classLearningReport(room: RoomDetail, now = Date.now()) {
  if (room.role !== "teacher")
    throw Error("The classroom owner must open this report.");
  const assignments = room.assignments.filter(
    (a) => !a.rules?.starts || Date.parse(a.rules.starts) <= now,
  );
  const members = new Map(room.members.map((m) => [m.id, m]));
  const current = latestClassroomSubmissions({
    assignments,
    members: room.members,
    submissions: room.submissions.filter((s) => {
      const at = Date.parse(s.submittedAt);
      return (
        at <= now && at >= Date.parse(members.get(s.studentId)?.joinedAt ?? "")
      );
    }),
  });
  const participants = new Set<string>(),
    population = new Set<string>();
  let assigned = 0,
    completed = 0,
    withheld = 0,
    incomplete = 0;
  const graded: StudentSubmission[] = [],
    finished: StudentSubmission[] = [];
  const accuracy = empty();
  const sections = { rw: empty(), math: empty() };
  const skills = new Map<string, Counts>();
  for (const a of assignments)
    for (const m of room.members) {
      const decision = a.rules?.decisions?.[m.id];
      if (!eligible(a, m.id) || decision === "excused") continue;
      population.add(m.id);
      assigned++;
      const s = current.get(classroomSubmissionKey(m.id, a.id));
      if (s || a.rules?.active?.[m.id]) participants.add(m.id);
      if (!s || decision === "missing") continue;
      if (
        decision === "incomplete" ||
        s.total !== a.count ||
        s.review.length !== s.total ||
        s.review.filter((q) => q.isCorrect).length !== s.correct
      ) {
        incomplete++;
        continue;
      }
      completed++;
      finished.push(s);
      if (decision === "ungraded" || held(a, now)) {
        withheld++;
        continue;
      }
      graded.push(s);
      add(accuracy, s);
    }
  const pairs = new Map<
    string,
    {
      label: string;
      initial: Counts;
      last: Counts;
      firstAt: number;
      lastAt: number;
    }
  >();
  const seen = new Set<string>();
  const attempts = graded
    .sort(
      (a, b) =>
        Date.parse(a.submittedAt) - Date.parse(b.submittedAt) ||
        a.id.localeCompare(b.id),
    )
    .map((s) => {
      const at = Date.parse(s.submittedAt);
      const answers = s.review.map((q, index) => {
        const row = { correct: Number(q.isCorrect), total: 1 };
        add(sections[q.section], row);
        const label = skillLabel(reviewSkill(q));
        const identity = JSON.stringify([s.studentId, q.id]);
        const fresh = !seen.has(identity) && independent(q);
        seen.add(identity);
        if (label) {
          const skill = skills.get(label) ?? empty();
          add(skill, row);
          skills.set(label, skill);
          if (fresh) {
            const key = JSON.stringify([s.studentId, label]);
            const pair = pairs.get(key) ?? {
              label,
              initial: empty(),
              last: empty(),
              firstAt: at,
              lastAt: at,
            };
            if (at === pair.firstAt) add(pair.initial, row);
            else {
              if (at > pair.lastAt) pair.last = empty();
              add(pair.last, row);
              pair.lastAt = at;
            }
            pairs.set(key, pair);
          }
        }
        return {
          number: index + 1,
          label: label ?? q.category,
          correct: q.isCorrect,
          prompt: q.prompt,
          answer:
            q.answerType === "numeric"
              ? q.numericResponse
              : q.options[q.selected],
        };
      });
      return {
        id: s.id,
        studentId: s.studentId,
        name: members.get(s.studentId)!.name,
        title: assignments.find((a) => a.id === s.assignmentId)!.title,
        date: s.submittedAt,
        correct: s.correct,
        total: s.total,
        answers,
      };
    });
  const comparisons = new Map<
    string,
    { label: string; initial: Counts; followUp: Counts; learners: number }
  >();
  for (const pair of pairs.values()) {
    if (!pair.last.total) continue;
    const group = comparisons.get(pair.label) ?? {
      label: pair.label,
      initial: empty(),
      followUp: empty(),
      learners: 0,
    };
    group.learners++;
    add(group.initial, pair.initial);
    add(group.followUp, pair.last);
    comparisons.set(pair.label, group);
  }
  const overview = teacherIntelligence(
    { members: room.members, assignments, submissions: graded },
    new Date(now),
    finished,
  );
  return {
    assigned,
    completed,
    participants: participants.size,
    population: population.size,
    withheld,
    incomplete,
    accuracy,
    sections,
    skills: [...skills],
    comparisons: [...comparisons.values()],
    attempts,
    overview,
  };
}
