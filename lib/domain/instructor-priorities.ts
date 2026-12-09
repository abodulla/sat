import type { ClassroomSection } from "@/features/classrooms/types";

export interface InstructorRoomSnapshot {
  id: string;
  name: string;
  students: number;
  assignments: number;
  pendingRequests?: number;
  role?: "teacher" | "student";
}
export interface InstructorFeedbackRoom {
  id: string;
  name: string;
  submissions: number;
  awaitingFeedback: number;
}
export type InstructorPriorityKind = "enrollment" | "feedback" | "publish";
export interface InstructorPriority {
  id: string;
  roomId: string;
  roomName: string;
  kind: InstructorPriorityKind;
  section: ClassroomSection;
  count: number;
  title: string;
  description: string;
  actionLabel: string;
}

/**
 * Pure projection of the instructor's already-authorized classroom records.
 * Never invent activity, urgency or student scores. Enrollment comes first,
 * then unfinished instructor reviews, then classrooms without published work.
 */
export function instructorPriorities(
  rooms: readonly InstructorRoomSnapshot[],
  feedbackRooms: readonly InstructorFeedbackRoom[],
  limit = 6,
): InstructorPriority[] {
  const owned = rooms.filter(room => !room.role || room.role === "teacher");
  const ownedIds = new Set(owned.map(room => room.id));
  const enrollment: InstructorPriority[] = owned
    .filter(room => (room.pendingRequests ?? 0) > 0)
    .map<InstructorPriority>(room => ({
      id: `enrollment:${room.id}`, roomId: room.id, roomName: room.name,
      kind: "enrollment", section: "enrollment", count: room.pendingRequests ?? 0,
      title: `${room.pendingRequests} enrollment request${room.pendingRequests === 1 ? "" : "s"}`,
      description: "Approve students before sharing private class materials.",
      actionLabel: "Review requests",
    }))
    .sort((a,b) => b.count-a.count || a.roomName.localeCompare(b.roomName));
  const reviews: InstructorPriority[] = feedbackRooms
    .filter(room => ownedIds.has(room.id) && room.awaitingFeedback > 0)
    .map<InstructorPriority>(room => ({
      id: `feedback:${room.id}`, roomId: room.id, roomName: room.name,
      kind: "feedback", section: "gradebook", count: room.awaitingFeedback,
      title: `${room.awaitingFeedback} submission${room.awaitingFeedback === 1 ? "" : "s"} to review`,
      description: "Student work is graded and ready for optional teacher feedback.",
      actionLabel: "Open gradebook",
    }))
    .sort((a,b) => b.count-a.count || a.roomName.localeCompare(b.roomName));
  const publishing: InstructorPriority[] = owned
    .filter(room => room.assignments === 0)
    .map<InstructorPriority>(room => ({
      id: `publish:${room.id}`, roomId: room.id, roomName: room.name,
      kind: "publish", section: "activities", count: 0,
      title: "No activities published",
      description: "Create an original SAT quiz or assignment for this class.",
      actionLabel: "Create assignment",
    }))
    .sort((a,b) => a.roomName.localeCompare(b.roomName));
  return [...enrollment, ...reviews, ...publishing]
    .slice(0, Math.max(0, Math.floor(limit)));
}
