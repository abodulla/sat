"use client";
import { Head, Note } from "@/features/academy/shared";
import {
  Clock3,
  GraduationCap,
  LockKeyhole,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { ClassroomsViewProps } from "./useClassroomsController";

export function ClassroomList({
  accountRole,
  syncList,
  busy,
  listLoading,
  listError,
  create,
  newName,
  setNewName,
  newDescription,
  setNewDescription,
  join,
  code,
  setCode,
  rooms,
  openRoom,
}: Pick<
  ClassroomsViewProps,
  | "accountRole"
  | "syncList"
  | "busy"
  | "listLoading"
  | "listError"
  | "create"
  | "newName"
  | "setNewName"
  | "newDescription"
  | "setNewDescription"
  | "join"
  | "code"
  | "setCode"
  | "rooms"
  | "openRoom"
>) {
  const isInstructor = accountRole === "instructor";
  return (
    <>
      <Head
        title={isInstructor ? "Instructor Classrooms" : "My SAT Classrooms"}
        description={
          isInstructor
            ? "Your classrooms, teaching files, approvals, and student results stay under your control."
            : "Request enrollment with your instructor’s code, then access your approved classrooms."
        }
      >
        <button
          className="btn ghost"
          onClick={() => void syncList()}
          disabled={busy || listLoading}
        >
          <RefreshCw
            size={16}
            className={listLoading ? "classroom-spin" : undefined}
          />
          {listLoading ? "Refreshing…" : "Refresh"}
        </button>
      </Head>
      <div className="academy-two">
        {isInstructor ? (
          <section className="card">
            <div className="card-title">
              <h3>
                <GraduationCap size={18} /> Create your classroom
              </h3>
            </div>
            <form onSubmit={create} className="academy-stack">
              <label className="field">
                <span>Classroom name</span>
                <input
                  required
                  minLength={3}
                  maxLength={85}
                  placeholder="Grade 11 SAT · Group A"
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                />
              </label>
              <label className="field">
                <span>Description</span>
                <textarea
                  rows={3}
                  maxLength={500}
                  placeholder="Math practice on Mondays, English on Wednesdays"
                  value={newDescription}
                  onChange={(event) => setNewDescription(event.target.value)}
                />
              </label>
              <button disabled={busy} className="btn primary" type="submit">
                <Plus size={16} /> {busy ? "Creating…" : "Create classroom"}
              </button>
            </form>
            <Note>
              <ShieldCheck size={16} /> Only you can publish activities, approve
              students, and manage files in a classroom you own. Other
              instructors cannot access it.
            </Note>
          </section>
        ) : (
          <section className="card">
            <div className="card-title">
              <h3>
                <Users size={18} /> Request classroom access
              </h3>
            </div>
            <form onSubmit={join} className="academy-stack">
              <label className="field">
                <span>Classroom JOIN code (10 characters)</span>
                <input
                  required
                  maxLength={128}
                  value={code}
                  onChange={(event) =>
                    setCode(event.target.value.toUpperCase())
                  }
                  placeholder="A1B2C3D4E5"
                />
              </label>
              <button disabled={busy} className="btn secondary" type="submit">
                <LockKeyhole size={16} />{" "}
                {busy ? "Sending request…" : "Request to join"}
              </button>
            </form>
            <Note>
              Your instructor must approve each enrollment request before you
              can see assignments or shared files. The classroom code is
              different from the longer instructor invitation code.
            </Note>
          </section>
        )}
        <aside className="card classroom-onboarding-guide" aria-label={isInstructor?"Instructor steps":"Student steps"}>
          <div className="classroom-onboarding-guide__intro">
            <span>HOW IT WORKS</span>
            <h3>{isInstructor?"From class setup to feedback":"From invitation to SAT practice"}</h3>
            <p>{isInstructor
              ?"A clear, private workflow for every classroom you manage."
              :"Your class stays private until the instructor approves your request."}</p>
          </div>
          <ol className="classroom-onboarding-guide__steps">
            {(isInstructor?[
              ["Create","Name your SAT classroom and describe the learning plan."],
              ["Invite","Copy the classroom join code and share it privately."],
              ["Teach","Approve students, publish work and review submissions."],
            ]:[
              ["Request","Enter the 10-character classroom code from your teacher."],
              ["Get approved","Your teacher checks the request before allowing access."],
              ["Learn","Open assigned quizzes and see your personal grades."],
            ]).map(([step,explanation],index)=>
              <li key={step}>
                <span aria-hidden="true">{index+1}</span>
                <div><strong>{step}</strong><p>{explanation}</p></div>
              </li>)}
          </ol>
        </aside>
      </div>
      <section
        className="card"
        style={{ marginTop: 18 }}
        aria-busy={listLoading}
      >
        <div className="card-title">
          <h3>
            {isInstructor ? "Classrooms you own" : "My classrooms and requests"}
          </h3>
          <span className="tag">{rooms.length} CLASSES</span>
        </div>
        {listError && (
          <div className="classroom-error" role="alert">
            <p>{listError}</p>
            <button
              className="btn ghost small"
              onClick={() => void syncList()}
              disabled={listLoading}
            >
              Try again
            </button>
          </div>
        )}
        {listLoading && rooms.length === 0 ? (
          <p className="muted" role="status">
            Loading your classrooms…
          </p>
        ) : rooms.length ? (
          <div className="academy-room-grid">
            {rooms.map((classroom) => {
              const pending = classroom.status === "pending";
              return (
                <button
                  className={`academy-room-card ${pending ? "classroom-pending-card" : ""}`}
                  onClick={() => void openRoom(classroom.id)}
                  disabled={pending || busy}
                  key={classroom.id}
                  aria-label={
                    pending
                      ? `${classroom.name}: waiting for instructor approval`
                      : `Open ${classroom.name}`
                  }
                >
                  <div className="academy-row">
                    <span
                      className={`tag ${pending ? "classroom-pending-tag" : ""}`}
                    >
                      {pending
                        ? "Approval pending"
                        : classroom.role === "teacher"
                          ? "Owner"
                          : "Approved"}
                    </span>
                    {pending ? (
                      <Clock3 size={19} />
                    ) : (
                      <GraduationCap size={19} />
                    )}
                  </div>
                  <h3>{classroom.name}</h3>
                  <p>
                    {pending
                      ? classroom.teacherName
                      : `${classroom.teacherName} · ${classroom.students} students · ${classroom.assignments} activities`}
                  </p>
                  <span>
                    {pending
                      ? "Your instructor is reviewing your request"
                      : "Open classroom →"}
                  </span>
                </button>
              );
            })}
          </div>
        ) : !listError ? (
          <Note>
            {isInstructor
              ? "Create your first classroom to invite students and share your teaching materials."
              : "Enter the 10-character classroom code from your instructor. Your request will appear here while you wait for approval."}
          </Note>
        ) : null}
      </section>
    </>
  );
}
