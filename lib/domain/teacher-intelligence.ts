import { eligible,workState,type WorkRules } from "./teaching.ts";
import { latestClassroomSubmissions } from "./classroom-submission-index.ts";

/**
 * Pure, role-neutral aggregates for data already authorized by safeRoom().
 * Never fetches additional student records or guesses performance from absent submissions.
 */
export interface InsightRoom {
  members: readonly { id: string; name: string }[];
  assignments: readonly { id: string; title: string; rules?:WorkRules; dueAt: string | null; extensions?: Record<string, string> }[];
  submissions: readonly {
    studentId: string; assignmentId: string; submittedAt: string;
    correct: number; total: number;
    review: readonly { category: string; section: "rw" | "math"; isCorrect: boolean }[];
  }[];
}
export interface StudentInsight {
  id: string; name: string; submitted: number; assigned: number;
  accuracy: number | null; overdue: number; lastActivity: string | null;
  weakestSkill: string | null; needsAttention: boolean;
}
export interface TopicInsight {
  section: "rw" | "math"; category: string; correct: number;
  attempted: number; accuracy: number;
}
export function teacherIntelligence(room: InsightRoom, asOf = new Date(), completed?: InsightRoom["submissions"]) {
  const now = Number.isFinite(asOf.getTime()) ? asOf.getTime() : Date.now();
  // Match the private gradebook: only current approved learners, published
  // activities, and each pair's latest valid, objectively graded submission.
  const assigned=(a:InsightRoom["assignments"][number],id:string)=>eligible(a,id)&&a.rules?.decisions?.[id]!=="excused";
  const validSubmissions = [...latestClassroomSubmissions(room).values()].filter(s=>room.assignments.some(a=>a.id===s.assignmentId&&assigned(a,s.studentId)&&!a.rules?.decisions?.[s.studentId]));
  const finished = completed ?? validSubmissions;
  const skillStats = new Map<string, TopicInsight>();
  for (const submission of validSubmissions) {
    for (const answer of submission.review ?? []) {
      if (!answer.category || !["rw","math"].includes(answer.section) || typeof answer.isCorrect !== "boolean") continue;
      const key = JSON.stringify([answer.section, answer.category]);
      const row = skillStats.get(key) ?? {
        section: answer.section, category: answer.category,
        correct: 0, attempted: 0, accuracy: 0
      };
      row.attempted++;
      if (answer.isCorrect) row.correct++;
      row.accuracy = Math.round((row.correct / row.attempted) * 100);
      skillStats.set(key, row);
    }
  }
  const students: StudentInsight[] = room.members.map(member => {
    const mine = validSubmissions.filter(s => s.studentId === member.id);
    const completedIds = new Set(finished.filter(s => s.studentId === member.id).map(s => s.assignmentId));
    const mineAssigned=room.assignments.filter(a=>assigned(a,member.id));
    const overdue = mineAssigned.filter(a =>
      !completedIds.has(a.id) && workState(a, member.id, undefined, now) === "overdue"
    ).length;
    const total = mine.reduce((n,s) => n+s.total,0);
    const correct = mine.reduce((n,s) => n+s.correct,0);
    const accuracy = total ? Math.round(correct/total*100) : null;
    const skillRows = new Map<string, { wrong: number; attempted: number }>();
    for (const submission of mine) for (const q of submission.review ?? []) {
      if (!q.category || typeof q.isCorrect !== "boolean") continue;
      const key = q.category;
      const previous = skillRows.get(key) ?? {wrong:0,attempted:0};
      previous.attempted++;
      if (!q.isCorrect) previous.wrong++;
      skillRows.set(key, previous);
    }
    const weakest = [...skillRows.entries()]
      .filter(([,x])=>x.attempted>=3 && x.wrong>0)
      .sort((a,b)=>(b[1].wrong/b[1].attempted)-(a[1].wrong/a[1].attempted))[0]?.[0] ?? null;
    const dates = mine.map(s=>s.submittedAt).filter(s=>Number.isFinite(Date.parse(s)));
    return {
      id: member.id, name: member.name, submitted: completedIds.size,
      assigned: mineAssigned.length, accuracy, overdue,
      lastActivity: dates.sort((a,b)=>Date.parse(b)-Date.parse(a))[0] ?? null,
      weakestSkill: weakest,
      needsAttention: overdue > 0 || (total >= 5 && accuracy !== null && accuracy < 65)
    };
  });
  const assignments = room.assignments.map(a => {
    const enrolled=room.members.filter(m=>assigned(a,m.id)).length;
    const submitted = validSubmissions.filter(s=>s.assignmentId===a.id);
    const studentCount = new Set(finished.filter(s=>s.assignmentId===a.id).map(s=>s.studentId)).size;
    const total = submitted.reduce((n,s)=>n+s.total,0);
    return {
      id:a.id, title:a.title, submitted:studentCount,
      enrolled,
      completionPercent:enrolled?Math.round(studentCount/enrolled*100):0,
      averageAccuracy:total ? Math.round(submitted.reduce((n,s)=>n+s.correct,0)/total*100):null
    };
  });
  const topics = [...skillStats.values()]
    .filter(t=>t.attempted>=3)
    .sort((a,b)=>a.accuracy-b.accuracy||b.attempted-a.attempted);
  return {
    students: students.sort((a,b)=>Number(b.needsAttention)-Number(a.needsAttention) ||
      b.overdue-a.overdue || a.name.localeCompare(b.name)),
    assignments, topics, enrolled:room.members.length,
    totalSubmissions:finished.length,
    studentsNeedingSupport: students.filter(x=>x.needsAttention).length
  };
}
