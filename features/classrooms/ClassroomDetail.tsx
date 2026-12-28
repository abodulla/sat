"use client";
import { TeachingEvidence } from "./TeachingEvidence";
import { InstructorTools } from "./InstructorTools";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardList,
  Copy,
  FolderOpen,
  GraduationCap,
  LibraryBig,
  Mail,
  RefreshCw,
  Users,
} from "lucide-react";
import { fmtDate, Note } from "@/features/academy/shared";
import { AssignmentComposer } from "./AssignmentComposer";
import { MembershipRequests } from "./MembershipRequests";
import { ClassroomFiles } from "./ClassroomFiles";
import { ClassroomAnnouncements } from "./ClassroomAnnouncements";
import { ClassroomCalendar } from "./ClassroomCalendar";
import { ClassroomAttendance } from "./ClassroomAttendance";
import { StudentClassroomDetail } from "./StudentClassroomDetail";
import { ClassroomRubrics } from "./ClassroomRubrics";
import { TeacherIntelligencePanel } from "./TeacherIntelligencePanel";
import { TeacherGradebookPanel } from "./TeacherGradebookPanel";
import { TeacherQuestionBank } from "./TeacherQuestionBank";
import { TeacherFeedbackPanel } from "./TeacherFeedbackPanel";
import { ClassroomMessagesPanel } from "./ClassroomMessagesPanel";
import type { ClassroomsViewProps } from "./useClassroomsController";
import { eligible, followUpRules } from "@/lib/domain/teaching";
import type { ClassroomSection, RoomDetail } from "./types";

type Section = Exclude<ClassroomSection, "feedback" | "compose" | "overdue" | "late">;
const SECTIONS = [
  { id: "enrollment", label: "Enrollment", icon: Users },
  { id: "activities", label: "Assignments", icon: ClipboardList },
  { id: "question-bank", label: "Question bank", icon: LibraryBig },
  { id: "gradebook", label: "Gradebook", icon: BookOpen },
  { id: "analytics", label: "Analytics", icon: ChartNoAxesCombined },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "resources", label: "Resources", icon: FolderOpen },
  { id: "messages", label: "Messages", icon: Mail },
] as const;

type Props = ClassroomsViewProps & {
  room: RoomDetail;
  focusAssignmentId?: string;
  focusSection?: ClassroomSection;
};

// Keep visited editors mounted while switching sections so unsaved work stays in the room.
function RoomSection({
  id,
  active,
  children,
}: {
  id: Section;
  active: Section;
  children: ReactNode;
}) {
  const [visited, setVisited] = useState(id === active);
  useEffect(() => {
    if (active === id) setVisited(true);
  }, [active, id]);
  return (
    <div id={`classroom-${id}`} className="room-section" hidden={active !== id}>
      {(visited || active === id) && children}
    </div>
  );
}

export function ClassroomDetail(props: Props) {
  const {
    room,
    accountId,
    onToast,
    refreshRoom,
    setRoom,
    setReview,
    focusAssignmentId,
    focusSection,
  } = props;
  const entrySection =
    focusSection === "overdue" || focusSection === "late" || focusSection === "feedback"
      ? "gradebook"
      : focusAssignmentId || focusSection === "compose"
        ? "activities"
        : (focusSection ?? "enrollment");
  const workFilter = focusSection === "overdue" || focusSection === "late" ? focusSection : "";
  const [active, setActive] = useState<Section>(entrySection);
  const searchField = useRef<HTMLInputElement>(null);
  const [rosterSearch, setRosterSearch] = useState("");
  const matches = room.members.filter(m => m.name.toLowerCase().includes(rosterSearch.trim().toLowerCase()));
  const [composing, setComposing] = useState(focusSection === "compose");
  const [feedbackTarget, setFeedbackTarget] = useState<{
    id: string;
    version: number;
  } | null>(null);
  useEffect(() => {
    setActive(entrySection);
    if (entrySection !== "activities" || !focusAssignmentId || room.role !== "teacher") return;
    const frame = requestAnimationFrame(() =>
      document
        .getElementById("classroom-assignment-" + focusAssignmentId)
        ?.scrollIntoView({ block: "center" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [entrySection, focusAssignmentId, room.id, room.role]);
  const back = () => {
    setRoom(null);
    setReview(null);
    if (room.role === "student") void props.syncList();
  };
  if (room.role === "student")
    return (
      <StudentClassroomDetail
        {...props}
        onBack={back}
        onRefresh={refreshRoom}
        onStart={props.start}
        onReview={setReview}
      />
    );

  const panelProps = { room, onToast, onRefresh: refreshRoom };
  const pending = room.pendingMembers ?? [];
  return (
    <div className="teaching-room">
      <div className="room-backline">
        <button type="button" className="room-back" onClick={back}>
          <ArrowLeft size={16} /> All classrooms
        </button>
        <button
          type="button"
          className="btn secondary small"
          disabled={props.busy}
          onClick={() =>
            void refreshRoom().catch((error) => onToast(error.message, true))
          }
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      <header className="room-masthead">
        <div>
          <span className="teaching-kicker">
            <GraduationCap size={16} /> Instructor classroom
          </span>
          <h2>{room.name}</h2>
          {room.description && <p>{room.description}</p>}
          {room.center && <p>Managed by {room.center.name}</p>}
          <div className="room-totals">
            <span>
              <Users size={15} />
              {room.members.length} students{room.capacity?" · "+room.capacity+" seats":""}
            </span>
            <span>
              <ClipboardList size={15} />
              {room.assignments.length} activities
            </span>
          </div>
        </div>
        {room.code && (
          <div className="room-invite">
            <span>Classroom join code</span>
            <strong>{room.code}</strong>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(room.code!);
                  onToast("Join code copied.");
                } catch {
                  onToast("Select the join code to copy it manually.", true);
                }
              }}
            >
              <Copy size={14} /> Copy code
            </button>
          </div>
        )}
      </header>
      <nav className="room-nav" aria-label="Classroom sections">
        {SECTIONS.map(({ id, label, icon: Icon }) => (
          <a
            key={id}
            href={`#classroom-${id}`}
            aria-current={active === id ? "page" : undefined}
            onClick={(event) => {
              event.preventDefault();
              setActive(id);
            }}
          >
            <Icon size={16} />
            {label}
            {id === "enrollment" && pending.length > 0 && (
              <small>{pending.length}</small>
            )}
          </a>
        ))}
      </nav>
      <RoomSection id="enrollment" active={active}>
        <MembershipRequests
          members={pending}
          busyId={props.membershipBusyId}
          onResolve={props.resolveMember}
        />
        <section className="card">
          <div className="card-title">
            <h3>Enrolled students</h3>
            <span className="tag">{room.members.length}</span>
          </div>
          {room.members.length ? (
            <>
            <label className="field">Search enrolled students
              <input ref={searchField} type="search" value={rosterSearch} onChange={e => setRosterSearch(e.target.value)} />
            </label>
            {!matches.length && (
              <p role="status">
                No matching students.{" "}
                <button type="button" className="btn ghost small" onClick={() => { setRosterSearch(""); searchField.current?.focus(); }}>
                  Clear search
                </button>
              </p>
            )}
            <ul className="room-roster">
              {matches.map((member) => (
                <li key={member.id}>
                  <strong>{member.name}</strong>
                  <small>Joined {fmtDate(member.joinedAt)}</small>
                  <button type="button" className="btn secondary small" disabled={Boolean(props.membershipBusyId)}
                    aria-label={"Remove " + member.name + " from classroom"}
                    onClick={() => {
                      if (confirm("Remove " + member.name + " from " + room.name + "? Access ends now. Past work stays on record."))
                        void props.resolveMember(member.id, "remove");
                    }}>Remove</button>
                </li>
              ))}
            </ul></>
          ) : (
            <Note>
              Share the join code above to invite your first students.
            </Note>
          )}
        </section>
      </RoomSection>
      <RoomSection id="activities" active={active}>
        <div className="room-compose-toolbar">
          <button
            type="button"
            className="btn primary"
            aria-controls="classroom-composer"
            aria-expanded={composing}
            onClick={() => setComposing(!composing)}
          >
            <ClipboardList size={16} />
            {composing ? "Hide assignment form" : "Create assignment"}
          </button>
        </div>
        <div id="classroom-composer" hidden={!composing}>
          <AssignmentComposer
            {...props}
            assign={async (event) => {
              const published = await props.assign(event);
              if (published) setComposing(false);
              return published;
            }}
          />
        </div>
        <section className="card">
          <div className="card-title">
            <h3>Assignments, quizzes & exams</h3>
            <span className="tag">{room.assignments.length}</span>
          </div>
          {room.assignments.length ? (
            <div className="academy-stack">
              {room.assignments.map((item) => (
                <article
                  className="academy-activity"
                  id={"classroom-assignment-" + item.id}
                  key={item.id}
                >
                  <div className="academy-row">
                    <span className="tag">{item.kind}</span>
                    <small>
                      {item.count} questions · {item.durationMinutes} min
                    </small>
                  </div>
                  <h4>{item.title}</h4>
                  {item.description && <p>{item.description}</p>}
                  {item.dueAt && <small>Due {fmtDate(item.dueAt)}</small>}
                  <InstructorTools roomId={room.id} assignmentId={item.id} dueAt={item.dueAt}
                    followUpRecipients={followUpRules(room, item).recipients}
                    members={room.members.filter(member => eligible(item, member.id))} extensions={item.extensions} hold={item.withholdSolutions} releaseAt={item.releaseAt} refresh={refreshRoom}/>
                </article>
              ))}
            </div>
          ) : (
            <Note>
              No activities published yet.
            </Note>
          )}
        </section>
      </RoomSection>
      <RoomSection id="question-bank" active={active}>
        <TeacherQuestionBank
          selectedIds={props.bankQuestionIds}
          onToggle={props.toggleBankQuestion}
          onToast={onToast}
        />
        {props.bankQuestionIds.length > 0 && (
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              setComposing(true);
              setActive("activities");
            }}
          >
            Continue to assignments <ArrowRight size={16} />
          </button>
        )}
      </RoomSection>
      <RoomSection id="gradebook" active={active}>
        <TeacherGradebookPanel
          room={room}
          key={props.classroomFocus?.version}
          initialAssignmentId={workFilter ? focusAssignmentId : undefined}
          initialStatus={workFilter}
          initialFeedbackStatus={focusSection === "gradebook" || focusSection === "feedback" ? "missing" : ""}
          onWriteFeedback={(id) =>
            setFeedbackTarget({ id, version: Date.now() })
          }
        />
        <TeacherFeedbackPanel {...panelProps} target={feedbackTarget} />
        <ClassroomRubrics {...panelProps} />
      </RoomSection>
      <RoomSection id="analytics" active={active}>
        <TeacherIntelligencePanel room={room} accountId={accountId} />
        {accountId && <TeachingEvidence audience="teacher" roomId={room.id} accountId={accountId}/>}
        <section className="card">
          <div className="card-title">
            <h3>Optional leaderboard</h3>
          </div>
          {room.leaderboard.length ? (
            <ol className="room-roster">
              {room.leaderboard.map((entry, index) => (
                <li key={entry.alias + index}>
                  <strong>
                    #{index + 1} · {entry.alias}
                  </strong>
                  <small>
                    {entry.points} correct · {entry.completed} activities
                  </small>
                </li>
              ))}
            </ol>
          ) : (
            <Note>
              Students who opt in will appear here under their chosen nickname.
            </Note>
          )}
        </section>
      </RoomSection>
      <RoomSection id="calendar" active={active}>
        <ClassroomCalendar {...panelProps} />
        <ClassroomAttendance {...panelProps} />
      </RoomSection>
      <RoomSection id="resources" active={active}>
        <ClassroomFiles
          {...panelProps}
          roomId={room.id}
          files={room.files ?? []}
          isOwner
        />
        <ClassroomAnnouncements
          {...panelProps}
          roomId={room.id}
          announcements={room.announcements ?? []}
          isOwner
        />
      </RoomSection>
      <RoomSection id="messages" active={active}>
        {accountId && <ClassroomMessagesPanel
          accountId={accountId}
          roomId={room.id}
          approvedStudents={room.members}
          onToast={onToast}
          active={active === "messages"}
        />}
      </RoomSection>
    </div>
  );
}
