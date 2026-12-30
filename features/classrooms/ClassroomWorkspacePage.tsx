"use client";
import { useContext, useEffect, useRef, useState } from "react";
import { OverviewAI } from "@/features/dashboard/components/Overview";
import { StudioError, StudioLoading } from "@/components/atoms/StudioStatus";
import { buildGradebook } from "@/lib/domain/gradebook";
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
import { TeachingEvidence } from "./TeachingEvidence";
import { ClassWorkshop } from "./ClassWorkshop";
import { TeacherIntelligencePanel } from "./TeacherIntelligencePanel";
import { ClassroomCalendar } from "./ClassroomCalendar";
import { ClassroomFiles } from "./ClassroomFiles";
import type { ClassroomSection, RoomDetail, RoomSummary } from "./types";
import { ClassroomMessagesPanel } from "./ClassroomMessagesPanel";
import { ClassroomRubrics } from "./ClassroomRubrics";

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
  accountId: string;
  screen: ClassroomScreen;
  role: Role;
  openClassroom: (
    id: string,
    assignmentId?: string,
    section?: ClassroomSection,
  ) => void;
  onToast: (message: string, error?: boolean) => void;
  onOpenClassroomList: () => void;
  selectedId: string;
  onSelectRoom: (id: string) => void;
  bankSelectionCount?: number;
  onOpenQuestionBank?: () => void;
};

const COPY: Record<
  ClassroomScreen,
  { title: string; intro: string; section: ClassroomSection }
> = {
  students: {
    title: "My Students",
    intro: "Review enrollment requests and find students in each classroom.",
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
    intro: "Filter submissions, review grades, and export a class report.",
    section: "gradebook",
  },
  feedback: {
    title: "Feedback & Rubrics",
    intro:
      "Review student submissions, evaluate with rubrics, and deliver private feedback.",
    section: "gradebook",
  },
  analytics: {
    title: "Class Analytics",
    intro: "Review scores and skill patterns from submitted assignments.",
    section: "analytics",
  },
  lessons: {
    title: "Lesson Materials",
    intro: "Share lesson files with the students enrolled in this classroom.",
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
      "Message individual students or post an announcement for your class.",
    section: "messages",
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
    ? new Date(timestamp).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "No due date";
}
// Render only this classroom's eligible assignments, including individual extensions.
function StudentRecord({ room, studentId }: { room: RoomDetail; studentId: string }) {
  const [open, setOpen] = useState(false);
  const rows = open ? buildGradebook(room, { studentId }) : [];
  return (
    <details className="student-work-record" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>Student coursework</summary>
      {open && (rows.length ? (
        <ul>
          {rows.map(row => (
            <li key={row.assignmentId}>
              <div>
                <strong>{row.assignmentTitle}</strong>
                <small>{row.dueAt ? "Due " + formatDate(row.dueAt) : "No deadline"}</small>
              </div>
              <span className={"gradebook-status " + row.status}>
                {row.status.charAt(0).toUpperCase() + row.status.slice(1)}
              </span>
              {row.submissionId && (
                <span>{row.correct}/{row.total} correct · {row.feedback ? "Feedback provided" : "Needs feedback"}</span>
              )}
            </li>
          ))}
        </ul>
      ) : <p>No classroom work assigned to this student.</p>)}
    </details>
  );
}

export function ClassroomWorkspacePage({
  accountId,
  screen,
  role,
  openClassroom,
  onToast,
  onOpenClassroomList,
  selectedId,
  onSelectRoom,
  bankSelectionCount = 0,
  onOpenQuestionBank,
}: Props) {
  const [list, setList] = useState<RoomSummary[]>([]);
  const [listError, setListError] = useState("");
  const [listLoading, setListLoading] = useState(true);
  const [feedbackTarget, setFeedbackTarget] = useState<{
    id: string;
    version: number;
  } | null>(null);
  const currentRoomId = useRef(selectedId);
  useEffect(() => {
    currentRoomId.current = selectedId;
  }, [selectedId]);
  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [roomError, setRoomError] = useState("");
  const [roomLoading, setRoomLoading] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const searchField = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [assignmentFilter, setAssignmentFilter] = useState<
    "all" | "upcoming" | "past"
  >("all");
  const owner = role === "instructor";
  const ai = useContext(OverviewAI) && owner;
  // A refresh can remove the last available room and abort its in-flight read.
  const readingRoom = roomLoading && (!ai || !!selectedId);
  const refresh = () => setRefreshVersion((value) => value + 1);
  const copy = COPY[screen];

  useEffect(() => {
    const controller = new AbortController();
    setListLoading(true);
    setListError("");
    void dashboardJson<{ classrooms: RoomSummary[] }>(
      "/api/classrooms",
      controller.signal,
      accountId,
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
        if (!available.some((item) => item.id === currentRoomId.current))
          onSelectRoom(available[0]?.id ?? "");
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
  }, [accountId, owner, refreshVersion, onSelectRoom]);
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
      accountId,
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
  }, [accountId, owner, selectedId, refreshVersion]);

  const refreshRoom = async () => {
    if (!selectedId) throw Error("Choose a classroom first.");
    const response = await dashboardJson<{ room: RoomDetail }>(
      "/api/classrooms/" + encodeURIComponent(selectedId),
      new AbortController().signal,
      accountId,
    );
    if (
      !response.room ||
      response.room.id !== selectedId ||
      response.room.role !== "teacher"
    )
      throw Error("Your classroom access changed. Refresh the page.");
    if (currentRoomId.current === selectedId) setRoom(response.room);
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
      return leftTime - rightTime || a.title.localeCompare(b.title, "en-US");
    });
  const members =
    room?.members.filter((item) =>
      item.name.toLowerCase().includes(query.trim().toLowerCase()),
    ) ?? [];

  return (
    <div className="role-operation-page">
      <header className="role-operation-header">
        <div>
          <h2>{copy.title}</h2>
          <p>{copy.intro}</p>
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={readingRoom || listLoading}
          onClick={refresh}
        >
          <RefreshCcw size={16} /> Refresh
        </button>
      </header>
      {ai && screen === "assignments" && bankSelectionCount > 0 && (
        <div className="bank-selection-bar">
          <div>
            <strong>{bankSelectionCount} {bankSelectionCount === 1 ? "question" : "questions"} selected from your bank</strong>
            <p>Choose a classroom and create an assignment with at least {bankSelectionCount} {bankSelectionCount === 1 ? "question" : "questions"}.</p>
          </div>
          {onOpenQuestionBank && (
            <button type="button" className="btn secondary" onClick={onOpenQuestionBank}>Review selection</button>
          )}
        </div>
      )}
      {list.length > 0 && (
        <section className="card role-operation-select">
          <label className="field" htmlFor="role-classroom-selection">
            <span id="classroom-selector-label">
              {owner ? "Teaching classroom" : "Enrolled classroom"}
            </span>
            <select
              id="role-classroom-selection"
              aria-labelledby="classroom-selector-label"
              value={selectedId}
              disabled={listLoading || list.length === 0}
              onChange={(event) => {
                const roomId = event.target.value;
                if (roomId === selectedId) return;
                setQuery("");
                setAssignmentFilter("all");
                setRoom(null);
                setFeedbackTarget(null);
                onSelectRoom(roomId);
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
            {!listError && !listLoading && <span role="status" style={{overflowWrap:"anywhere", whiteSpace:"normal"}}>{list.find(r=>r.id===selectedId)?.name}</span>}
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
      )}
      {listError && (ai ? (
        <StudioError title="Classroom list unavailable" message={listError} onRetry={refresh} busy={readingRoom || listLoading} />
      ) : (
        <p role="alert" className="dash-warning">
          {listError}
        </p>
      ))}
      {listLoading && (ai ? <StudioLoading>Loading classrooms…</StudioLoading> : (
        <p role="status" className="card role-operation-status">
          Loading classrooms…
        </p>
      ))}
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
      {readingRoom && (!ai || !listLoading) && (ai ? <StudioLoading>Loading classroom data…</StudioLoading> : (
        <p role="status" className="card role-operation-status">
          Loading classroom data…
        </p>
      ))}
      {roomError && (!ai || !!selectedId) && (ai ? (
        <StudioError title="Classroom unavailable" message={roomError} onRetry={refresh} busy={readingRoom || listLoading} />
      ) : (
        <p role="alert" className="dash-warning">
          {roomError}
        </p>
      ))}
      {room && room.id === selectedId && (
        <div className="role-operation-content">
          {owner &&
            (room.pendingMembers ?? []).length > 0 &&
            screen !== "students" && (
              <div className="instructor-operation-attention" role="status">
                <div>
                  <strong>
                    {room.pendingMembers!.length} enrollment request
                    {room.pendingMembers!.length === 1 ? "" : "s"} awaiting review
                  </strong>
                  <p>
                    Only approved students can view SAT assignments and classroom resources.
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
          {!owner && (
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
                  <Users size={16} />{" "}
                  {room.pendingMembers?.length ? "Review pending requests" : "Review enrollment"}
                </button>
              </div>
              <label className="role-operation-search">
                <Search size={16} />
                <input
                  ref={searchField} placeholder="Find student by name"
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
                        {ai && <StudentRecord room={room} studentId={member.id} />}
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="card role-operation-status" role="status">
                  {query.trim()
                    ? <>No matching students. <button type="button" className="btn ghost small" onClick={() => { setQuery(""); searchField.current?.focus(); }}>Clear search</button></>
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
                  <p>{assignments.length} published</p>
                </div>
                {owner && (
                  <button
                    className="btn primary"
                    type="button"
                    onClick={() => openClassroom(room.id, undefined, "compose")}
                  >
                    <ClipboardCheck size={16} /> Create assignment
                  </button>
                )}
              </div>
              <div className="instructor-operation-filter-row">
                <label className="role-operation-search">
                  <Search size={16} />
                  <input
                    ref={searchField} placeholder="Search assignments"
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
                  <p className="card role-operation-status" role="status">
                    {query.trim() || assignmentFilter !== "all"
                      ? <>No activities match these filters. <button type="button" className="btn ghost small" onClick={() => {
                          setQuery("");
                          setAssignmentFilter("all");
                          searchField.current?.focus();
                        }}>Clear filters</button></>
                      : owner
                        ? "No published activities yet. Select Create assignment to add one."
                        : "No assignments published by this teacher yet."}
                  </p>
                )}
              </div>
            </>
          )}

          {(screen === "gradebook" || screen === "feedback") && owner && (
            <>
              <TeacherGradebookPanel
                key={room.id}
                room={room}
                initialFeedbackStatus={screen === "feedback" ? "missing" : ""}
                onWriteFeedback={(id) =>
                  setFeedbackTarget({ id, version: Date.now() })
                }
              />
              <TeacherFeedbackPanel
                key={room.id + "-feedback"}
                room={room}
                onRefresh={refreshRoom}
                onToast={onToast}
                target={feedbackTarget}
              />
              {screen === "feedback" && (
                <ClassroomRubrics
                  key={room.id + "-rubric"}
                  room={room}
                  onRefresh={refreshRoom}
                  onToast={onToast}
                />
              )}
            </>
          )}
          {screen === "analytics" && owner && (
            <>
              {accountId && <ClassWorkshop teacher accountId={accountId} roomId={room.id}/> }
              <TeacherIntelligencePanel room={room} accountId={accountId} />
              {accountId && <TeachingEvidence audience="teacher" roomId={room.id} accountId={accountId}/>}
            </>
          )}
          {screen === "calendar" && owner && (
            <ClassroomCalendar
              key={room.id}
              room={room}
              onRefresh={refreshRoom}
              onToast={onToast}
            />
          )}
          {screen === "messages" && owner && (
            <>
              {accountId && <ClassWorkshop teacher questions accountId={accountId} roomId={room.id}/> }
              <ClassroomMessagesPanel
                key={room.id}
                accountId={accountId}
                roomId={room.id}
                approvedStudents={room.members}
                onToast={onToast}
              />
              <ClassroomAnnouncements
                roomId={room.id}
                isOwner
                announcements={room.announcements ?? []}
                onRefresh={refreshRoom}
                onToast={onToast}
              />
            </>
          )}
          {screen === "lessons" && owner && (
            <>
              <ClassroomFiles
                key={room.id}
                roomId={room.id}
                files={room.files ?? []}
                isOwner={owner}
                onRefresh={refreshRoom}
                onToast={onToast}
              />
              <div className="role-operation-section-head">
                <button
                  className="btn primary"
                  type="button"
                  onClick={() => openClassroom(room.id, undefined, "compose")}
                >
                  Create assignment <ArrowRight size={16} />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
