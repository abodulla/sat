"use client";
import { Head, Note } from "@/features/academy/shared";
import {useEffect,useRef} from "react";
import { ClassroomAttempt } from "./ClassroomAttempt";
import { ClassroomDetail } from "./ClassroomDetail";
import { ClassroomMessagesPanel } from "./ClassroomMessagesPanel";
import { ClassroomList } from "./ClassroomList";
import {
  useClassroomsController,
  type ClassroomsProps,
} from "./useClassroomsController";
export function ClassroomsPanel(props: ClassroomsProps) {
  const controller = useClassroomsController(props);
  const { activity, room } = controller;
  const { mode,classroomFocus } = props;
  const lastFocus=useRef<number|null>(null);
  useEffect(()=>{
    if(mode!=="cloud"||!classroomFocus||lastFocus.current===classroomFocus.version)return;
    lastFocus.current=classroomFocus.version;
    void controller.openRoom(classroomFocus.roomId);
  },[mode,classroomFocus?.roomId,classroomFocus?.version]);
  if (mode !== "cloud")
    return (
      <>
        <Head
          title="Classrooms"
          description="Teachers and students can work together in shared courses."
        />
        <section className="card">
          <Note>
            Classrooms need a cloud account to keep teacher assignments,
            membership, and submissions private across devices. Sign out and
            create or sign in to an account to use them. Your current local
            study data will remain on this device.
          </Note>
        </section>
      </>
    );
  if (activity)
    return <ClassroomAttempt {...controller} {...props} activity={activity} />;
  if (room) return (
    <>
      <ClassroomDetail {...controller} {...props} room={room}
        focusAssignmentId={classroomFocus?.roomId===room.id?classroomFocus.assignmentId:undefined}
        focusGradebook={classroomFocus?.roomId===room.id&&classroomFocus.section==="gradebook"}
        focusSection={classroomFocus?.roomId===room.id?classroomFocus.section:undefined} />
      {room.role === "teacher" && (
        <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 16px 28px" }}>
          <ClassroomMessagesPanel
            roomId={room.id}
            approvedStudents={room.members.map((member) => ({ id: member.id, name: member.name }))}
            onToast={props.onToast}
          />
        </div>
      )}
    </>
  );
  return <ClassroomList {...controller} {...props} />;
}
