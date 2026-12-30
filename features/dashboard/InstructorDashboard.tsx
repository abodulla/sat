"use client";
import { useCallback, useEffect, useId, useState } from "react";
import { Overview } from "@/features/dashboard/components/Overview";
import {
  instructorTimetable,
  warmupDraft,
  type LessonRoom,
  type ReviewRoom,
} from "@/lib/domain/instructor-overview";
import "./instructor-overview.css";
import { RoleStart } from "@/features/dashboard/components/RoleStart";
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
  Plus,
  FolderOpen,
  RefreshCcw,
  Users,
} from "lucide-react";
import {
  instructorPriorities,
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
  rooms: ReviewRoom[];
  partial?: boolean;
  awaitingFeedback: number;
  submittedTotal: number;
};
type InstructorData = {
  rooms: InstructorRoomSnapshot[];
  questions: BankQuestion[] | null;
  feedback: FeedbackSummary | null;
  schedule: LessonRoom[] | null;
};

async function loadInstructorData(
  signal: AbortSignal,
  accountId: string | null,
): Promise<InstructorData> {
  const [classrooms, bank, review, schedule] = await Promise.all([
    dashboardJson<{ classrooms: InstructorRoomSnapshot[] }>(
      "/api/classrooms",
      signal,
      accountId,
    ),
    dashboardJson<{ questions: BankQuestion[] }>(
      "/api/question-bank",
      signal,
      accountId,
    ).catch((error: unknown) => {
      if (
        signal.aborted ||
        (error instanceof ApiError && [401, 409].includes(error.status))
      )
        throw error;
      return null;
    }),
    dashboardJson<FeedbackSummary>(
      "/api/dashboard/instructor-review",
      signal,
      accountId,
    ).catch((error: unknown) => {
      // A denied feature can leave the roster visible. An outage must
      // invalidate the overview until a successful retry.
      if (error instanceof ApiError && [403, 429].includes(error.status))
        return null;
      throw error;
    }),
    accountId
      ? dashboardJson<{ rooms: LessonRoom[] }>(
          "/api/lessons",
          signal,
          accountId,
        ).catch((error: unknown) => {
          if (error instanceof ApiError && [401, 409].includes(error.status))
            throw error;
          return null;
        })
      : null,
  ]);
  if (
    !Array.isArray(classrooms.classrooms) ||
    (bank !== null && !Array.isArray(bank.questions)) ||
    (review !== null &&
      (!Array.isArray(review.rooms) ||
        !Number.isFinite(review.awaitingFeedback) ||
        !Number.isFinite(review.submittedTotal)))
  ) {
    throw new Error("Teaching records could not be loaded.");
  }
  return {
    rooms: classrooms.classrooms.filter((room) => room.role === "teacher"),
    questions: bank?.questions.filter((item) => item.exam === "sat") ?? null,
    feedback: review,
    schedule: schedule?.rooms ?? null,
  };
}

type InstructorDashboardProps = {
  accountId: string | null;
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
type Props = InstructorDashboardProps & {
  alerts: import("@/lib/domain/display").Display["alerts"];
};
export function InstructorDashboard(props: Props) {
  return <TeachingOverview key={props.accountId} {...props} />;
}

function TeachingOverview({
  accountId,
  alerts,
  navigate,
  openClassroom,
}: Props) {
  const load = useCallback(
    (signal: AbortSignal) => loadInstructorData(signal, accountId),
    [accountId],
  );
  const { data: result, error, loading, refresh } = useDashboardResource(load);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(tick);
  }, []);
  const data = error || loading ? null : result;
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
  const publishedBank = data?.questions?.filter(
    (item) => item.status === "published",
  ).length;
  const reviewCount = feedback?.awaitingFeedback ?? 0;
  const toolDetails = {
    classrooms: rooms.length === 1 ? "1 class" : `${rooms.length} classes`,
    students: pending === 1 ? "1 request" : `${pending} requests`,
    assignments:
      publishedActivities === 1
        ? "1 activity"
        : `${publishedActivities} activities`,
    bank:
      publishedBank === undefined
        ? "Count unavailable"
        : `${publishedBank} published`,
    analytics: !feedback
      ? "Count unavailable"
      : feedback.submittedTotal === 1
        ? "1 submission"
        : `${feedback.submittedTotal} submissions`,
    calendar: "Open calendar",
  };
  const attention = [
    pending > 0 && `${pending} enrollment request${pending === 1 ? "" : "s"}`,
    reviewCount > 0 &&
      `${reviewCount} submission${reviewCount === 1 ? "" : "s"} awaiting feedback`,
  ]
    .filter(Boolean)
    .join(" · ");
  // Feedback already has a dedicated queue with a gradebook link for each class.
  const priorities = instructorPriorities(rooms, [], 7);
  const statusDescription = rooms.length
    ? attention ||
      (feedback && !feedback.partial
        ? "No pending enrollments or feedback reviews."
        : "No pending enrollment requests.")
    : "Create your first classroom to accept students and assign work.";

  const { next, later, incomplete } = instructorTimetable(
    rooms,
    data?.schedule ?? null,
    now,
  );
  const activeRoom = next?.room ?? (rooms.length === 1 ? rooms[0] : undefined);
  const reports = new Map(feedback?.rooms.map((room) => [room.id, room]));
  const nextReport = activeRoom && reports.get(activeRoom.id);
  const gapRoom = nextReport?.gap
    ? nextReport
    : feedback?.rooms.find(
        (item) => item.gap && rooms.some((room) => room.id === item.id),
      );
  const pendingReview = feedback?.rooms.find(
    (item) =>
      item.awaitingFeedback && rooms.some((room) => room.id === item.id),
  );
  const nextAction = pendingReview
    ? {
        label: "Review submissions",
        onClick: () => openClassroom(pendingReview.id, undefined, "gradebook"),
      }
    : activeRoom
      ? {
          label: "Review lesson materials",
          onClick: () => openClassroom(activeRoom.id, undefined, "resources"),
        }
      : { label: "Manage classrooms", onClick: () => navigate("classrooms") };
  const insight = gapRoom?.gap
    ? `${gapRoom.name} could use a warm-up on ${gapRoom.gap}.`
    : pendingReview
      ? `${pendingReview.name} has ${pendingReview.awaitingFeedback} ${pendingReview.awaitingFeedback === 1 ? "submission" : "submissions"} awaiting feedback.`
      : data
        ? statusDescription
        : error
          ? "Refresh to check your classroom records."
          : "Checking your classrooms…";
  const retry = { label: "Refresh overview", onClick: refresh };
  const assistant = {
    scope: JSON.stringify([
      accountId,
      rooms.map((room) => room.id),
      gapRoom?.id,
      gapRoom?.gap,
      gapRoom?.source,
      pendingReview?.id,
      reviewCount,
      pending,
    ]),
    insight,
    action: error ? retry : gapRoom?.gap
      ? {
          label: "Review class analytics",
          onClick: () => openClassroom(gapRoom.id, undefined, "analytics"),
        }
      : nextAction,
    draft:
      accountId && gapRoom?.source && gapRoom.gap
        ? {
            accountId,
            kind: "lesson" as const,
            evidence: {
              classroom: gapRoom.id,
              source: gapRoom.source,
              topic: gapRoom.gap,
            },
          }
        : null,
    prompts: [
      ...(gapRoom?.gap
        ? [
            {
              label: "Draft a warm-up",
              answer: warmupDraft(gapRoom.gap),
              action: {
                label: "Prepare assignment",
                onClick: () => openClassroom(gapRoom.id, undefined, "compose"),
              },
            },
          ]
        : []),
      {
        label: "What needs feedback?",
        answer: pendingReview
          ? `${pendingReview.name} has ${pendingReview.awaitingFeedback} ${pendingReview.awaitingFeedback === 1 ? "submission" : "submissions"} to review. Open the gradebook to check the work before sharing feedback.`
          : !feedback || feedback.partial
            ? "A complete feedback count is unavailable. Check the gradebook for each class."
            : "No submitted work is waiting for feedback.",
        action: pendingReview
          ? nextAction
          : {
              label: "View gradebooks",
              onClick: () => navigate("instructor-gradebook"),
            },
      },
      {
        label: "Prepare my next lesson",
        answer: error || incomplete
          ? "Some lesson times are unavailable. Refresh the overview before planning your next lesson."
          : next
          ? `Start with the materials for ${next.event.title} in ${next.room.name}. Choose one example to solve together, then prepare a short independent check.`
          : "Open the calendar to choose a classroom and schedule a lesson.",
        action: error || incomplete ? retry : next
          ? {
              label: "Lesson materials",
              onClick: () =>
                openClassroom(next.room.id, undefined, "resources"),
            }
          : {
              label: "Class calendar",
              onClick: () => navigate("instructor-calendar"),
            },
      },
    ],
  };
  return (
    <Overview assistant={assistant}>
      <div className="dash-page dash-page--instructor instructor-overview-v4 teaching-home ov-stack">
        <header className="teaching-title ov-title">
          <h2>Instructor overview</h2>
          <button
            type="button"
            className="btn secondary"
            aria-label="Create assignment"
            onClick={() =>
              activeRoom
                ? openClassroom(activeRoom.id, undefined, "compose")
                : navigate("instructor-assignments")
            }
          >
            <Plus size={17} /> Assignment
          </button>
        </header>
        {loading && (
          <StudioLoading>
            {result
              ? "Refreshing classroom overview…"
              : "Loading classroom overview…"}
          </StudioLoading>
        )}
        {error && (
          <StudioError
            title="Classroom overview unavailable"
            message={error}
            onRetry={refresh}
            busy={loading}
          />
        )}
        {data && (
          <>
            <section
              className="ov-banner teaching-next"
              aria-label="Next class"
            >
              <img
                className="ov-art"
                src="/overview/instructor-clocktower.svg"
                alt=""
              />
              <div className="ov-copy">
                <div className="teaching-time">
                  <span>
                    {next && next.start <= now ? "In session" : "Up next"}
                  </span>
                  {next && (
                    <>
                      <span aria-hidden>/</span>
                      <LessonTime
                        lesson={next}
                        showDate={
                          new Date(next.start).toDateString() !==
                          new Date(now).toDateString()
                        }
                      />
                    </>
                  )}
                </div>
                <h3>
                  {next?.room.name ??
                    (incomplete ? "Check your schedule" : "No upcoming class")}
                </h3>
                {next ? (
                  <div className="teaching-meta">
                    <p>
                      {next.room.students}{" "}
                      {next.room.students === 1 ? "student" : "students"}
                      {next.event.venue?.name && " · " + next.event.venue.name}
                      {next.event.title !== next.room.name &&
                        " · " + next.event.title}
                    </p>
                    <ClassAccuracy review={reports.get(next.room.id)} />
                  </div>
                ) : (
                  <p>
                    {rooms.length
                      ? "Use the calendar to schedule your next lesson."
                      : "Set up your first class to schedule lessons and share assignments."}
                  </p>
                )}
                {incomplete && (
                  <p>
                    Some lesson times are unavailable. Refresh to try again.
                  </p>
                )}
                <div className="ov-actions">
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() =>
                      next
                        ? openClassroom(next.room.id)
                        : navigate(
                            rooms.length ? "instructor-calendar" : "classrooms",
                          )
                    }
                  >
                    {next
                      ? "Open class"
                      : rooms.length
                        ? "Class calendar"
                        : "Manage classrooms"}{" "}
                    <ArrowRight size={16} />
                  </button>
                  {rooms.length > 0 && (
                    <button
                      type="button"
                      className="btn ghost teaching-lesson"
                      onClick={() =>
                        activeRoom
                          ? openClassroom(activeRoom.id, undefined, "resources")
                          : navigate("instructor-lessons")
                      }
                    >
                      Lesson plan
                    </button>
                  )}
                </div>
              </div>
            </section>
            {!rooms.length && accountId && (
              <RoleStart
                role="instructor"
                accountId={accountId}
                navigate={navigate}
              />
            )}
            {rooms.length > 0 && (
              <>
                <div className="teaching-day">
                  <section className="teaching-later">
                    <header>
                      <h3>Later today</h3>
                      <button
                        type="button"
                        className="teaching-inline"
                        onClick={() => navigate("instructor-calendar")}
                      >
                        Calendar <ArrowRight size={16} aria-hidden />
                      </button>
                    </header>
                    {later.length === 0 ? (
                      <p>
                        {incomplete
                          ? "Refresh to check for later lessons."
                          : "No more classes scheduled today."}
                      </p>
                    ) : (
                      <div className="teaching-sessions">
                        {later.map((lesson, index) => (
                          <article
                            className="teaching-session"
                            key={lesson.room.id + ":" + lesson.event.id}
                          >
                            <img
                              src={
                                index % 2
                                  ? "/overview/instructor-observatory.svg"
                                  : "/overview/instructor-library.svg"
                              }
                              alt=""
                            />
                            <div>
                              <h4>
                                {lesson.room.name}
                                <button
                                  type="button"
                                  aria-label="Open class"
                                  aria-description={lesson.room.name}
                                  title={"Open class · " + lesson.room.name}
                                  onClick={() => openClassroom(lesson.room.id)}
                                >
                                  <ArrowRight size={18} />
                                </button>
                              </h4>
                              <p>
                                <LessonTime lesson={lesson} /> ·{" "}
                                {lesson.room.students}{" "}
                                {lesson.room.students === 1
                                  ? "student"
                                  : "students"}
                              </p>
                              {lesson.event.title !== lesson.room.name && (
                                <p>{lesson.event.title}</p>
                              )}
                            </div>
                            <ClassAccuracy
                              review={reports.get(lesson.room.id)}
                              sparkline
                            />
                          </article>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      className="teaching-library"
                      onClick={() => navigate("instructor-lessons")}
                    >
                      <FolderOpen size={20} aria-hidden />
                      Lesson materials{" "}
                      <span>
                        Open library <ArrowRight size={16} aria-hidden />
                      </span>
                    </button>
                  </section>
                  <section className="instructor-feedback-panel ov-card">
                    <h3>Grading queue</h3>
                    <h4>
                      Submissions awaiting feedback
                      {feedback && !feedback.partial ? " · " + reviewCount : ""}
                    </h4>
                    {!feedback ? (
                      <p className="dash-empty">
                        Feedback summary unavailable. Open gradebooks to check a
                        class or refresh the overview later.
                      </p>
                    ) : feedback.awaitingFeedback ? (
                      <div className="instructor-feedback-rows">
                        {feedback.rooms
                          .filter(
                            (room) =>
                              room.awaitingFeedback > 0 &&
                              rooms.some((owned) => owned.id === room.id),
                          )
                          .map((room) => (
                            <div
                              className="instructor-feedback-row"
                              key={room.id}
                            >
                              <div>
                                <strong>{room.name}</strong>
                                <p>
                                  {room.submissions}{" "}
                                  {room.submissions === 1
                                    ? "submission"
                                    : "submissions"}{" "}
                                  in total
                                </p>
                              </div>
                              <button
                                type="button"
                                className="instructor-review-button"
                                aria-label="Review class"
                                aria-description={
                                  room.name +
                                  " · " +
                                  room.awaitingFeedback +
                                  " awaiting feedback"
                                }
                                title={"Review " + room.name}
                                onClick={() =>
                                  openClassroom(room.id, undefined, "gradebook")
                                }
                              >
                                {room.awaitingFeedback}
                              </button>
                            </div>
                          ))}
                      </div>
                    ) : (
                      <div className="instructor-feedback-clear">
                        <CheckCircle2 size={20} aria-hidden="true" />
                        <span>
                          {feedback.partial
                            ? "No pending feedback in the available classes."
                            : feedback.submittedTotal
                              ? "No submissions currently need teacher feedback."
                              : "There are no student submissions yet. Results will appear after students complete assignments."}
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      className="teaching-inline"
                      onClick={() => navigate("instructor-gradebook")}
                    >
                      Open gradebooks <ArrowRight size={15} />
                    </button>
                    {feedback && reviewCount > 0 && (
                      <p className="teaching-guidance">
                        <strong>Feedback</strong>Review submissions before
                        sharing comments with students.
                      </p>
                    )}
                  </section>
                </div>
                {!data.questions && (
                  <p role="status">
                    Question bank unavailable. Refresh to check access and
                    published questions.
                  </p>
                )}
                {feedback?.partial && (
                  <p role="status">
                    Some classes could not be checked. Counts cover available
                    submissions only. Refresh to try again.
                  </p>
                )}
              </>
            )}
          </>
        )}
        <header className="teaching-banner">
          <div>
            {data && alerts !== "none" && (
              <p role="status">
                {alerts === "all"
                  ? statusDescription
                  : alerts === "feedback"
                    ? feedback && !feedback.partial
                      ? reviewCount + " awaiting feedback"
                      : "Feedback count unavailable"
                    : `${pending} pending enrollment request${pending === 1 ? "" : "s"}`}
              </p>
            )}
          </div>
          <button
            type="button"
            className="btn ghost teaching-banner-quiet"
            disabled={loading}
            onClick={refresh}
          >
            <RefreshCcw size={15} /> Refresh
          </button>
        </header>

        {data && (
          <details
            className="teaching-details"
            open={rooms.length > 0 && !next}
          >
            <summary>Classrooms, enrollment and teaching tools</summary>
            <div className="ov-stack">
              {rooms.length > 0 && (
                <>
                  <div className="instructor-overview-work">
                    <DashboardPanel
                      className="instructor-priorities-panel"
                      title="Enrollment and class setup"

                      action={
                        <button
                          type="button"
                          className="btn ghost small"
                          onClick={() => navigate("instructor-students")}
                        >
                          View students <ArrowRight size={15} />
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
                                  openClassroom(
                                    item.roomId,
                                    undefined,
                                    item.section,
                                  )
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
                            <strong>No setup tasks pending</strong>
                            <p>
                              All classrooms have activities and no enrollment
                              requests are waiting.
                            </p>
                          </div>
                          <button
                            type="button"
                            className="btn secondary small"
                            onClick={() => navigate("classrooms")}
                          >
                            Open classrooms
                          </button>
                        </div>
                      )}
                      {priorities.length > 6 && (
                        <p className="instructor-priorities-note">
                          Showing the first six priorities.
                        </p>
                      )}
                    </DashboardPanel>
                  </div>
                  <div
                    className="dash-stats instructor-overview-stats"
                    aria-label="Teaching activity"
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
                      value={feedback && !feedback.partial ? reviewCount : "—"}
                      detail={
                        feedback && !feedback.partial
                          ? "Auto-graded submissions to review"
                          : "Count unavailable"
                      }
                    />
                  </div>

                  <DashboardPanel
                    className="instructor-rooms-panel"
                    title="Your classrooms"

                    action={
                      <button
                        type="button"
                        className="btn ghost small"
                        onClick={() => navigate("classrooms")}
                      >
                        All classrooms <ArrowRight size={15} />
                      </button>
                    }
                  >
                    <div className="instructor-room-grid">
                      {rooms.slice(0, 6).map((room) => (
                        <article className="instructor-room-card" key={room.id}>
                          <div className="instructor-room-card__head">
                            <span className="instructor-room-card__icon">
                              <GraduationCap size={19} />
                            </span>
                            {(room.pendingRequests ?? 0) > 0 ? (
                              <span className="instructor-room-card__alert">
                                {room.pendingRequests} pending
                              </span>
                            ) : (
                              <span className="instructor-room-card__status">
                                Active classroom
                              </span>
                            )}
                          </div>
                          <h4>{room.name}</h4>
                          <div className="instructor-room-card__metrics">
                            <span>
                              <Users size={14} /> {room.students ?? 0}{" "}
                              {room.students === 1 ? "student" : "students"}
                            </span>
                            <span>
                              <ClipboardCheck size={14} />{" "}
                              {room.assignments ?? 0}{" "}
                              {room.assignments === 1
                                ? "activity"
                                : "activities"}
                            </span>
                          </div>
                          <div className="instructor-room-card__actions">
                            <button
                              type="button"
                              className="btn secondary small"
                              onClick={() => openClassroom(room.id)}
                            >
                              Open classroom <ArrowRight size={14} />
                            </button>
                            {(room.pendingRequests ?? 0) > 0 && (
                              <button
                                type="button"
                                className="instructor-quiet-link"
                                onClick={() =>
                                  openClassroom(
                                    room.id,
                                    undefined,
                                    "enrollment",
                                  )
                                }
                              >
                                Review requests
                              </button>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  </DashboardPanel>
                </>
              )}

              <DashboardPanel
                className="instructor-toolkit-panel"
                title="Teaching tools"
              >
                <div className="instructor-toolkit-grid">
                  {TEACHING_TOOLS.map((item) => {
                    const Icon = item.icon;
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
                        <strong>{item.label}</strong>

                        <span className="instructor-toolkit-link">
                          {toolDetails[item.id]} <ArrowUpRight size={14} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </DashboardPanel>
            </div>
          </details>
        )}
      </div>
    </Overview>
  );
}

type Lesson = NonNullable<ReturnType<typeof instructorTimetable>["next"]>;

function LessonTime({
  lesson,
  showDate = false,
}: {
  lesson: Lesson;
  showDate?: boolean;
}) {
  const { event, start } = lesson;
  return (
    <time dateTime={event.start}>
      {new Date(start).toLocaleString("en-US", {
        ...(showDate
          ? ({ weekday: "short", month: "short", day: "numeric" } as const)
          : {}),
        hour: "numeric",
        minute: "2-digit",
      })}
      {event.end &&
        " – " +
          new Date(event.end).toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit",
          })}
    </time>
  );
}

function ClassAccuracy({
  review,
  sparkline = false,
}: {
  review?: ReviewRoom;
  sparkline?: boolean;
}) {
  const fillId = useId();
  const values = review?.history ?? [];
  const points =
    values.length > 1
      ? values
          .map(
            (value, index) =>
              `${4 + (262 * index) / (values.length - 1)},${44 - (40 * value) / 100}`,
          )
          .join(" ")
      : "";
  const trend = review?.trend;
  const change =
    trend == null
      ? undefined
      : `${trend > 0 ? "+" : ""}${trend} pp · last two assignments`;
  return (
    <div className="teaching-accuracy">
      {review?.accuracy == null ? (
        "Accuracy unavailable"
      ) : (
        <>
          <span>
            <strong>{review.accuracy}%</strong> class accuracy
          </span>
          {sparkline && values.length >= 2 ? (
            <svg
              viewBox="0 0 270 48"
              role="img"
              aria-label={
                "Assignment accuracy, oldest first: " + values.join("%, ") + "%"
              }
            >
              <title>{change ?? "Assignment accuracy"}</title>
              <defs>
                <linearGradient id={fillId} x2="0" y2="1">
                  <stop stopColor="currentColor" stopOpacity=".24" />
                  <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              <polygon
                points={`4,48 ${points} 266,48`}
                fill={`url(#${fillId})`}
              />
              <polyline
                points={points}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx="266"
                cy={44 - (40 * values[values.length - 1]) / 100}
                r="3"
                fill="var(--ov-paper)"
                stroke="currentColor"
                strokeWidth="2"
              />
            </svg>
          ) : (
            change && <small>{change}</small>
          )}
        </>
      )}
    </div>
  );
}
