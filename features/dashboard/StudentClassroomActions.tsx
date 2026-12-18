"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
  const { t: ui } = useInterfaceLanguage();
  const { data, loading, error, refresh } =
    useDashboardResource(loadClassroomTasks);
  return (
    <DashboardPanel
      title={ui("My classroom assignments")}
      className="student-assignments-overview"
      action={
        <button
          type="button"
          className="btn ghost small"
          onClick={() => navigate("classrooms")}
        >
          {ui("View classrooms")} <ArrowRight size={15} />
        </button>
      }
    >
      {loading ? (
        <p className="dash-empty" role="status">
          {ui("Loading classroom assignments…")}
        </p>
      ) : error ? (
        <div role="alert" className="dash-warning">
          {error}{" "}
          <button type="button" className="btn ghost small" onClick={refresh}>
            <RefreshCcw size={14} /> {ui("Retry")}
          </button>
        </div>
      ) : !data ? (
        <p className="dash-empty">{ui("Classroom records are unavailable.")}</p>
      ) : (
        <>
          <div className="student-assignment-summary">
            <span>
              <strong>{data.openCount}</strong> {ui("to complete")}
            </span>
            <span>
              <strong>{data.enrolledCount}</strong> {ui("joined")}{" "}
              {data.enrolledCount === 1 ? ui("class") : ui("classes")}
            </span>
            {data.pendingEnrollmentCount > 0 && (
              <span>
                <strong>{data.pendingEnrollmentCount}</strong> {ui("pending")}{" "}
                {data.pendingEnrollmentCount === 1 ? ui("request") : ui("requests")}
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
                      {todo.count === 1 ? ui("question") : ui("questions")}
                    </span>
                  </div>
                  <span
                    className={`student-assignment-due ${todo.status === "closed" ? "closed" : ""}`}
                  >
                    <CalendarDays size={14} aria-hidden="true" />
                    {todo.dueAt ? (
                      <time dateTime={todo.dueAt}>
                        {todo.status === "closed" ? ui("Past due") : ui("Due")}{" "}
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
                      ? ui("Open assignment")
                      : ui("View classroom")}{" "}
                    <ArrowRight size={15} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="student-assignment-empty">
              <GraduationCap size={25} aria-hidden="true" />
              <div>
                <strong>{ui("No assignments to show")}</strong>
                <p>
                  {data.pendingEnrollmentCount
                    ? ui("Your classroom requests are pending.")
                    : data.enrolledCount
                      ? ui("You’re caught up on classroom assignments.")
                      : ui("Join a classroom to receive assignments from your instructor.")}
                </p>
              </div>
            </div>
          )}
        </>
      )}
    </DashboardPanel>
  );
}
