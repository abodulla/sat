import type { ClassroomAnnouncement } from "./domain/classroom-announcements.ts";
import type { ClassroomEvent } from "./domain/classroom-events.ts";
import type { AttendanceMark } from "./domain/classroom-attendance.ts";
import type { RubricAssessment } from "./domain/teacher-rubric.ts";
import { masteryRecoveryCycles } from "./domain/mastery-cycle.ts";
import {
  RW_CATEGORIES,
  MATH_CATEGORIES,
  type Data,
  type PracticeRecord,
  type ReviewItem,
} from "./core.ts";

export type AssignmentKind = "assignment" | "quiz" | "exam";
export type Difficulty = "all" | "easy" | "medium" | "hard";
export interface ClassroomMember {
  id: string;
  name: string;
  joinedAt: string;
  /** Explicit acknowledgment when joining a newly created center-managed class. */
  centerConsent?: { centerId: string; version: 1; acknowledgedAt: string };
}
export type CenterClassroomManagement = import("./domain/permissions.ts").Window & {
  scopes?: import("./domain/center-management").CenterScope[];
  centerId: string;
  centerName: string;
  proposalId: string;
  status: "active" | "revoked";
  instructorApprovedAt: string;
  revision: string;
};
export interface ClassroomFile {
  lesson?: string;
  kind?: "Lesson" | "Worked example" | "Worksheet";
  private?: boolean;
  revision?: string;
  id: string;
  name: string;
  size: number;
  contentType: string;
  createdAt: string;
  uploadedBy: string;
}
export interface ClassQuestion {
  skill?: import("./domain/sat-skills.ts").SatSkill;
  diagram?: import("./domain/teacher-bank.ts").QuestionDiagram;
  answerType?: "numeric";
  numericAnswer?: string;
  id: string;
  section: "rw" | "math";
  category: string;
  difficulty: string;
  passage: string;
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
}
export interface ClassAssignment {
  submissionFingerprint?: string;
  rules?: import('./domain/teaching.ts').WorkRules;
  extensions?: Record<string, string>;
  followUpOf?: string;
  withholdSolutions?: boolean;
  releaseAt?: string;
  id: string;
  title: string;
  description: string;
  kind: AssignmentKind;
  section: "rw" | "math" | "all";
  difficulty: Difficulty;
  questionIds: string[];
  customQuestions: ClassQuestion[];
  durationMinutes: number;
  dueAt: string | null;
  createdAt: string;
  materialsDeclaration: "original" | "authorized";
}
export interface ClassroomSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  submittedAt: string;
  startedAt: string;
  seconds: number;
  correct: number;
  total: number;
  review: ReviewItem[];
  optInLeaderboard: boolean;
  alias: string;
  teacherFeedback?: string;
  feedbackUpdatedAt?: string;
  /** Unique generation for optimistic concurrency of private instructor feedback. */
  feedbackRevision?: string;
  teacherRubric?: RubricAssessment;
}
export type RelationshipDecision = {at:string;action:"remove"|"deduplicate"|"revoke"|"uphold";by:string;reason:string;reference?:string};
export interface Classroom {
  book?: import('./domain/teaching.ts').LessonBook;
  permissionHistory?: import("./domain/permissions.ts").PermissionEvent[];
  teachingGrants?: import("./domain/permissions.ts").TeachingGrant[];
  resolutions?: RelationshipDecision[];
  cancelledSessions?: {id:string; startsAt:string; cancelledAt:number; management:string}[];
  centerStaff?: import("./domain/center-management.ts").StaffDuty[];
  capacity?:number;
  id: string;
  name: string;
  description: string;
  teacherId: string;
  teacherName: string;
  code: string;
  createdAt: string;
  members: ClassroomMember[];
  pendingMembers?: ClassroomMember[];
  files?: ClassroomFile[];
  announcements?: ClassroomAnnouncement[];
  events?: ClassroomEvent[];
  attendance?: AttendanceMark[];
  assignments: ClassAssignment[];
  submissions: ClassroomSubmission[];
  /** Absent on standalone and legacy classes; never inferred from aggregate consent. */
  centerManagement?: CenterClassroomManagement;
}
export type PublicAssignment = Omit<ClassAssignment, "customQuestions"> & {
  questions: Omit<ClassQuestion, "correct" | "explanation" | "numericAnswer">[];
};
export type StudentClassroom = Omit<
  Classroom,
  "submissions" | "assignments"
> & {
  assignments: PublicAssignment[];
  submissions: ClassroomSubmission[];
  role: "teacher" | "student";
  leaderboard: { alias: string; points: number; completed: number }[];
};

/** Use an explicit projection for student attempts and instructor previews alike. */
export function publicClassQuestion(q: ClassQuestion) {
  const { id, section, category, difficulty, passage, prompt, options, skill, diagram, answerType } = q;
  return { id, section, category, difficulty, passage, prompt, options,
    ...(skill && {skill}), ...(diagram && {diagram}), ...(answerType && {answerType}) };
}
export function sanitizeAssignment(a: ClassAssignment): PublicAssignment {
  const { rules: _rules, customQuestions, submissionFingerprint: _fingerprint, extensions: _extensions, ...safe } = a;
  return {
    ...safe,
    questions: customQuestions.map(publicClassQuestion),
  };
}
export function determineBadges(data: Data) {
  const total = data.practices.length,
    completed = data.tasks.filter((t) => t.done).length;
  const all = [
    {
      label: "First Step",
      earned: data.tests.length > 0 || total > 0,
      detail: "Record your first result",
    },
    {
      label: "Practice Starter",
      earned: total >= 3,
      detail: "Complete three practice sessions",
    },
    {
      label: "Consistency Builder",
      earned: completed >= 5,
      detail: "Finish five study tasks",
    },
    {
      label: "Question Master",
      earned: data.practices.some((p) => p.total >= 5 && p.correct === p.total),
      detail: "Complete a flawless 5+ question set",
    },
    {
      label: "Score Climber",
      earned:
        data.tests.length >= 2 &&
        data.tests.at(-1)!.rw + data.tests.at(-1)!.math >
          data.tests[0].rw + data.tests[0].math,
      detail: "Improve your recorded SAT score",
    },
  ];
  return all;
}
export function studyStreak(data: Data, today = new Date()): number {
  const days = new Set([
    ...data.practices.map((p) => p.date.slice(0, 10)),
    ...data.tests.map((t) => t.date),
    ...data.tasks
      .filter((t) => t.done)
      .map((t) => (t.completedAt ?? t.createdAt).slice(0, 10)),
  ]);
  const d = new Date(
    Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()),
  );
  let streak = 0;
  if (!days.has(d.toISOString().slice(0, 10))) d.setUTCDate(d.getUTCDate() - 1);
  while (days.has(d.toISOString().slice(0, 10))) {
    streak++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return streak;
}
export function topicAccuracy(data: Data) {
  const cats = [...RW_CATEGORIES, ...MATH_CATEGORIES];
  return cats.map((category) => {
    let correct = 0,
      total = 0;
    for (const p of data.practices) {
      const s = p.categoryStats?.[category];
      if (s) {
        correct += s.correct;
        total += s.total;
      }
    }
    return {
      category,
      correct,
      total,
      percent: total ? Math.round((correct / total) * 100) : null,
    };
  });
}
export function wrongAnswers(
  data: Data,
): { review: ReviewItem; practice: PracticeRecord }[] {
  return data.practices.flatMap((practice) =>
    (practice.review ?? [])
      .filter((r) => !r.isCorrect)
      .map((review) => ({ review, practice })),
  );
}
export function roughScoreTrend(data: Data) {
  const sorted = [...data.tests].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length < 3) return null;
  const scores = sorted.slice(-4).map((t) => t.rw + t.math);
  const n = scores.length;
  const avgRecent = scores.slice(-2).reduce((x, y) => x + y, 0) / 2;
  const avgPrior = scores.slice(0, 2).reduce((x, y) => x + y, 0) / 2;
  const estimate = Math.max(
    400,
    Math.min(
      1600,
      Math.round((avgRecent + (avgRecent - avgPrior) * 0.3) / 10) * 10,
    ),
  );
  return {
    mid: estimate,
    low: Math.max(400, estimate - 100),
    high: Math.min(1600, estimate + 100),
    samples: n,
  };
}
export function personalizedPlan(data: Data) {
  return suggestedSession(data).items;
}
export function suggestedSession(data: Data) {
  const topics = topicAccuracy(data)
    .filter((t) => t.total > 0)
    .sort((a, b) => (a.percent ?? 100) - (b.percent ?? 100));
  // Outstanding completed-exam mistakes take priority over generic accuracy
  // rankings. Verified recovery cycles no longer crowd out fresh gaps.
  const pending = masteryRecoveryCycles(data).filter(
    (c) => c.status !== "verified",
  );
  const weakest =
    pending[0]?.category ?? topics[0]?.category ?? RW_CATEGORIES[0];
  const other =
    pending.find((c) => c.category !== weakest)?.category ??
    topics.find((t) => t.category !== weakest)?.category ??
    MATH_CATEGORIES[0];
  const items = [
    {
      title: `15 min: review ${weakest}`,
      category: weakest,
      minutes: 15,
      action: "mistakes",
    },
    {
      title: `20 min: targeted ${weakest} practice`,
      category: weakest,
      minutes: 20,
      action: "practice",
    },
    {
      title: `15 min: ${other} skills`,
      category: other,
      minutes: 15,
      action: "practice",
    },
    {
      title: "10 min: review explanations and make notes",
      category: "General",
      minutes: 10,
      action: "tutor",
    },
  ];
  const basis = pending.length ? "mistakes" : topics.length ? "accuracy" : "starter";
  return { items, basis };
}
export function classLeaderboard(room: Classroom) {
  const tally = new Map<
    string,
    { alias: string; points: number; completed: number }
  >();
  for (const s of room.submissions) {
    if (!s.optInLeaderboard) continue;
    const prev = tally.get(s.studentId) ?? {
      alias: s.alias.slice(0, 25) || "Learner",
      points: 0,
      completed: 0,
    };
    prev.points += s.correct;
    prev.completed++;
    tally.set(s.studentId, prev);
  }
  return [...tally.values()].sort(
    (a, b) => b.points - a.points || b.completed - a.completed,
  );
}
