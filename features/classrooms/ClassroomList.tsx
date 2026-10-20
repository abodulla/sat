"use client";
import { Head, Note } from "@/features/academy/shared";
import {
  GraduationCap,
  LockKeyhole,
  Plus,
  RefreshCw,
  Users,
} from "lucide-react";
import type { ClassroomsViewProps } from "./useClassroomsController";
export function ClassroomList({
  title,
  accountRole,
  description,
  syncList,
  busy,
  section,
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
  | "title"
  | "accountRole"
  | "description"
  | "syncList"
  | "busy"
  | "section"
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
  return (
    <>
      <Head
        title={
          accountRole === "instructor"
            ? "Instructor Classrooms"
            : "My SAT Classrooms"
        }
        description={
          accountRole === "instructor"
            ? "Create classes, publish assignments and quizzes, and review student results."
            : "Join a class with your instructor’s invite code and complete your assigned work."
        }
      >
        <button
          className="btn ghost"
          onClick={() => void syncList()}
          disabled={busy}
        >
          <RefreshCw size={16} /> Refresh
        </button>
      </Head>
      <div className="academy-two">
        {accountRole === "instructor" ? (
          <section className="card">
            <div className="card-title">
              <h3>
                <GraduationCap size={18} style={{ verticalAlign: "middle" }} />{" "}
                Create an instructor classroom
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
                  onChange={(e) => setNewName(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Description</span>
                <textarea
                  rows={3}
                  maxLength={500}
                  placeholder="Math practice on Mondays, English on Wednesdays"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                />
              </label>
              <button disabled={busy} className="btn primary" type="submit">
                <Plus size={16} /> Create classroom
              </button>
            </form>
            <Note>
              Only accounts approved using an instructor invitation code can
              create classrooms and publish work.
            </Note>
          </section>
        ) : (
          <section className="card">
            <div className="card-title">
              <h3>
                <Users size={18} style={{ verticalAlign: "middle" }} /> Join a
                classroom
              </h3>
            </div>
            <form onSubmit={join} className="academy-stack">
              <label className="field">
                <span>Classroom JOIN code (10 characters)</span>
                <input
                  required
                  maxLength={128}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="A1B2C3D4E5"
                />
              </label>
              <button disabled={busy} className="btn secondary" type="submit">
                <LockKeyhole size={16} /> Join class
              </button>
            </form>
            <Note>
              Classroom join codes are 10 characters. The longer instructor
              invitation code is only for activating a teacher account under
              Settings. Your instructor sees your activity results.
            </Note>
          </section>
        )}
      </div>
      <section className="card" style={{ marginTop: 18 }}>
        <div className="card-title">
          <h3>My classrooms</h3>
          <span className="tag">{rooms.length} CLASSES</span>
        </div>
        {rooms.length ? (
          <div className="academy-room-grid">
            {rooms.map((r) => (
              <button
                className="academy-room-card"
                onClick={() => void openRoom(r.id)}
                key={r.id}
              >
                <div className="academy-row">
                  <span className="tag">{r.role}</span>
                  <GraduationCap size={19} />
                </div>
                <h3>{r.name}</h3>
                <p>
                  {r.teacherName} · {r.students} students · {r.assignments}{" "}
                  activities
                </p>
                <span>Open classroom →</span>
              </button>
            ))}
          </div>
        ) : (
          <Note>
            {accountRole === "instructor"
              ? "Create a classroom to get started."
              : "Enter the 10-character classroom code from your teacher to see your lessons, quizzes and assignments."}
          </Note>
        )}
      </section>
    </>
  );
}
