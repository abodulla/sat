import { learnerDeadline } from "@/lib/domain/classroom-attempt-timing";
import "server-only";
import { loggedInAccount } from "./auth/sessions";
import { getRoomForUser, userClassrooms } from "../classrooms";
import { classroomStudyCommitments } from "../domain/study-commitments.ts";
import { agentClassroomCommitments } from "../domain/study-agent.ts";

const unavailable = (note: string) => ({
  available: false as const,
  commitments: [],
  note,
});

/** Reauthenticate and recheck each room before projecting metadata for the model. */
export async function studentStudyCommitmentsEvidence(userId: string) {
  try {
    const actor = await loggedInAccount();
    if (!actor || actor.id !== userId)
      return unavailable(
        "Your current student session could not be verified. Sign in again before using classroom schedule evidence.",
      );
    if (actor.role !== "student")
      return unavailable(
        "Classroom study commitments are available only to student accounts. No instructor-owned classes or student records were read.",
      );
    const rooms = (await userClassrooms(actor)).filter(
      (room) => room.role === "student" && room.status === "approved",
    );
    const sources = await Promise.all(
      rooms.map(async (entry) => {
        const { room, role } = await getRoomForUser(entry.id, actor);
        if (role !== "student")
          throw Error("Student classroom access changed.");
        return {
          id: room.id,
          name: room.name,
          assignments: room.assignments.map((assignment) => ({
            id: assignment.id,
            title: assignment.title,
            kind: assignment.kind,
            dueAt: learnerDeadline(assignment,actor.id),
            durationMinutes: assignment.durationMinutes,
          })),
          events: room.events ?? [],
          submissions: room.submissions
            .filter((item) => item.studentId === actor.id)
            .map((item) => ({ assignmentId: item.assignmentId })),
        };
      }),
    );
    const asOf = new Date().toISOString();
    return agentClassroomCommitments(
      classroomStudyCommitments(sources, asOf),
      asOf,
    );
  } catch {
    // A failed or revoked room is not an empty schedule. Do not provide a
    // partial list that the model could mistake for complete availability.
    return unavailable(
      "Classroom commitments could not be fully verified. Your schedule is unknown; do not assume you are free. Refresh the Study Calendar and try again before planning around coursework.",
    );
  }
}
