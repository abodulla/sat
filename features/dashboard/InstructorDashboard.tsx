"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { StudioError, StudioLoading } from "@/components/atoms/StudioStatus";

import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  MessageSquareText,
  RefreshCcw,
  Users,
} from "lucide-react";
import {
  instructorPriorities,
  type InstructorFeedbackRoom,
  type InstructorRoomSnapshot,
} from "@/lib/domain/instructor-priorities";
import type { ClassroomSection } from "@/features/classrooms/types";
import type { Page } from "@/features/studio/model";
import { ApiError } from "@/lib/client/api";
import { DashboardPanel } from "./components/DashboardPanel";
import { DashboardStat } from "./components/DashboardStat";
import {
  dashboardJson,
  useDashboardResource,
} from "./hooks/useDashboardResource";

type BankQuestion = { id: string; status: string; exam: string };
type FeedbackSummary = {
  rooms: InstructorFeedbackRoom[];
  awaitingFeedback: number;
  submittedTotal: number;
};
type InstructorData = {
  rooms: InstructorRoomSnapshot[];
  questions: BankQuestion[];
  feedback: FeedbackSummary | null;
};

async function loadInstructorData(
  signal: AbortSignal,
): Promise<InstructorData> {
  const [classrooms, bank, review] = await Promise.all([
    dashboardJson<{ classrooms: InstructorRoomSnapshot[] }>(
      "/api/classrooms",
      signal,
    ),
    dashboardJson<{ questions: BankQuestion[] }>(
      "/api/question-bank",
      signal,
    ).catch((error: unknown) => {
      if (error instanceof ApiError && [403, 429].includes(error.status))
        return { questions: [] };
      throw error;
    }),
    dashboardJson<FeedbackSummary>(
      "/api/dashboard/instructor-review",
      signal,
    ).catch((error: unknown) => {
      if (error instanceof ApiError && [403, 429].includes(error.status))
        return null;
      throw error;
    }),
  ]);
  if (
    !Array.isArray(classrooms.classrooms) ||
    !Array.isArray(bank.questions) ||
    (review !== null &&
      (!Array.isArray(review.rooms) ||
        !Number.isFinite(review.awaitingFeedback) ||
        !Number.isFinite(review.submittedTotal)))
  ) {
    throw new Error("Teaching records could not be loaded.");
  }
  return {
    rooms: classrooms.classrooms.filter(
      (room) => !room.role || room.role === "teacher",
    ),
    questions: bank.questions.filter((item) => item.exam === "sat"),
    feedback: review,
  };
}

type InstructorDashboardProps = {
  navigate: (page: Page) => void;
  openClassroom: (
    id: string,
    assignmentId?: string,
    section?: ClassroomSection,
  ) => void;
};

const TEACHING_TOOLS = [
  {
    id: "classrooms",
    icon: GraduationCap,
    label: "Classrooms",
    page: "classrooms" as Page,
  },
  {
    id: "students",
    icon: Users,
    label: "Student roster",
    page: "instructor-students" as Page,
  },
  {
    id: "assignments",
    icon: ClipboardCheck,
    label: "Assignments",
    page: "instructor-assignments" as Page,
  },
  {
    id: "bank",
    icon: BookOpen,
    label: "Question bank",
    page: "instructor-question-bank" as Page,
  },
  {
    id: "analytics",
    icon: ChartNoAxesCombined,
    label: "Analytics",
    page: "instructor-analytics" as Page,
  },
  {
    id: "calendar",
    icon: CalendarDays,
    label: "Class calendar",
    page: "instructor-calendar" as Page,
  },
] as const;

/** Data is read from instructor-scoped endpoints; the dashboard never invents students or results. */
export function InstructorDashboard({
  navigate,
  openClassroom,
}: InstructorDashboardProps) {
  const { t: ui } = useInterfaceLanguage();
  const { data, error, loading, refresh } =
    useDashboardResource(loadInstructorData);
  const rooms = data?.rooms ?? [];
  const feedback = data?.feedback;
  const pending = rooms.reduce(
    (count, room) => count + (room.pendingRequests ?? 0),
    0,
  );
  const enrollments = rooms.reduce(
    (count, room) => count + (room.students ?? 0),
    0,
  );
  const publishedActivities = rooms.reduce(
    (count, room) => count + (room.assignments ?? 0),
    0,
  );
  const publishedBank =
    data?.questions.filter((item) => item.status === "published").length ?? 0;
  const reviewCount = feedback?.awaitingFeedback ?? 0;
  const attention = pending + reviewCount;
  // Feedback already has a dedicated queue with a gradebook link for each class.
  const priorities = instructorPriorities(rooms, [], 7);
  const statusDescription =
    loading && !data
      ? "Loading classroom activity…"
      : error && !data
        ? "Classroom information is temporarily unavailable."
        : attention > 0
          ? `${pending} enrollment request${pending === 1 ? "" : "s"} · ${reviewCount} submission${reviewCount === 1 ? "" : "s"} awaiting feedback`
          : "No pending enrollments or feedback reviews.";

  return (
    <div className="dash-page dash-page--instructor instructor-overview-v4">
      <header className="teaching-banner">
        <div className="teaching-banner-copy">
          <span className="teaching-kicker">
            <GraduationCap size={16} /> {ui("Instructor workspace")}
          </span>
          <h2>{ui("Teaching overview")}</h2>
          <p>{statusDescription}</p>
          <div className="teaching-banner-actions">
            <button
              type="button"
              className="teaching-banner-action"
              onClick={() => navigate("classrooms")}
            >
              {ui("Manage classrooms")} <ArrowRight size={16} />
            </button>
            <button
              type="button"
              className="teaching-banner-quiet"
              disabled={loading}
              onClick={refresh}
            >
              <RefreshCcw size={15} /> {ui("Refresh")}
            </button>
          </div>
        </div>
      </header>

      {loading && (
        <StudioLoading>
          {data
            ? ui("Refreshing classroom overview…")
            : ui("Loading classroom overview…")}
        </StudioLoading>
      )}
      {error && (
        <StudioError
          title={
            data
              ? ui("Classroom overview couldn’t refresh")
              : ui("Classroom overview unavailable")
          }
          message={
            data ? `${error} Showing the last loaded information.` : error
          }
          onRetry={refresh}
          busy={loading}
        />
      )}
      {data && (
        <>
          <div
            className="dash-stats instructor-overview-stats"
            aria-label={ui("Teaching activity")}
          >
            <DashboardStat
              tone="blue"
              icon={<GraduationCap size={21} />}
              label="My classrooms"
              value={rooms.length}
              detail="Private teaching groups"
            />
            <DashboardStat
              tone="violet"
              icon={<Users size={20} />}
              label="Student enrollments"
              value={enrollments}
              detail="Memberships across your classes"
            />
            <DashboardStat
              tone="amber"
              icon={<ClipboardCheck size={20} />}
              label="Published activities"
              value={publishedActivities}
              detail="Assignments and quizzes"
            />
            <DashboardStat
              tone="lime"
              icon={<MessageSquareText size={20} />}
              label="Awaiting feedback"
              value={reviewCount}
              detail="Auto-graded submissions to review"
            />
          </div>

          <div className="instructor-overview-work">
            <DashboardPanel
              className="instructor-priorities-panel"
              title={ui("Enrollment and class setup")}

              action={
                <button
                  type="button"
                  className="btn ghost small"
                  onClick={() => navigate("instructor-students")}
                >
                  {ui("View students")} <ArrowRight size={15} />
                </button>
              }
            >
              {priorities.length ? (
                <ol className="instructor-priority-list">
                  {priorities.slice(0, 6).map((item) => (
                    <li key={item.id}>
                      <span
                        className={`instructor-priority-icon instructor-priority-icon--${item.kind}`}
                        aria-hidden="true"
                      >
                        {item.kind === "enrollment" ? (
                          <Users size={18} />
                        ) : (
                          <BookOpen size={18} />
                        )}
                      </span>
                      <div className="instructor-priority-details">
                        <span className="instructor-priority-kicker">
                          {item.roomName}
                        </span>
                        <strong>{item.title}</strong>
                      </div>
                      <button
                        type="button"
                        className="btn secondary small"
                        onClick={() =>
                          openClassroom(item.roomId, undefined, item.section)
                        }
                      >
                        {item.actionLabel} <ArrowRight size={14} />
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="instructor-priorities-empty">
                  <CheckCircle2 size={24} aria-hidden="true" />
                  <div>
                    <strong>{rooms.length ? ui("No setup tasks pending") : ui("Ready for your first class?")}</strong>
                    <p>{rooms.length
                      ? ui("All classrooms have activities and no enrollment requests are waiting.")
                      : ui("Create a classroom to invite learners and publish activities.")}</p>
                  </div>
                  <button
                    type="button"
                    className="btn secondary small"
                    onClick={() => navigate("classrooms")}
                  >
                    {ui("Open classrooms")}
                  </button>
                </div>
              )}
              {priorities.length > 6 && (
                <p className="instructor-priorities-note">
                  {ui("Showing the first six priorities.")}
                </p>
              )}
            </DashboardPanel>

            <DashboardPanel
              className="instructor-feedback-panel"
              title={ui("Submissions awaiting feedback")}

              action={
                <button
                  type="button"
                  className="btn ghost small"
                  onClick={() => navigate("instructor-gradebook")}
                >
                  {ui("Open gradebooks")} <ArrowRight size={15} />
                </button>
              }
            >
              {feedback?.awaitingFeedback ? (
                <div className="instructor-feedback-rows">
                  {feedback.rooms
                    .filter(
                      (room) =>
                        room.awaitingFeedback > 0 &&
                        rooms.some((owned) => owned.id === room.id),
                    )
                    .map((room) => (
                      <div className="instructor-feedback-row" key={room.id}>
                        <span className="instructor-feedback-row__icon">
                          <MessageSquareText size={17} />
                        </span>
                        <div>
                          <strong>{room.name}</strong>
                          <p>
                            {room.awaitingFeedback} {ui("of")} {room.submissions}{" "}
                            {ui("submissions need review")}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn secondary small"
                          onClick={() =>
                            openClassroom(room.id, undefined, "gradebook")
                          }
                        >
                          {ui("Review class")} <ArrowRight size={14} />
                        </button>
                      </div>
                    ))}
                </div>
              ) : (
                <div className="instructor-feedback-clear">
                  <CheckCircle2 size={20} aria-hidden="true" />
                  <span>
                    {feedback?.submittedTotal
                      ? ui("No submissions currently need teacher feedback.")
                      : ui("There are no student submissions yet. Results will appear after students complete assignments.")}
                  </span>
                </div>
              )}
            </DashboardPanel>
          </div>

          <DashboardPanel
            className="instructor-rooms-panel"
            title={ui("Your classrooms")}

            action={
              <button
                type="button"
                className="btn ghost small"
                onClick={() => navigate("classrooms")}
              >
                {ui("All classrooms")} <ArrowRight size={15} />
              </button>
            }
          >
            {rooms.length ? (
              <div className="instructor-room-grid">
                {rooms.slice(0, 6).map((room) => (
                  <article className="instructor-room-card" key={room.id}>
                    <div className="instructor-room-card__head">
                      <span className="instructor-room-card__icon">
                        <GraduationCap size={19} />
                      </span>
                      {(room.pendingRequests ?? 0) > 0 ? (
                        <span className="instructor-room-card__alert">
                          {room.pendingRequests} {ui("pending")}
                        </span>
                      ) : (
                        <span className="instructor-room-card__status">
                          {ui("Active classroom")}
                        </span>
                      )}
                    </div>
                    <h4>{room.name}</h4>
                    <div className="instructor-room-card__metrics">
                      <span>
                        <Users size={14} /> {room.students ?? 0} {ui("students")}
                      </span>
                      <span>
                        <ClipboardCheck size={14} /> {room.assignments ?? 0}{" "}
                        {ui("activities")}
                      </span>
                    </div>
                    <div className="instructor-room-card__actions">
                      <button
                        type="button"
                        className="btn secondary small"
                        onClick={() => openClassroom(room.id)}
                      >
                        {ui("Open classroom")} <ArrowRight size={14} />
                      </button>
                      {(room.pendingRequests ?? 0) > 0 && (
                        <button
                          type="button"
                          className="instructor-quiet-link"
                          onClick={() =>
                            openClassroom(room.id, undefined, "enrollment")
                          }
                        >
                          {ui("Review requests")}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="instructor-priorities-empty">
                <GraduationCap size={25} aria-hidden="true" />
                <div>
                  <strong>{ui("Create your first SAT classroom.")}</strong>
                  <p>
                    {ui("Create a classroom, share its private enrollment code, and review student requests.")}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => navigate("classrooms")}
                >
                  {ui("Create classroom")}
                </button>
              </div>
            )}
          </DashboardPanel>

          <DashboardPanel
            className="instructor-toolkit-panel"
            title={ui("Teaching tools")}
          >
            <div className="instructor-toolkit-grid">
              {TEACHING_TOOLS.map((item) => {
                const Icon = item.icon;
                const detail =
                  item.id === "classrooms" && data
                    ? `${rooms.length} classes`
                    : item.id === "students" && data
                      ? `${pending} requests`
                      : item.id === "assignments" && data
                        ? `${publishedActivities} activities`
                        : item.id === "bank" && data
                          ? `${publishedBank} published`
                          : item.id === "analytics" && feedback
                            ? `${feedback.submittedTotal} submissions`
                            : null;
                return (
                  <button
                    type="button"
                    className="instructor-toolkit-action"
                    key={item.id}
                    onClick={() => navigate(item.page)}
                  >
                    <span className="instructor-toolkit-icon">
                      <Icon size={19} />
                    </span>
                    <strong>{ui(item.label)}</strong>

                    <span className="instructor-toolkit-link">
                      {detail ?? "Open workspace"} <ArrowUpRight size={14} />
                    </span>
                  </button>
                );
              })}
            </div>
          </DashboardPanel>
        </>
      )}
    </div>
  );
}
