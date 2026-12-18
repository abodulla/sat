"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useCallback, useState, type FormEvent } from "react";
import { ArrowRight, RefreshCw, School } from "lucide-react";
import {
  dashboardJson,
  useDashboardResource,
} from "@/features/dashboard/hooks/useDashboardResource";
import type { RoomSummary } from "@/features/classrooms/types";
import { requestClassroomEnrollment } from "@/lib/client/classroom-join";

async function loadClassrooms(signal: AbortSignal, accountId: string) {
  const { classrooms } = await dashboardJson<{ classrooms: RoomSummary[] }>(
    "/api/classrooms",
    signal,
    accountId,
  );
  return classrooms.filter((room) => room.role === "student");
}

type Props = {
  accountId: string;
  openClassroom: (id: string) => void;
  onToast: (msg: string, error?: boolean) => void;
};

export function StudentTeachersView({ accountId, openClassroom, onToast }: Props) {
  const { t: ui } = useInterfaceLanguage();
  const load = useCallback(
    (signal: AbortSignal) => loadClassrooms(signal, accountId),
    [accountId],
  );
  const { data, loading, error, refresh } = useDashboardResource(load);
  const classrooms = data ?? [];
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const code = joinCode.replace(/[\s-]/g, "").toUpperCase();
  const validCode = /^[0-9A-F]{10}$/.test(code);

  const handleJoin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validCode || joining) return;
    setJoining(true);
    try {
      const result = await requestClassroomEnrollment(
        code,
        (message) => window.confirm(message),
        accountId,
      );
      if (!result) return;
      onToast(
        result.status === "approved"
          ? "This classroom is already approved for your account."
          : "Enrollment requested. Awaiting classroom approval.",
      );
      setJoinCode("");
      setSearch("");
      refresh();
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : "Failed to join classroom",
        true,
      );
    } finally {
      setJoining(false);
    }
  };

  // An opaque, student-specific group keeps instructors with identical names separate.
  const teachersMap = new Map<
    string,
    { key: string; teacherName: string; rooms: RoomSummary[] }
  >();
  for (const c of classrooms) {
    const key = c.instructorGroup ?? c.id;
    const teacher = teachersMap.get(key);
    if (teacher) teacher.rooms.push(c);
    else
      teachersMap.set(key, {
        key,
        teacherName: c.teacherName || "Instructor",
        rooms: [c],
      });
  }

  const teacherList = Array.from(teachersMap.values()).filter(
    (t) =>
      t.teacherName.toLowerCase().includes(query) ||
      t.rooms.some((r) => r.name.toLowerCase().includes(query)),
  );

  return (
    <div className="dash-page role-operation-page student-teachers">
      <header className="role-operation-header">
        <div>
          <h2>{ui("My Teachers")}</h2>
          <p>{ui("Open a classroom or check an enrollment request.")}</p>
        </div>
        <button
          type="button"
          className="btn secondary"
          onClick={refresh}
          disabled={loading}
        >
          <RefreshCw size={15} /> {ui("Refresh")}
        </button>
      </header>
      <form className="card teacher-directory-row" onSubmit={handleJoin}>
        <label className="field">
          <span>
            <School size={16} aria-hidden="true" /> {ui("Classroom join code")}
          </span>
          <input
            placeholder={ui("10 characters")}
            aria-describedby="join-format"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            required
            maxLength={20}
            disabled={joining}
          />
          <small id="join-format">
            {ui("Use the 10 letters (A–F) and digits from your instructor.")}
          </small>
        </label>
        <button
          type="submit"
          className="btn primary"
          disabled={joining || !validCode}
        >
          {joining ? ui("Requesting…") : ui("Request enrollment")}{" "}
          <ArrowRight size={15} />
        </button>
      </form>
      {loading ? (
        <p className="card role-operation-status" role="status">
          {ui("Loading your instructors…")}
        </p>
      ) : error ? (
        <p className="dash-warning" role="alert">
          {error}
        </p>
      ) : !classrooms.length ? (
        <section className="card role-operation-empty">
          <h3>{ui("No classroom instructors yet")}</h3>
          <p>{ui("Ask your instructor for a classroom code to request enrollment.")}</p>
        </section>
      ) : (
        <>
          <input
            type="search"
            aria-label={ui("Search teachers or classes")}
            placeholder={ui("Find a teacher or class")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {!teacherList.length && (
            <div className="role-operation-empty">
              <p role="status">{ui("No teachers or classes match this search.")}</p>
              <button
                className="btn secondary"
                type="button"
                onClick={() => setSearch("")}
              >
                {ui("Clear search")}
              </button>
            </div>
          )}
          {teacherList.map((teacher) => (
            <article className="card teacher-directory-entry" key={teacher.key}>
              <h3>{teacher.teacherName}</h3>
              {teacher.rooms.map((room) => (
                <div className="teacher-directory-row" key={room.id}>
                  <div>
                    <strong>{room.name}</strong>
                    <small>
                      {room.status === "approved"
                        ? ui("Active enrollment")
                        : ui("Pending classroom approval")}
                    </small>
                  </div>
                  {room.status === "approved" && (
                    <button
                      className="btn small secondary"
                      type="button"
                      onClick={() => openClassroom(room.id)}
                    >
                      {ui("Enter classroom")} <ArrowRight size={13} />
                    </button>
                  )}
                </div>
              ))}
            </article>
          ))}
        </>
      )}
    </div>
  );
}
