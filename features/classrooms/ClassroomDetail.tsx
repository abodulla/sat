"use client";
import { Head, Note, fmtDate } from "@/features/academy/shared";
import {useEffect,useState} from "react";
import { ChevronLeft, Copy, Play, Trophy, RefreshCw } from "lucide-react";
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
import type { ClassroomsViewProps } from "./useClassroomsController";
import type { ClassroomSection } from "./types";
export function ClassroomDetail({
  membershipBusyId,
  bankQuestionIds,
  toggleBankQuestion,
  resolveMember,
  refreshRoom,
  title,
  room,
  description,
  setRoom,
  setReview,
  code,
  onToast,
  review,
  section,
  kind,
  count,
  dueAt,
  busy,
  now,
  start,
  assign,
  setTitle,
  setDescription,
  setKind,
  setSection,
  difficulty,
  setDifficulty,
  setCount,
  duration,
  setDuration,
  setDueAt,
  setCustomOpen,
  customOpen,
  customQuestions,
  customPrompt,
  setCustomPrompt,
  customOptions,
  setCustomOptions,
  customCorrect,
  setCustomCorrect,
  customExplanation,
  setCustomExplanation,
  customSection,
  setCustomSection,
  setCustomCategory,
  customCategory,
  saveCustom,
  rightsConfirmed,
  setRightsConfirmed,
  leaderboardOptIn,
  setLeaderboardOptIn,
  alias,
  setAlias,
  focusAssignmentId,
  focusGradebook,
  focusSection,
}: Pick<
  ClassroomsViewProps,
  | "membershipBusyId"
  | "bankQuestionIds"
  | "toggleBankQuestion"
  | "resolveMember"
  | "refreshRoom"
  | "title"
  | "room"
  | "description"
  | "setRoom"
  | "setReview"
  | "code"
  | "onToast"
  | "review"
  | "section"
  | "kind"
  | "count"
  | "dueAt"
  | "busy"
  | "now"
  | "start"
  | "assign"
  | "setTitle"
  | "setDescription"
  | "setKind"
  | "setSection"
  | "difficulty"
  | "setDifficulty"
  | "setCount"
  | "duration"
  | "setDuration"
  | "setDueAt"
  | "setCustomOpen"
  | "customOpen"
  | "customQuestions"
  | "customPrompt"
  | "setCustomPrompt"
  | "customOptions"
  | "setCustomOptions"
  | "customCorrect"
  | "setCustomCorrect"
  | "customExplanation"
  | "setCustomExplanation"
  | "customSection"
  | "setCustomSection"
  | "setCustomCategory"
  | "customCategory"
  | "saveCustom"
  | "rightsConfirmed"
  | "setRightsConfirmed"
  | "leaderboardOptIn"
  | "setLeaderboardOptIn"
  | "alias"
  | "setAlias"
> & { room: NonNullable<ClassroomsViewProps["room"]>;
  focusAssignmentId?:string;focusGradebook?:boolean;focusSection?:ClassroomSection; }) {
  const [feedbackTarget,setFeedbackTarget]=useState<{id:string;version:number}|null>(null);
  useEffect(()=>{
    const sectionIds:Record<ClassroomSection,string>={
      enrollment:"classroom-enrollment", "question-bank":"classroom-bank",
      activities:"classroom-activities", gradebook:"classroom-gradebook",
      feedback:"classroom-feedback-section",resources:"classroom-resources",
      analytics:"classroom-analytics",calendar:"classroom-calendar",
    };
    const focusId=focusGradebook?"classroom-gradebook":
      focusAssignmentId?"classroom-assignment-"+focusAssignmentId:
      focusSection?sectionIds[focusSection]:null;
    if(!focusId)return;
    if(focusAssignmentId&&room.role==="student"){
      const previous=room.submissions.find(item=>item.assignmentId===focusAssignmentId);
      if(previous)setReview(previous);
    }
    const raf=requestAnimationFrame(()=>{
      document.getElementById(focusId)?.scrollIntoView({behavior:"smooth",block:"center"});
    });
    return()=>cancelAnimationFrame(raf);
  },[room.id,focusAssignmentId,focusGradebook,focusSection]);
  useEffect(()=>{
    if(room.role!=="student"||!review)return;
    const handle=requestAnimationFrame(()=>{
      document.getElementById("classroom-submission-review")
        ?.scrollIntoView({behavior:"smooth",block:"start"});
    });
    return()=>cancelAnimationFrame(handle);
  },[room.id,room.role,review?.id]);
  if(room.role==="student")return <StudentClassroomDetail
    key={room.id}
    room={room}
    busy={busy}
    onBack={()=>{setRoom(null);setReview(null);}}
    onRefresh={refreshRoom}
    onToast={onToast}
    onStart={start}
    review={review}
    onReview={setReview}
    leaderboardOptIn={leaderboardOptIn}
    setLeaderboardOptIn={setLeaderboardOptIn}
    alias={alias}
    setAlias={setAlias}
    focusAssignmentId={focusAssignmentId}
    focusSection={focusSection}
  />;
  return (
    <>
      <Head
        title={room.name}
        description={`${room.teacherName} · ${room.role === "teacher" ? "Teacher dashboard" : "Student classroom"}${room.center ? " · Center: " + room.center.name : ""}`}
      >
        <div className="classroom-heading-actions">
          <button
            className="btn ghost"
            onClick={() =>
              void refreshRoom().catch((error: Error) =>
                onToast(error.message, true),
              )
            }
            disabled={busy}
          >
            <RefreshCw size={16} />
            Refresh
          </button>
          <button
            className="btn ghost"
            onClick={() => {
              setRoom(null);
              setReview(null);
            }}
          >
            <ChevronLeft size={16} /> All classrooms
          </button>
        </div>
      </Head>
      <section className="instructor-classroom-hero" aria-label="Instructor classroom overview">
        <div>
          <span>INSTRUCTOR WORKSPACE / PRIVATE SAT CLASSROOM</span>
          <h2>Manage assignments, submissions, feedback, and resources for this class.</h2>
          <p>{room.description || "Manage enrollment, share SAT activities and review student learning in one organized workspace."}</p>
        </div>
        <div className="instructor-classroom-hero__status">
          <strong>{(room.pendingMembers??[]).length}</strong>
          <span>Enrollment request{(room.pendingMembers??[]).length===1?"":"s"} awaiting review</span>
          <a href="#classroom-enrollment">Review requests</a>
        </div>
      </section>
      <div className="academy-metrics instructor-classroom-metrics">
        <div className="card">
          <span className="muted">Published activities</span>
          <strong>{room.assignments.length}</strong>
        </div>
        <div className="card">
          <span className="muted">Students</span>
          <strong>{room.role === "teacher" ? room.members.length : "—"}</strong>
        </div>
        <div className="card">
          <span className="muted">Submissions</span>
          <strong>{room.submissions.length}</strong>
        </div>
        <div className="card">
          <span className="muted">Awaiting feedback</span>
          <strong>{room.submissions.filter(item=>!item.teacherFeedback&&!item.teacherRubric).length}</strong>
        </div>
      </div>

      <nav className="classroom-quick-nav instructor-classroom-quick-nav" aria-label="Classroom sections">
        <span className="classroom-quick-nav__label">Go to section</span>
        <a href="#classroom-enrollment">Enrollment {(room.pendingMembers??[]).length>0?`(${(room.pendingMembers??[]).length})`:""}</a>
        <a href="#classroom-bank">Question bank</a>
        <a href="#classroom-activities">Assignments</a>
        <a href="#classroom-gradebook">Gradebook</a>
        <a href="#classroom-analytics">Analytics</a>
        <a href="#classroom-calendar">Calendar</a>
        <a href="#classroom-resources">Resources</a>
        {room.submissions.length>0&&<a href="#classroom-feedback-section">Feedback</a>}
        <a href="#classroom-leaderboard">Leaderboard</a>
      </nav>
      {room.role==="teacher"&&<div id="classroom-enrollment" className="classroom-flow-section">
      {room.role === "teacher" && (
        <div className="card academy-class-code">
          <div>
            <span className="muted">Private invite code</span>
            <strong>{room.code}</strong>
            <p>
              Students request access with this code. You approve each request.
            </p>
          </div>
          <button
            className="btn ghost"
            onClick={() => {
              void navigator.clipboard
                .writeText(room.code ?? "")
                .then(() => onToast("Join code copied."))
                .catch(() =>
                  onToast(
                    "Could not copy the code. Please select and copy it manually.",
                    true,
                  ),
                );
            }}
          >
            <Copy size={16} /> Copy code
          </button>
        </div>
      )}
      {room.role === "teacher" && (
        <MembershipRequests
          members={room.pendingMembers ?? []}
          busyId={membershipBusyId}
          onResolve={resolveMember}
        />
      )}
      </div>}
      {room.role==="teacher"&&<div id="classroom-bank" className="classroom-flow-section">
      {room.role === "teacher" && <TeacherQuestionBank selectedIds={bankQuestionIds} onToggle={toggleBankQuestion} onToast={onToast} />}
      </div>}
      <div id="classroom-activities" className="classroom-flow-section">
      <div className="academy-two">
        <section className="card">
          <div className="card-title">
            <h3>Assignments, quizzes & exams</h3>
            <span className="tag">{room.assignments.length} ACTIVITIES</span>
          </div>
          {!room.assignments.length ? (
            <Note>Your classroom doesn't have any activities yet.</Note>
          ) : (
            <div className="academy-stack">
              {room.assignments.map((a) => {
                const submission = room.submissions.find(
                  (s) => s.assignmentId === a.id,
                );
                return (
                  <div className={"academy-activity "+(focusAssignmentId===a.id?"dash-classroom-selected":"")}
                    id={"classroom-assignment-"+a.id} key={a.id}>
                    <div className="academy-row">
                      <span className="tag">{a.kind}</span>
                      <small className="muted">
                        {a.count} questions · {a.durationMinutes} min
                      </small>
                    </div>
                    <h3>{a.title}</h3>
                    <p className="muted">{a.description}</p>
                    {a.dueAt && (
                      <small className="muted">Due: {fmtDate(a.dueAt)}</small>
                    )}
                    {room.role === "student" && (
                      <div style={{ marginTop: 12 }}>
                        {submission ? (
                          <>
                            <span className="academy-answer good">
                              Submitted · {submission.correct}/
                              {submission.total} correct
                            </span>
                            <button
                              className="btn ghost small"
                              onClick={() => setReview(submission)}
                            >
                              Review answers {submission.teacherFeedback ? "and feedback" : ""}
                            </button>
                          </>
                        ) : (
                          <button
                            className="btn primary small"
                            disabled={
                              busy ||
                              !!(a.dueAt && Date.now() > Date.parse(a.dueAt))
                            }
                            onClick={() => start(a)}
                          >
                            <Play size={15} /> Start {a.kind}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
        {room.role === "teacher" ? (
          <AssignmentComposer
            bankQuestionIds={bankQuestionIds}
            section={section}
            assign={assign}
            title={title}
            setTitle={setTitle}
            description={description}
            setDescription={setDescription}
            kind={kind}
            setKind={setKind}
            setSection={setSection}
            difficulty={difficulty}
            setDifficulty={setDifficulty}
            count={count}
            setCount={setCount}
            duration={duration}
            setDuration={setDuration}
            dueAt={dueAt}
            setDueAt={setDueAt}
            setCustomOpen={setCustomOpen}
            customOpen={customOpen}
            customQuestions={customQuestions}
            customPrompt={customPrompt}
            setCustomPrompt={setCustomPrompt}
            customOptions={customOptions}
            setCustomOptions={setCustomOptions}
            customCorrect={customCorrect}
            setCustomCorrect={setCustomCorrect}
            customExplanation={customExplanation}
            setCustomExplanation={setCustomExplanation}
            customSection={customSection}
            setCustomSection={setCustomSection}
            setCustomCategory={setCustomCategory}
            customCategory={customCategory}
            saveCustom={saveCustom}
            rightsConfirmed={rightsConfirmed}
            setRightsConfirmed={setRightsConfirmed}
            busy={busy}
          />
        ) : (
          <section className="card">
            <div className="card-title">
              <h3>Your classroom progress</h3>
            </div>
            {room.submissions.length ? (
              <div className="academy-stack">
                {room.submissions.map((s) => (
                  <div className="academy-row" key={s.id}>
                    <span>
                      {room.assignments.find((a) => a.id === s.assignmentId)
                        ?.title ?? "Assignment"}
                    </span>
                    <strong>
                      {s.correct}/{s.total}
                    </strong>
                  </div>
                ))}
              </div>
            ) : (
              <Note>
                Complete a classroom quiz or assignment to see your progress
                here.
              </Note>
            )}
            <div className="hr" />
            <label className="academy-check">
              <input
                type="checkbox"
                checked={leaderboardOptIn}
                onChange={(e) => setLeaderboardOptIn(e.target.checked)}
              />{" "}
              Opt in to anonymous classroom rankings on future submissions
            </label>
            {leaderboardOptIn && (
              <label className="field">
                <span>Leaderboard nickname (not your full name)</span>
                <input
                  maxLength={25}
                  value={alias}
                  onChange={(e) => setAlias(e.target.value)}
                />
              </label>
            )}
          </section>
        )}
      </div>
      </div>
      <div id="classroom-submission-review" className="classroom-flow-section">
      {review && (
        <div className="card">
          <div className="card-title">
            <h3>Graded submission</h3>
            <span className="tag lime">
              {review.correct}/{review.total} correct
            </span>
          </div>
          {review.review.map((r, i) => (
            <div className="academy-question" key={i}>
              <span className="tag">
                {r.isCorrect ? "Correct" : "Review"} · {r.category}
              </span>
              <h3>{r.prompt}</h3>
              <p>
                Your answer:{" "}
                {r.selected === -1 ? "Unanswered" : r.options[r.selected]}
              </p>
              <p>Correct: {r.options[r.correct]}</p>
              <p className="muted">{r.explanation}</p>
            </div>
          ))}
          {review.teacherFeedback && <div className="academy-answer good" role="note">
            <strong>Instructor feedback</strong><p>{review.teacherFeedback}</p>
          </div>}
          <button className="btn ghost" onClick={() => setReview(null)}>
            Close review
          </button>
        </div>
      )}
      </div>
      {room.role === "teacher" && <div id="classroom-analytics"><TeacherIntelligencePanel room={room}/></div>}
      {room.role === "teacher" && <div id="classroom-gradebook"><TeacherGradebookPanel key={room.id} room={room}
    initialFeedbackStatus={focusGradebook?"missing":""}
    onWriteFeedback={id=>setFeedbackTarget({id,version:Date.now()})}/></div>}
      {room.role==="teacher"&&<div id="classroom-feedback-section" className="classroom-flow-section">
      {room.role === "teacher" && <TeacherFeedbackPanel room={room} onRefresh={refreshRoom} onToast={onToast} target={feedbackTarget} />}
      </div>}
      <section id="classroom-resources" className="classroom-resource-group" aria-label="Classroom resources">
        <div className="classroom-resource-heading">
          <span>CLASSROOM RESOURCES</span>
          <h3>Materials, calendar & class updates</h3>
          <p>Class materials, events, and updates shared with enrolled students.</p>
        </div>
      <ClassroomRubrics key={room.id} room={room} onRefresh={refreshRoom} onToast={onToast} />
      <div id="classroom-calendar"><ClassroomCalendar key={room.id} room={room} onRefresh={refreshRoom} onToast={onToast}/></div>
      <ClassroomAttendance key={room.id} room={room} onRefresh={refreshRoom} onToast={onToast} />
      <ClassroomAnnouncements
        key={room.id}
        roomId={room.id}
        isOwner={room.role === "teacher"}
        announcements={room.announcements ?? []}
        onRefresh={refreshRoom}
        onToast={onToast}
      />
      <ClassroomFiles
        key={room.id}
        roomId={room.id}
        files={room.files ?? []}
        isOwner={room.role === "teacher"}
        onRefresh={refreshRoom}
        onToast={onToast}
      />
      </section>
      <div id="classroom-leaderboard" className="classroom-flow-section">
      <div className="academy-two">
        <section className="card">
          <div className="card-title">
            <h3>
              <Trophy size={17} style={{ verticalAlign: "middle" }} /> Optional
              leaderboard
            </h3>
          </div>
          {room.leaderboard.length ? (
            <div className="academy-stack">
              {room.leaderboard.map((x, i) => (
                <div className="academy-row" key={i}>
                  <span>
                    #{i + 1} · {x.alias}
                  </span>
                  <span>
                    {x.points} correct · {x.completed} activities
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <Note>
              No one has opted in to the nickname-only leaderboard yet.
            </Note>
          )}
        </section>
        {room.role === "teacher" && (
          <section className="card">
            <div className="card-title">
              <h3>Student results</h3>
            </div>
            {room.submissions.length ? (
              <div className="academy-stack">
                {room.submissions.map((s) => (
                  <div className="academy-row" key={s.id}>
                    <span>
                      <strong>{s.studentName}</strong>
                      <small className="muted" style={{ display: "block" }}>
                        {
                          room.assignments.find((a) => a.id === s.assignmentId)
                            ?.title
                        }
                      </small>
                    </span>
                    <strong>
                      {s.correct}/{s.total}
                    </strong>
                  </div>
                ))}
              </div>
            ) : (
              <Note>
                Scores and completed sessions will appear when students submit.
              </Note>
            )}
            <div className="hr" />
            <h3>Enrolled students</h3>
            {room.members.length === 0 && (
              <p className="muted" style={{ marginTop: 8 }}>
                No approved students yet. Review new enrollment requests above.
              </p>
            )}
            {room.members.map((m) => (
              <p key={m.id} className="muted" style={{ marginTop: 8 }}>
                {m.name} · joined {fmtDate(m.joinedAt)}
              </p>
            ))}
          </section>
        )}
      </div>
      </div>
    </>
  );
}
