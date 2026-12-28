"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  GraduationCap,
  Layers3,
  LibraryBig,
  Plus,
  RefreshCw,
  Search,
  UserRound,
  Users,
  X,
} from "lucide-react";
import type { ClassroomsViewProps } from "./useClassroomsController";

type DirectoryProps = Pick<
  ClassroomsViewProps,
  | "accountRole"
  | "syncList"
  | "busy"
  | "listLoading"
  | "listError"
  | "create"
  | "individual" | "setIndividual"
  | "newName"
  | "setNewName"
  | "newDescription"
  | "setNewDescription"
  | "join"
  | "code"
  | "setCode"
  | "rooms"
  | "openRoom"
>;
type Filter = "all" | "active" | "pending";

export function ClassroomList({
  accountRole,
  syncList,
  busy,
  listLoading,
  listError,
  create,
  individual,setIndividual,
  newName,
  setNewName,
  newDescription,
  setNewDescription,
  join,
  code,
  setCode,
  rooms,
  openRoom,
}: DirectoryProps) {
  const teaches = accountRole === "instructor";
  const searchField = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [formOpen, setFormOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const firstField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (formOpen) firstField.current?.focus();
  }, [formOpen]);
  function closeForm() {
    setFormOpen(false);
    trigger.current?.focus();
  }
  const approved = rooms.filter((room) => room.status !== "pending");
  const requests = teaches
    ? rooms.reduce((sum, room) => sum + (room.pendingRequests ?? 0), 0)
    : rooms.length - approved.length;
  const metrics = [
    {
      label: teaches ? "Classrooms" : "Enrolled classes",
      value: approved.length,
      Icon: LibraryBig,
    },
    teaches
      ? {
          label: "Student enrollments",
          value: approved.reduce((sum, r) => sum + r.students, 0),
          Icon: Users,
        }
      : {
          label: "Published activities",
          value: approved.reduce((sum, r) => sum + r.assignments, 0),
          Icon: BookOpen,
        },
    {
      label: teaches ? "Enrollment requests" : "Pending requests",
      value: requests,
      Icon: Clock3,
    },
  ];
  const search = query.trim().toLowerCase();
  const visible = rooms.filter((room) => {
    const pending = teaches
      ? (room.pendingRequests ?? 0) > 0
      : room.status === "pending";
    return (
      (filter !== "pending" || pending) &&
      (filter !== "active" || room.status !== "pending") &&
      [room.name, room.teacherName, room.description, room.center?.name]
        .join(" ")
        .toLowerCase()
        .includes(search)
    );
  });
  const action = teaches ? "Create classroom" : "Join classroom";
  const hasFilters = Boolean(search || filter !== "all");

  return (
    <div className="class-directory">
      <header className="teaching-banner">
        <div className="teaching-banner-copy">
          <span className="teaching-kicker">
            <GraduationCap size={16} />{" "}
            {teaches ? "Instructor workspace" : "Student workspace"}
          </span>
          <h2>My Classrooms</h2>
          <p>
            {teaches
              ? "Manage your teaching groups, review enrollment, and share SAT coursework."
              : "Open your classes, find assigned work, and read your instructor’s feedback."}
          </p>
          <button
            ref={trigger}
            type="button"
            className="teaching-banner-action"
            aria-expanded={formOpen}
            aria-controls="classroom-entry"
            onClick={() => (formOpen ? closeForm() : setFormOpen(true))}
          >
            <Plus size={17} /> {action}
          </button>
        </div>
      </header>

      <section
        className="class-entry"
        id="classroom-entry"
        hidden={!formOpen}
        aria-labelledby="class-entry-title"
      >
        <div className="class-entry-heading">
          <div>
            <h3 id="class-entry-title">
              {teaches ? "New classroom" : "Request enrollment"}
            </h3>
            <p>
              {teaches
                ? "Once created, your class has a private code to share with students."
                : "Enter the 10-character classroom code from your instructor. They’ll review your request."}
            </p>
          </div>
          <button
            type="button"
            className="class-icon-button"
            aria-label="Close form"
            onClick={closeForm}
          >
            <X size={18} />
          </button>
        </div>
        <form
          onSubmit={async (event) => {
            if (teaches) {
              await create(event);
              return;
            }
            if (await join(event)) {
              setQuery("");
              setFilter("all");
              closeForm();
            }
          }}
        >
          {teaches ? (
            <>
              <label className="field">
                <span>Classroom name</span>
                <input
                  ref={firstField}
                  required
                  minLength={3}
                  maxLength={85}
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder="SAT Reading & Writing · Group A"
                />
              </label>
              <label className="field">
                <span>Description (optional)</span>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={newDescription}
                  onChange={(event) => setNewDescription(event.target.value)}
                  placeholder="What will this class cover?"
                />
              </label>
              <label className="checkline">
                <input type="checkbox" name="individual" checked={individual} onChange={e=>setIndividual(e.target.checked)} /> Individual tutoring (one enrolled student)
              </label>
            </>
          ) : (
            <label className="field">
              <span>Classroom join code</span>
              <input
                ref={firstField}
                required
                maxLength={128}
                autoComplete="off"
                spellCheck={false}
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                placeholder="A1B2C3D4E5"
              />
            </label>
          )}
          <button type="submit" className="btn primary" disabled={busy}>
            {teaches
              ? busy
                ? "Creating…"
                : "Create class"
              : busy
                ? "Sending…"
                : "Request to join"}{" "}
            <ArrowRight size={16} />
          </button>
        </form>
      </section>

      <div className="class-summary" aria-label="Classroom summary">
        {metrics.map(({ label, value, Icon }) => (
          <div key={label}>
            <span className="class-stat-icon">
              <Icon size={21} strokeWidth={1.7} />
            </span>
            <div>
              <span>{label}</span>
              <strong>
                {(listLoading || listError) && !rooms.length ? "—" : value}
              </strong>
            </div>
          </div>
        ))}
      </div>

      <section
        className="hybrid-classroom-directory directory-panel"
        aria-labelledby="class-directory-title"
        aria-busy={listLoading}
      >
        <div className="directory-heading">
          <div>
            <span className="directory-rule" aria-hidden="true" />
            <h3 id="class-directory-title">
              {teaches ? "Teaching groups" : "Your classes"}
            </h3>
          </div>
          <button
            className="class-icon-button"
            type="button"
            aria-label="Refresh classrooms"
            title="Refresh classrooms"
            disabled={busy || listLoading}
            onClick={() => void syncList()}
          >
            <RefreshCw size={16} />
          </button>
        </div>
        {rooms.length > 0 && (
          <div className="directory-toolbar">
            <div
              className="directory-filters"
              role="group"
              aria-label="Filter classrooms"
            >
              <button
                type="button"
                aria-pressed={filter === "all"}
                onClick={() => setFilter("all")}
              >
                All classes <small>{rooms.length}</small>
              </button>
              {!teaches && (
                <button
                  type="button"
                  aria-pressed={filter === "active"}
                  onClick={() => setFilter("active")}
                >
                  Enrolled
                </button>
              )}
              <button
                type="button"
                aria-pressed={filter === "pending"}
                onClick={() => setFilter("pending")}
              >
                {teaches ? "With requests" : "Pending"}
              </button>
            </div>
            <label className="directory-search">
              <Search size={16} />
              <input
                type="search"
                ref={searchField} aria-label="Search classrooms"
                value={query}
                placeholder="Search classrooms"
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          </div>
        )}
        {listError && (
          <div className="classroom-error" role="alert">
            <p>{listError}</p>
            <button
              type="button"
              className="btn secondary small"
              disabled={listLoading}
              onClick={() => void syncList()}
            >
              Retry loading
            </button>
          </div>
        )}
        {listLoading && !rooms.length ? (
          <p role="status" className="directory-empty">
            Loading your classrooms…
          </p>
        ) : visible.length > 0 ? (
          <div className="directory-grid">
            {visible.map((room) => {
              const waiting = room.status === "pending";
              const requests = room.pendingRequests ?? 0;
              return (
                <article
                  className="hybrid-classroom-card directory-room"
                  key={room.id}
                >
                  <div className="directory-room-top">
                    <span className="directory-room-icon">
                      <BookOpen size={24} strokeWidth={1.5} />
                    </span>
                    <span
                      className={
                        "directory-status" +
                        (waiting || requests ? " needs-review" : "")
                      }
                    >
                      {waiting ? (
                        <>
                          <Clock3 size={12} />
                          Awaiting approval
                        </>
                      ) : requests ? (
                        <>
                          <Users size={12} />
                          {requests} pending
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={12} />
                          {teaches ? "Active" : "Enrolled"}
                        </>
                      )}
                    </span>
                  </div>
                  <h4>{room.name}</h4>
                  {room.description && <p>{room.description}</p>}
                  {room.center && <small>Managed by {room.center.name}</small>}
                  <div className="directory-room-meta">
                    <span>
                      {teaches ? <Users size={15} /> : <UserRound size={15} />}
                      {teaches
                        ? `${room.students} student${room.students === 1 ? "" : "s"}`
                        : room.teacherName}
                    </span>
                    {!waiting && (
                      <span>
                        <BookOpenCheck size={15} />
                        {room.assignments}{" "}
                        {room.assignments === 1 ? "activity" : "activities"}
                      </span>
                    )}
                  </div>
                  {waiting ? (
                    <div className="directory-room-footer">
                      Your instructor will review your request.
                    </div>
                  ) : (
                    <button
                      className="directory-room-link"
                      type="button"
                      disabled={busy}
                      onClick={() => void openRoom(room.id)}
                    >
                      {teaches ? "Manage classroom" : "Open classroom"}{" "}
                      <ArrowRight size={16} />
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          !listError && (
            <div className="directory-empty">
              <span className="directory-empty-icon">
                {hasFilters ? <Search /> : <Layers3 />}
              </span>
              <h4>
                {hasFilters
                  ? "No matching classrooms"
                  : teaches
                    ? "Create your first classroom"
                    : "Join your first classroom"}
              </h4>
              <p>
                {hasFilters
                  ? "Try a different search or clear your filters."
                  : teaches
                    ? "Give your class a name, then invite students with its join code."
                    : "Ask your instructor for a classroom code to get started."}
              </p>
              <button
                className="directory-empty-action"
                type="button"
                onClick={() => {
                  if (hasFilters) {
                    setFilter("all");
                    setQuery("");
                    searchField.current?.focus();
                  } else {
                    setFormOpen(true);
                    firstField.current?.focus();
                  }
                }}
              >
                {hasFilters ? "Clear filters" : action} <ArrowRight size={15} />
              </button>
            </div>
          )
        )}
      </section>
    </div>
  );
}
