"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
  const { t: ui } = useInterfaceLanguage();
  const teaches = accountRole === "instructor";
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
            {teaches ? ui("Instructor workspace") : ui("Student workspace")}
          </span>
          <h2>{ui("My Classrooms")}</h2>
          <p>
            {teaches
              ? ui("Manage your teaching groups, review enrollment, and share SAT coursework.")
              : ui("Open your classes, find assigned work, and read your instructor’s feedback.")}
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
              {teaches ? ui("New classroom") : ui("Request enrollment")}
            </h3>
            <p>
              {teaches
                ? ui("Once created, your class has a private code to share with students.")
                : ui("Enter the 10-character classroom code from your instructor. They’ll review your request.")}
            </p>
          </div>
          <button
            type="button"
            className="class-icon-button"
            aria-label={ui("Close form")}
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
                <span>{ui("Classroom name")}</span>
                <input
                  ref={firstField}
                  required
                  minLength={3}
                  maxLength={85}
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder={ui("SAT Reading & Writing · Group A")}
                />
              </label>
              <label className="field">
                <span>{ui("Description (optional)")}</span>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={newDescription}
                  onChange={(event) => setNewDescription(event.target.value)}
                  placeholder={ui("What will this class cover?")}
                />
              </label>
            </>
          ) : (
            <label className="field">
              <span>{ui("Classroom join code")}</span>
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
                ? ui("Creating…")
                : ui("Create class")
              : busy
                ? ui("Sending…")
                : ui("Request to join")}{" "}
            <ArrowRight size={16} />
          </button>
        </form>
      </section>

      <div className="class-summary" aria-label={ui("Classroom summary")}>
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
              {teaches ? ui("Teaching groups") : ui("Your classes")}
            </h3>
          </div>
          <button
            className="class-icon-button"
            type="button"
            aria-label={ui("Refresh classrooms")}
            title={ui("Refresh classrooms")}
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
              aria-label={ui("Filter classrooms")}
            >
              <button
                type="button"
                aria-pressed={filter === "all"}
                onClick={() => setFilter("all")}
              >
                {ui("All classes")} <small>{rooms.length}</small>
              </button>
              {!teaches && (
                <button
                  type="button"
                  aria-pressed={filter === "active"}
                  onClick={() => setFilter("active")}
                >
                  {ui("Enrolled")}
                </button>
              )}
              <button
                type="button"
                aria-pressed={filter === "pending"}
                onClick={() => setFilter("pending")}
              >
                {teaches ? ui("With requests") : ui("Pending")}
              </button>
            </div>
            <label className="directory-search">
              <Search size={16} />
              <input
                type="search"
                aria-label={ui("Search classrooms")}
                value={query}
                placeholder={ui("Search classrooms")}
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
              {ui("Retry loading")}
            </button>
          </div>
        )}
        {listLoading && !rooms.length ? (
          <p role="status" className="directory-empty">
            {ui("Loading your classrooms…")}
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
                          {ui("Awaiting approval")}
                        </>
                      ) : requests ? (
                        <>
                          <Users size={12} />
                          {requests} {ui("pending")}
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={12} />
                          {teaches ? ui("Active") : ui("Enrolled")}
                        </>
                      )}
                    </span>
                  </div>
                  <h4>{room.name}</h4>
                  {room.description && <p>{room.description}</p>}
                  {room.center && <small>{ui("Managed by")} {room.center.name}</small>}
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
                        {room.assignments === 1 ? ui("activity") : ui("activities")}
                      </span>
                    )}
                  </div>
                  {waiting ? (
                    <div className="directory-room-footer">
                      {ui("Your instructor will review your request.")}
                    </div>
                  ) : (
                    <button
                      className="directory-room-link"
                      type="button"
                      disabled={busy}
                      onClick={() => void openRoom(room.id)}
                    >
                      {teaches ? ui("Manage classroom") : ui("Open classroom")}{" "}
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
                  ? ui("No matching classrooms")
                  : teaches
                    ? ui("Create your first classroom")
                    : ui("Join your first classroom")}
              </h4>
              <p>
                {hasFilters
                  ? ui("Try a different search or clear your filters.")
                  : teaches
                    ? ui("Give your class a name, then invite students with its join code.")
                    : ui("Ask your instructor for a classroom code to get started.")}
              </p>
              <button
                className="directory-empty-action"
                type="button"
                onClick={() => {
                  if (hasFilters) {
                    setFilter("all");
                    setQuery("");
                  } else {
                    setFormOpen(true);
                    firstField.current?.focus();
                  }
                }}
              >
                {hasFilters ? ui("Clear filters") : action} <ArrowRight size={15} />
              </button>
            </div>
          )
        )}
      </section>
    </div>
  );
}
