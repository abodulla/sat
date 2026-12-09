"use client";
import { ArrowRight, GraduationCap } from "lucide-react";
import { useEffect, useRef } from "react";
import { ClassroomAttempt } from "./ClassroomAttempt";
import { ClassroomDetail } from "./ClassroomDetail";
import { ClassroomList } from "./ClassroomList";
import { StudentClassroomList } from "./StudentClassroomList";
import {
  useClassroomsController,
  type ClassroomsProps,
} from "./useClassroomsController";
export function ClassroomsPanel(
  props: ClassroomsProps & { onSignIn: () => void },
) {
  const controller = useClassroomsController(props);
  const { activity, room } = controller;
  const { mode, classroomFocus } = props;
  const lastFocus = useRef<number | null>(null);
  useEffect(() => {
    if (
      mode !== "cloud" ||
      !classroomFocus ||
      lastFocus.current === classroomFocus.version
    )
      return;
    lastFocus.current = classroomFocus.version;
    void controller.openRoom(classroomFocus.roomId);
  }, [mode, classroomFocus?.roomId, classroomFocus?.version]);
  if (mode !== "cloud")
    return (
      <header className="teaching-banner">
        <div className="teaching-banner-copy">
          <span className="teaching-kicker">
            <GraduationCap size={16} /> Student workspace
          </span>
          <h2>My Classrooms</h2>
          <p>
            Sign in to join your instructor’s classroom, submit assignments, and
            read private feedback.
          </p>
          <button
            type="button"
            className="teaching-banner-action"
            onClick={props.onSignIn}
          >
            Sign in <ArrowRight size={16} />
          </button>
        </div>
      </header>
    );
  if (activity)
    return <ClassroomAttempt {...controller} {...props} activity={activity} />;
  if (room)
    return (
      <ClassroomDetail
        key={room.id}
        {...controller}
        {...props}
        room={room}
        focusAssignmentId={
          classroomFocus?.roomId === room.id
            ? classroomFocus.assignmentId
            : undefined
        }
        focusSection={
          classroomFocus?.roomId === room.id
            ? classroomFocus.section
            : undefined
        }
      />
    );
  if (props.accountRole === "student") return <StudentClassroomList {...controller} />;
  return <ClassroomList {...controller} {...props} />;
}
