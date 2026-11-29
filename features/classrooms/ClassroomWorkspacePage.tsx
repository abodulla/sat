"use client";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  ClipboardCheck,
  RefreshCcw,
  Search,
  Users,
} from "lucide-react";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";
import { TeacherGradebookPanel } from "./TeacherGradebookPanel";
import { TeacherFeedbackPanel } from "./TeacherFeedbackPanel";
import { ClassroomAnnouncements } from "./ClassroomAnnouncements";
import { TeacherIntelligencePanel } from "./TeacherIntelligencePanel";
import { ClassroomCalendar } from "./ClassroomCalendar";
import { RW_CATEGORIES, MATH_CATEGORIES } from "@/lib/core";
import type { ClassroomSection, RoomDetail, RoomSummary } from "./types";
import type { Page } from "@/features/studio/model";

export type ClassroomScreen =
  | "students"
  | "assignments"
  | "gradebook"
  | "feedback"
  | "analytics"
  | "lessons"
  | "calendar"
  | "messages"
  | "my-assignments";
type Role = "instructor" | "student";
type Props = {
  screen: ClassroomScreen;
  role: Role;
  openClassroom: (
    id: string,
    assignmentId?: string,
    section?: ClassroomSection,
  ) => void;
  onToast: (message: string, error?: boolean) => void;
  onOpenClassroomList: () => void;
  onNavigate?: (page: Page) => void;
};

const COPY: Record<
  ClassroomScreen,
  { title: string; intro: string; section: ClassroomSection }
> = {
  students: {
    title: "My Students",
    intro:
      "Review real class enrollments and handle incoming membership requests.",
    section: "enrollment",
  },
  assignments: {
    title: "Assignments & Quizzes",
    intro:
      "Create SAT assignments, monitor submissions and open classroom activities.",
    section: "activities",
  },
  gradebook: {
    title: "Gradebook",
    intro:
      "Filter actual submissions, review grades and export private reports.",
    section: "gradebook",
  },
  feedback: {
    title: "Feedback & Rubrics",
    intro:
      "Review student submissions, evaluate with rubrics, and deliver private constructive feedback.",
    section: "gradebook",
  },
  analytics: {
    title: "Class Analytics",
    intro:
      "Review learning evidence from submitted assignments, not invented estimates.",
    section: "analytics",
  },
  lessons: {
    title: "Lessons & Courses",
    intro:
      "Plan curriculum, organize SAT masterclass modules, and attach lessons to your classroom.",
    section: "resources",
  },
  calendar: {
    title: "Sessions & Calendar",
    intro:
      "Schedule class sessions and review your confirmed classroom events.",
    section: "calendar",
  },
  messages: {
    title: "Classroom Messages",
    intro:
      "Post announcements, share study updates, and pin important class reminders.",
    section: "resources",
  },
  "my-assignments": {
    title: "My Assignments",
    intro: "Find teacher-assigned SAT work, deadlines and submitted results.",
    section: "activities",
  },
};
function formatDate(value: string | null | undefined) {
  const timestamp = Date.parse(value ?? "");
  return Number.isFinite(timestamp)
    ? new Date(timestamp).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "No due date";
}
const INSTRUCTOR_SCREENS: readonly {
  screen: Exclude<ClassroomScreen, "my-assignments"> | "bank";
  page: Page;
  label: string;
}[] = [
  { screen: "students", page: "instructor-students", label: "Students" },
  {
    screen: "assignments",
    page: "instructor-assignments",
    label: "Assignments",
  },
  { screen: "bank", page: "instructor-question-bank", label: "Question bank" },
  { screen: "lessons", page: "instructor-lessons", label: "Lessons" },
  { screen: "gradebook", page: "instructor-gradebook", label: "Gradebook" },
  { screen: "feedback", page: "instructor-feedback", label: "Feedback" },
  { screen: "analytics", page: "instructor-analytics", label: "Analytics" },
  { screen: "calendar", page: "instructor-calendar", label: "Calendar" },
  { screen: "messages", page: "instructor-messages", label: "Messages" },
];
export function ClassroomWorkspacePage({
  screen,
  role,
  openClassroom,
  onToast,
  onOpenClassroomList,
  onNavigate,
}: Props) {
  const [list, setList] = useState<RoomSummary[]>([]);
  const [listError, setListError] = useState("");
  const [listLoading, setListLoading] = useState(true);
  const [selectedId, setSelectedId] = useState("");
  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [roomError, setRoomError] = useState("");
  const [roomLoading, setRoomLoading] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [query, setQuery] = useState("");
  const [assignmentFilter, setAssignmentFilter] = useState<
    "all" | "upcoming" | "past"
  >("all");
  const owner = role === "instructor";
  const copy = COPY[screen];

  useEffect(() => {
    const controller = new AbortController();
    setListLoading(true);
    setListError("");
    void dashboardJson<{ classrooms: RoomSummary[] }>(
      "/api/classrooms",
      controller.signal,
    )
      .then((response) => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(response.classrooms))
          throw Error("The classroom directory is invalid.");
        const available = response.classrooms.filter((item) =>
          owner
            ? item.role === "teacher"
            : item.role === "student" && item.status !== "pending",
        );
        setList(available);
        setSelectedId((previous) =>
          available.some((item) => item.id === previous)
            ? previous
            : (available[0]?.id ?? ""),
        );
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setListError(
            error instanceof Error ? error.message : "Classrooms unavailable.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setListLoading(false);
      });
    return () => controller.abort();
  }, [owner, refreshVersion]);
  useEffect(() => {
    if (!selectedId) {
      setRoom(null);
      return;
    }
    const controller = new AbortController();
    setRoom(null);
    setRoomError("");
    setRoomLoading(true);
    void dashboardJson<{ room: RoomDetail }>(
      "/api/classrooms/" + encodeURIComponent(selectedId),
      controller.signal,
    )
      .then((response) => {
        if (controller.signal.aborted) return;
        if (
          !response.room ||
          response.room.id !== selectedId ||
          response.room.role !== (owner ? "teacher" : "student")
        )
          throw Error("You do not have access to this classroom.");
        setRoom(response.room);
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setRoomError(
            error instanceof Error ? error.message : "Classroom unavailable.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setRoomLoading(false);
      });
    return () => controller.abort();
  }, [owner, selectedId, refreshVersion]);

  const refreshRoom = async () => {
    if (!selectedId) throw Error("Choose a classroom first.");
    const response = await dashboardJson<{ room: RoomDetail }>(
      "/api/classrooms/" + encodeURIComponent(selectedId),
      new AbortController().signal,
    );
    if (
      !response.room ||
      response.room.id !== selectedId ||
      response.room.role !== "teacher"
    )
      throw Error("Your classroom access changed. Refresh the page.");
    setRoom(response.room);
  };
  const assignments = room?.assignments ?? [];
  const matchedAssignments = assignments
    .filter((item) => {
      if (
        !(
          item.title +
          " " +
          item.description +
          " " +
          item.kind +
          " " +
          item.section
        )
          .toLowerCase()
          .includes(query.trim().toLowerCase())
      )
        return false;
      if (!owner || assignmentFilter === "all") return true;
      const due = item.dueAt ? Date.parse(item.dueAt) : NaN;
      const isPast = Number.isFinite(due) && due < Date.now();
      return assignmentFilter === "past" ? isPast : !isPast;
    })
    .sort((a, b) => {
      const left = a.dueAt ? Date.parse(a.dueAt) : Infinity;
      const right = b.dueAt ? Date.parse(b.dueAt) : Infinity;
      const leftTime = Number.isFinite(left) ? left : Infinity;
      const rightTime = Number.isFinite(right) ? right : Infinity;
      return leftTime - rightTime || a.title.localeCompare(b.title);
    });
  const members =
    room?.members.filter((item) =>
      item.name.toLowerCase().includes(query.trim().toLowerCase()),
    ) ?? [];
  const ownRoom = list.find((item) => item.id === selectedId);

  return (
    <div className="role-operation-page">
      <header className="role-operation-header">
        <div>
          <span className="role-operation-eyebrow">
            {owner ? "INSTRUCTOR" : "STUDENT"} / DIGITAL SAT
          </span>
          <h2>{copy.title}</h2>
          <p>{copy.intro}</p>
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={roomLoading || listLoading}
          onClick={() => setRefreshVersion((value) => value + 1)}
        >
          <RefreshCcw size={16} /> Refresh
        </button>
      </header>
      {owner && onNavigate && (
        <nav
          className="instructor-operations-nav"
          aria-label="Instructor teaching workflow"
        >
          {INSTRUCTOR_SCREENS.map((item) => (
            <button
              key={item.page}
              type="button"
              aria-current={item.screen === screen ? "page" : undefined}
              className={item.screen === screen ? "is-active" : ""}
              onClick={() => onNavigate(item.page)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      )}
      <section className="card role-operation-select">
        <label className="field" htmlFor="role-classroom-selection">
          <span>Approved classroom</span>
          <select
            id="role-classroom-selection"
            value={selectedId}
            disabled={listLoading || list.length === 0}
            onChange={(event) => {
              setQuery("");
              setAssignmentFilter("all");
              setSelectedId(event.target.value);
            }}
          >
            {list.length ? (
              list.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))
            ) : (
              <option value="">No classrooms</option>
            )}
          </select>
        </label>
        {selectedId && (
          <button
            className="btn secondary"
            type="button"
            onClick={() => openClassroom(selectedId, undefined, copy.section)}
          >
            Open full classroom <ArrowRight size={15} />
          </button>
        )}
      </section>
      {listError && (
        <p role="alert" className="dash-warning">
          {listError}
        </p>
      )}
      {listLoading && (
        <p role="status" className="card role-operation-status">
          Loading classrooms…
        </p>
      )}
      {!listLoading && !listError && list.length === 0 && (
        <section className="card role-operation-empty">
          <h3>
            {owner
              ? "Your first SAT classroom starts here"
              : "No approved classrooms yet"}
          </h3>
          <p>
            {owner
              ? "Create a class to invite students, publish original questions and assign SAT practice."
              : "Ask your teacher for a classroom code, then request enrollment."}
          </p>
          <button
            className="btn primary"
            type="button"
            onClick={onOpenClassroomList}
          >
            {owner ? "Create classroom" : "Join classroom"}{" "}
            <ArrowRight size={16} />
          </button>
        </section>
      )}
      {roomLoading && (
        <p role="status" className="card role-operation-status">
          Loading classroom data…
        </p>
      )}
      {roomError && (
        <p role="alert" className="dash-warning">
          {roomError}
        </p>
      )}
      {room && (
        <div className="role-operation-content">
          {owner &&
            (room.pendingMembers ?? []).length > 0 &&
            screen !== "students" && (
              <div className="instructor-operation-attention" role="status">
                <div>
                  <strong>
                    {room.pendingMembers!.length} enrollment request
                    {room.pendingMembers!.length === 1 ? "" : "s"} awaiting
                    review
                  </strong>
                  <p>
                    Only approved students can view SAT assignments and
                    classroom resources.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn secondary small"
                  onClick={() =>
                    openClassroom(room.id, undefined, "enrollment")
                  }
                >
                  Review members <ArrowRight size={14} />
                </button>
              </div>
            )}
          {owner ? (
            <div className="role-operation-metrics instructor-operation-metrics">
              <div className="card instructor-operation-classroom-card">
                <span>CURRENT CLASSROOM</span>
                <strong>{room.name}</strong>
              </div>
              <div className="card">
                <span>Enrolled students</span>
                <strong>{room.members.length}</strong>
              </div>
              <div className="card">
                <span>Published activities</span>
                <strong>{room.assignments.length}</strong>
              </div>
              <div className="card">
                <span>Recorded submissions</span>
                <strong>{room.submissions.length}</strong>
              </div>
              <div className="card">
                <span>Needing feedback</span>
                <strong>
                  {
                    room.submissions.filter(
                      (item) => !item.teacherFeedback && !item.teacherRubric,
                    ).length
                  }
                </strong>
              </div>
            </div>
          ) : (
            <div className="role-operation-metrics">
              <div className="card">
                <span>Classroom</span>
                <strong>{room.name}</strong>
              </div>
              <div className="card">
                <span>Published activities</span>
                <strong>{room.assignments.length}</strong>
              </div>
              <div className="card">
                <span>My submissions</span>
                <strong>{room.submissions.length}</strong>
              </div>
            </div>
          )}

          {screen === "students" && owner && (
            <>
              <div className="role-operation-section-head">
                <div>
                  <h3>Enrolled students</h3>
                  <p>
                    {room.members.length} approved ·{" "}
                    {(room.pendingMembers ?? []).length} pending requests
                  </p>
                </div>
                <button
                  className="btn primary"
                  type="button"
                  onClick={() =>
                    openClassroom(room.id, undefined, "enrollment")
                  }
                >
                  <Users size={16} /> Review enrollment
                </button>
              </div>
              {(room.pendingMembers ?? []).length > 0 && (
                <div className="card role-operation-notice">
                  <strong>Membership requests need your decision</strong>
                  <p>
                    Students cannot see private class materials until you
                    approve them.
                  </p>
                  <button
                    className="btn secondary"
                    onClick={() =>
                      openClassroom(room.id, undefined, "enrollment")
                    }
                  >
                    Review pending requests
                  </button>
                </div>
              )}
              <label className="role-operation-search">
                <Search size={16} />
                <input
                  placeholder="Find student by name"
                  aria-label="Search student names"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              {members.length ? (
                <div className="role-operation-cards">
                  {members.map((member) => {
                    const submitted = room.submissions.filter(
                      (item) => item.studentId === member.id,
                    );
                    const total = submitted.reduce(
                      (sum, item) => sum + item.total,
                      0,
                    );
                    const correct = submitted.reduce(
                      (sum, item) => sum + item.correct,
                      0,
                    );
                    const accuracy =
                      total > 0 ? Math.round((correct / total) * 100) : null;
                    return (
                      <article
                        className="card role-operation-row instructor-student-record"
                        key={member.id}
                      >
                        <span
                          className="role-operation-avatar"
                          aria-hidden="true"
                        >
                          {member.name.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="instructor-student-record__identity">
                          <strong>{member.name}</strong>
                          <small>Joined {formatDate(member.joinedAt)}</small>
                        </div>
                        <div className="instructor-student-record__performance">
                          <strong>{submitted.length}</strong>
                          <small>Submissions</small>
                        </div>
                        <div className="instructor-student-record__performance">
                          <strong>
                            {accuracy === null ? "—" : accuracy + "%"}
                          </strong>
                          <small>
                            {accuracy === null
                              ? "No graded work"
                              : "Question accuracy"}
                          </small>
                        </div>
                        <button
                          type="button"
                          className="btn secondary small"
                          onClick={() =>
                            openClassroom(room.id, undefined, "gradebook")
                          }
                        >
                          Open gradebook <ArrowRight size={14} />
                        </button>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="card role-operation-status">
                  {query
                    ? "No matching students."
                    : "No approved students yet."}
                </p>
              )}
            </>
          )}

          {(screen === "assignments" || screen === "my-assignments") && (
            <>
              <div className="role-operation-section-head">
                <div>
                  <h3>
                    {owner ? "Class assignments" : "Assigned SAT activities"}
                  </h3>
                  <p>
                    {assignments.length} published · Real submission records and
                    deadlines
                  </p>
                </div>
                {owner && (
                  <button
                    className="btn primary"
                    type="button"
                    onClick={() =>
                      openClassroom(room.id, undefined, "activities")
                    }
                  >
                    <ClipboardCheck size={16} /> Create assignment
                  </button>
                )}
              </div>
              <div className="instructor-operation-filter-row">
                <label className="role-operation-search">
                  <Search size={16} />
                  <input
                    placeholder="Search assignments"
                    aria-label="Search assignments"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </label>
                {owner && (
                  <div
                    className="instructor-operation-filters"
                    role="group"
                    aria-label="Assignment deadline filter"
                  >
                    {(
                      [
                        ["all", "All"],
                        ["upcoming", "Open / no deadline"],
                        ["past", "Past due"],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        type="button"
                        key={value}
                        aria-pressed={assignmentFilter === value}
                        className={
                          assignmentFilter === value ? "is-active" : ""
                        }
                        onClick={() => setAssignmentFilter(value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="role-operation-cards instructor-assignment-records">
                {matchedAssignments.map((item) => {
                  const sent = room.submissions.filter(
                    (record) => record.assignmentId === item.id,
                  );
                  const mine = owner ? null : sent[0];
                  const expired = Boolean(
                    item.dueAt && Date.parse(item.dueAt) < Date.now(),
                  );
                  return (
                    <article
                      className="card role-operation-assignment"
                      key={item.id}
                    >
                      <div className="role-operation-assignment-top">
                        <span className="tag">{item.kind}</span>
                        <span className="muted">
                          {item.count} questions · {item.durationMinutes} min
                        </span>
                      </div>
                      <h3>{item.title}</h3>
                      <p>{item.description || "SAT classroom practice"}</p>
                      <div className="role-operation-meta">
                        <span>
                          <CalendarDays size={14} /> {formatDate(item.dueAt)}
                        </span>
                        <span>
                          {owner
                            ? `${sent.length} submission${sent.length === 1 ? "" : "s"} · ${room.members.length} enrolled`
                            : mine
                              ? String(mine.correct) +
                                "/" +
                                String(mine.total) +
                                " correct · Submitted"
                              : expired
                                ? "Past due"
                                : "Not submitted"}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() =>
                          openClassroom(room.id, item.id, "activities")
                        }
                      >
                        {owner
                          ? "Open activity"
                          : mine
                            ? "Review results"
                            : "Open assignment"}{" "}
                        <ArrowRight size={15} />
                      </button>
                    </article>
                  );
                })}
                {!matchedAssignments.length && (
                  <p className="card role-operation-status">
                    {query || assignmentFilter !== "all"
                      ? "No activities match these filters."
                      : owner
                        ? "No published assignments yet. Open this classroom to create one."
                        : "No assignments published by this teacher yet."}
                  </p>
                )}
              </div>
            </>
          )}

          {screen === "gradebook" && owner && (
            <>
              <div className="role-operation-section-head">
                <div>
                  <h3>Live classroom gradebook</h3>
                  <p>
                    Filter recorded submissions and export a private CSV report.
                  </p>
                </div>
                <button
                  className="btn primary"
                  onClick={() => openClassroom(room.id, undefined, "gradebook")}
                >
                  Write feedback <ArrowRight size={15} />
                </button>
              </div>
              <TeacherGradebookPanel
                key={room.id}
                room={room}
                onWriteFeedback={() =>
                  openClassroom(room.id, undefined, "gradebook")
                }
              />
            </>
          )}
          {screen === "analytics" && owner && (
            <>
              <div className="role-operation-section-head">
                <div>
                  <h3>Recorded learning performance</h3>
                  <p>
                    Based on submitted classroom activities, not predicted
                    official SAT scores.
                  </p>
                </div>
                <button
                  className="btn secondary"
                  onClick={() => openClassroom(room.id, undefined, "analytics")}
                >
                  Open class analytics <ArrowRight size={15} />
                </button>
              </div>
              <TeacherIntelligencePanel room={room} />
            </>
          )}
          {screen === "calendar" && owner && (
            <>
              <div className="role-operation-section-head">
                <div>
                  <h3>Classroom calendar</h3>
                  <p>Schedule and update class events.</p>
                </div>
                <button
                  className="btn secondary"
                  onClick={() => openClassroom(room.id, undefined, "resources")}
                >
                  Class resources <ArrowRight size={15} />
                </button>
              </div>
              <ClassroomCalendar
                key={room.id}
                room={room}
                onRefresh={refreshRoom}
                onToast={onToast}
              />
            </>
          )}
          {screen === "feedback" && owner && (
            <>
              <div className="role-operation-section-head">
                <div>
                  <h3>Submission feedback and rubrics</h3>
                  <p>
                    Review student submissions, deliver written feedback, and
                    evaluate performance.
                  </p>
                </div>
                <button
                  className="btn primary"
                  onClick={() => openClassroom(room.id, undefined, "gradebook")}
                >
                  Full gradebook <ArrowRight size={15} />
                </button>
              </div>
              <TeacherFeedbackPanel
                room={room}
                onRefresh={refreshRoom}
                onToast={onToast}
              />
              <TeacherGradebookPanel
                key={room.id + "-feedback"}
                room={room}
                onWriteFeedback={() =>
                  openClassroom(room.id, undefined, "gradebook")
                }
              />
            </>
          )}
          {screen === "messages" && owner && (
            <>
              <div className="role-operation-section-head">
                <div>
                  <h3>Classroom Announcements</h3>
                  <p>
                    Publish reminders, course updates, and notes for all
                    enrolled students.
                  </p>
                </div>
              </div>
              <ClassroomAnnouncements
                roomId={room.id}
                isOwner={owner}
                announcements={room.announcements ?? []}
                onRefresh={refreshRoom}
                onToast={onToast}
              />
            </>
          )}
          {screen === "lessons" && owner && (
            <>
              <div className="role-operation-section-head">
                <div>
                  <h3>SAT Lessons & Curriculum Planner</h3>
                  <p>
                    Curriculum modules and masterclass topics available to teach
                    and assign to this classroom.
                  </p>
                </div>
                <button
                  className="btn primary"
                  onClick={() =>
                    openClassroom(room.id, undefined, "activities")
                  }
                >
                  Create assignment from lesson <ArrowRight size={15} />
                </button>
              </div>
              <div
                style={{
                  display: "grid",
                  gap: 16,
                  gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))",
                }}
              >
                <article className="card" style={{ padding: 20 }}>
                  <h4 style={{ fontSize: "1.05rem", marginBottom: 8 }}>
                    Reading & Writing Curriculum
                  </h4>
                  <p
                    style={{
                      fontSize: "0.88rem",
                      color: "var(--v2-muted)",
                      marginBottom: 14,
                    }}
                  >
                    Core domains for the Digital SAT Reading & Writing section.
                  </p>
                  <ul
                    style={{
                      listStyle: "none",
                      padding: 0,
                      margin: 0,
                      display: "grid",
                      gap: 8,
                    }}
                  >
                    {RW_CATEGORIES.map((cat) => (
                      <li
                        key={cat}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "8px 12px",
                          borderRadius: 8,
                          background: "var(--v2-subtle)",
                          border: "1px solid var(--v2-border)",
                          fontSize: "0.88rem",
                        }}
                      >
                        <span>{cat}</span>
                        <button
                          type="button"
                          className="btn small secondary"
                          onClick={() =>
                            openClassroom(room.id, undefined, "activities")
                          }
                        >
                          Assign
                        </button>
                      </li>
                    ))}
                  </ul>
                </article>
                <article className="card" style={{ padding: 20 }}>
                  <h4 style={{ fontSize: "1.05rem", marginBottom: 8 }}>
                    Math Curriculum
                  </h4>
                  <p
                    style={{
                      fontSize: "0.88rem",
                      color: "var(--v2-muted)",
                      marginBottom: 14,
                    }}
                  >
                    Core domains for the Digital SAT Math section.
                  </p>
                  <ul
                    style={{
                      listStyle: "none",
                      padding: 0,
                      margin: 0,
                      display: "grid",
                      gap: 8,
                    }}
                  >
                    {MATH_CATEGORIES.map((cat) => (
                      <li
                        key={cat}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "8px 12px",
                          borderRadius: 8,
                          background: "var(--v2-subtle)",
                          border: "1px solid var(--v2-border)",
                          fontSize: "0.88rem",
                        }}
                      >
                        <span>{cat}</span>
                        <button
                          type="button"
                          className="btn small secondary"
                          onClick={() =>
                            openClassroom(room.id, undefined, "activities")
                          }
                        >
                          Assign
                        </button>
                      </li>
                    ))}
                  </ul>
                </article>
              </div>
            </>
          )}
        </div>
      )}
      {ownRoom && (
        <p className="role-operation-footnote">
          {owner
            ? "Only the owning instructor may manage class records."
            : "Only approved classroom members can view these assignments."}
        </p>
      )}
    </div>
  );
}
