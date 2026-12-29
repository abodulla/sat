"use client";
import {
  ArrowRight,
  CalendarDays,
  GraduationCap,
  RefreshCcw,
} from "lucide-react";
import type { Page } from "@/features/studio/model";
import type { StudentClassroomTodo } from "@/lib/domain/classroom-todos";
import {
  useDashboardResource,
  dashboardJson,
} from "./hooks/useDashboardResource";

type ClassroomTasks = {
  todos: StudentClassroomTodo[];
  openCount: number;
  closedCount: number;
  enrolledCount: number;
  pendingEnrollmentCount: number;
};
const loadClassroomTasks = (signal: AbortSignal) =>
  dashboardJson<ClassroomTasks>("/api/dashboard/student-todos", signal);

/** Always reads the signed-in student's approved classrooms; never cached
 * between accounts or populated from static seed data.
 */
export function StudentClassroomActions({
  navigate,
  openClassroom,
}: {
  navigate: (page: Page) => void;
  openClassroom: (roomId: string, assignmentId?: string) => void;
}) {
  const { data, loading, error, refresh } =
    useDashboardResource(loadClassroomTasks);
  return (
    <section className="ov-card study-classrooms">
      <h3 className="studio-sr">My classroom assignments</h3>
      {loading ? (
        <p className="dash-empty" role="status">
          Loading classroom assignments…
        </p>
      ) : error ? (
        <div role="alert" className="dash-warning">
          {error}{" "}
          <button type="button" className="btn ghost small" onClick={refresh}>
            <RefreshCcw size={14} /> Retry
          </button>
        </div>
      ) : !data ? (
        <p className="dash-empty">Classroom records are unavailable.</p>
      ) : (
        <>
          {data.todos.length ? (
            <ul className="student-assignment-list">
              {data.todos.slice(0, 5).map((todo) => (
                <li key={todo.roomId + ":" + todo.id}>
                  <span
                    className={`student-assignment-icon ${todo.status === "closed" ? "closed" : ""}`}
                  >
                    <GraduationCap size={23} aria-hidden />
                  </span>
                  <div className="student-assignment-copy">
                    <strong>{todo.title}</strong>
                    <span>
                      {todo.roomName} · {todo.kind} · {todo.count}{" "}
                      {todo.count === 1 ? "question" : "questions"}
                    </span>
                  </div>
                  <span
                    className={`student-assignment-due ${todo.status === "closed" ? "closed" : ""}`}
                  >
                    <CalendarDays size={14} aria-hidden="true" />
                    {todo.dueAt ? (
                      <time dateTime={todo.dueAt}>
                        {todo.status === "closed" ? "Past due" : "Due"}{" "}
                        {new Date(todo.dueAt).toLocaleString("en-US", {
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </time>
                    ) : (
                      "No due date"
                    )}
                  </span>
                  <button
                    type="button"
                    className={`btn small ${todo.status === "open" ? "secondary" : "ghost"}`}
                    onClick={() => openClassroom(todo.roomId, todo.id)}
                  >
                    {todo.status === "open"
                      ? "Open assignment"
                      : "View classroom"}{" "}
                    <ArrowRight size={15} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="student-assignment-empty">
              <GraduationCap size={25} aria-hidden="true" />
              <div>
                <strong>No assignments to show</strong>
                <p>
                  {data.pendingEnrollmentCount
                    ? `${data.pendingEnrollmentCount} pending classroom ${data.pendingEnrollmentCount === 1 ? "request" : "requests"}`
                    : data.enrolledCount
                      ? `You’re caught up in ${data.enrolledCount} ${data.enrolledCount === 1 ? "class" : "classes"}.`
                      : "Join a classroom to receive assignments from your instructor."}
                </p>
              </div>
            </div>
          )}
          <button
            type="button"
            className="study-link"
            onClick={() =>
              navigate(data.todos.length ? "student-assignments" : "classrooms")
            }
          >
            {data.todos.length
              ? `All assignments · ${data.openCount} open`
              : "View classrooms"}{" "}
            <ArrowRight size={15} />
          </button>
        </>
      )}
    </section>
  );
}
