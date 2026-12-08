"use client";
import {
  ArrowRight,
  BookOpen,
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
import { DashboardPanel } from "./components/DashboardPanel";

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
    <DashboardPanel
      title="My classroom assignments"
      className="student-assignments-overview"
      action={
        <button
          type="button"
          className="btn ghost small"
          onClick={() => navigate("classrooms")}
        >
          View classrooms <ArrowRight size={15} />
        </button>
      }
    >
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
          <div className="student-assignment-summary">
            <span>
              <strong>{data.openCount}</strong> to complete
            </span>
            <span>
              <strong>{data.enrolledCount}</strong> joined{" "}
              {data.enrolledCount === 1 ? "class" : "classes"}
            </span>
            {data.pendingEnrollmentCount > 0 && (
              <span>
                <strong>{data.pendingEnrollmentCount}</strong> pending{" "}
                {data.pendingEnrollmentCount === 1 ? "request" : "requests"}
              </span>
            )}
          </div>
          {data.todos.length ? (
            <ul className="student-assignment-list">
              {data.todos.slice(0, 5).map((todo) => (
                <li key={todo.roomId + ":" + todo.id}>
                  <span
                    className={`student-assignment-icon ${todo.status === "closed" ? "closed" : ""}`}
                  >
                    <BookOpen size={19} aria-hidden="true" />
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
                        {new Date(todo.dueAt).toLocaleString(undefined, {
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
                    ? "Your classroom requests are pending."
                    : data.enrolledCount
                      ? "You’re caught up on classroom assignments."
                      : "Join a classroom to receive assignments from your instructor."}
                </p>
              </div>
            </div>
          )}
        </>
      )}
    </DashboardPanel>
  );
}
