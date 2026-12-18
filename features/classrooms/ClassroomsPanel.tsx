"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
  const { t: ui } = useInterfaceLanguage();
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
      <div className="student-analytics">
        <header className="analytics-header">
          <div><h2>{ui("My Classrooms")}</h2><p>{ui("Join your instructor’s classroom, access coursework, and read private feedback.")}</p></div>
        </header>
        <section className="card analytics-card">
          <div className="analytics-card-heading">
            <span className="analytics-icon"><GraduationCap size={22} aria-hidden="true" /></span>
            <div><h3>{ui("Sign in to your classroom")}</h3><p>{ui("Classroom access requires an approved student membership.")}</p></div>
          </div>
          <button type="button" className="btn primary" onClick={props.onSignIn}>{ui("Sign in")} <ArrowRight size={16} aria-hidden="true" /></button>
        </section>
      </div>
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
