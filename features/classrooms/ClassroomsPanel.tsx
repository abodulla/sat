"use client";
import { Head, Note } from "@/features/academy/shared";
import { ClassroomAttempt } from "./ClassroomAttempt";
import { ClassroomDetail } from "./ClassroomDetail";
import { ClassroomList } from "./ClassroomList";
import {
  useClassroomsController,
  type ClassroomsProps,
} from "./useClassroomsController";
export function ClassroomsPanel(props: ClassroomsProps) {
  const controller = useClassroomsController(props);
  const { activity, room } = controller;
  const { mode } = props;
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
  if (room) return <ClassroomDetail {...controller} {...props} room={room} />;
  return <ClassroomList {...controller} {...props} />;
}
