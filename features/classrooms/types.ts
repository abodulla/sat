import type { AssignmentKind, ClassQuestion } from "@/lib/academy";
import type { ClassroomAnnouncement } from "@/lib/domain/classroom-announcements";
import type { ClassroomEvent } from "@/lib/domain/classroom-events";
import type { AttendanceMark } from "@/lib/domain/classroom-attendance";
import type { RubricAssessment } from "@/lib/domain/teacher-rubric";
import type { ReviewItem } from "@/lib/core";
/** Sections of the existing private classroom detail, not new endpoints. */
export type ClassroomSection =
  | "enrollment"
  | "question-bank"
  | "activities"
  | "compose"
  | "gradebook"
  | "overdue"
  | "late"
  | "feedback"
  | "resources"
  | "analytics"
  | "calendar"
  | "messages";
export interface RoomSummary {
  id: string;
  name: string;
  description: string;
  code: string | null;
  teacherName: string;
  instructorGroup?: string;
  center?: { id: string; name: string } | null;
  role: "teacher" | "student";
  students: number;
  assignments: number;
  completed: number;
  pendingRequests?: number;
  status?: "pending" | "approved";
}
export interface ActivitySummary {
  rules?: import("@/lib/domain/teaching").WorkRules;
  extensions?: Record<string, string>;
  withholdSolutions?:boolean;
  releaseAt?:string;
  id: string;
  title: string;
  description: string;
  kind: AssignmentKind;
  section: string;
  difficulty: string;
  durationMinutes: number;
  dueAt: string | null;
  count: number;
  createdAt: string;
  customQuestionCount: number;
}
export interface StudentSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  submittedAt: string;
  seconds: number;
  correct: number;
  total: number;
  review: (ReviewItem & Pick<ClassQuestion, "diagram">)[];
  optInLeaderboard: boolean;
  alias: string;
  teacherFeedback?: string;
  feedbackUpdatedAt?: string;
  feedbackRevision?: string;
  teacherRubric?: RubricAssessment;
}
export interface ClassroomMember {
  id: string;
  name: string;
  joinedAt: string;
}
export type { ClassroomFile } from "@/lib/academy";
import type { ClassroomFile } from "@/lib/academy";
export interface RoomDetail {
  groups?:import("@/lib/domain/teaching").Group[];
  capacity?:number;
  id: string;
  name: string;
  description: string;
  teacherName: string;
  center?: { id: string; name: string } | null;
  role: "teacher" | "student";
  code: string | null;
  members: ClassroomMember[];
  pendingMembers?: ClassroomMember[];
  files?: ClassroomFile[];
  announcements: ClassroomAnnouncement[];
  events: ClassroomEvent[];
  attendance: AttendanceMark[];
  assignments: ActivitySummary[];
  submissions: StudentSubmission[];
  leaderboard: { alias: string; points: number; completed: number }[];
}
export interface PublicQuestion extends Pick<ClassQuestion, "diagram" | "answerType"> {
  id: string;
  section: "rw" | "math";
  category: string;
  difficulty: string;
  passage: string;
  prompt: string;
  options: string[];
}
export interface Attempt {
  round?:number;
  assignment: {
    id: string;
    title: string;
    durationMinutes: number;
    description: string;
    kind: AssignmentKind;
  };
  startedAt: string;
  questions: PublicQuestion[];
  /** Private server-confirmed answers from an unfinished attempt. */
  answers?: Record<string, number | string>;
}
