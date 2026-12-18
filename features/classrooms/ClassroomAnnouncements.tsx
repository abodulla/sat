"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useState, type FormEvent } from "react";
import { Bell, CalendarClock, Pin, PinOff, Plus, Trash2 } from "lucide-react";
import { request as api } from "@/lib/client/api";
import type { ClassroomAnnouncement } from "@/lib/domain/classroom-announcements";

type Props = {
  roomId: string;
  isOwner: boolean;
  announcements: readonly ClassroomAnnouncement[];
  onRefresh: () => Promise<void>;
  onToast: (message: string, error?: boolean) => void;
};

export function ClassroomAnnouncements({
  roomId, isOwner, announcements, onRefresh, onToast,
}: Props) {
  const { t: ui } = useInterfaceLanguage();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function mutate(payload: Record<string, unknown>) {
    setBusy(true);
    try {
      await api(`/api/classrooms/${roomId}/announcements`, "POST", payload);
      await onRefresh();
      onToast(payload.action === "publish" ? "Class announcement published." :
        payload.action === "delete" ? "Announcement removed." : "Announcement updated.");
      return true;
    } catch (error) {
      onToast((error as Error).message, true);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isOwner || busy) return;
    const saved = await mutate({ action: "publish", title, body: message });
    if (saved) {
      setOpen(false);
      setTitle("");
      setMessage("");
    }
  }

  function remove(item: ClassroomAnnouncement) {
    if (!isOwner || busy || !window.confirm(`Remove announcement "${item.title}"?`)) return;
    void mutate({ action: "delete", id: item.id });
  }

  function pin(item: ClassroomAnnouncement) {
    if (!isOwner || busy) return;
    void mutate({ action: "pin", id: item.id, pinned: !item.pinned });
  }

  return (
    <section className="card class-announcements" aria-labelledby="class-announcements-heading">
      <div className="class-announcements-heading">
        <div className="class-announcements-title">
          <span className="class-announcements-symbol"><Bell size={20} aria-hidden="true"/></span>
          <div>
            <h3 id="class-announcements-heading">{ui("Class announcements")}</h3>
            <p className="muted">
              {isOwner
                ? ui("Share course updates with approved students.")
                : ui("Updates posted by your classroom instructor.")}
            </p>
          </div>
        </div>
        <div className="class-announcements-actions">
          <span className="tag">{announcements.length} {ui("POSTS")}</span>
          {isOwner && (
            <button type="button" className="btn secondary small"
              aria-expanded={open} aria-controls="class-announcement-form"
              onClick={() => setOpen(value => !value)}
              disabled={busy || announcements.length >= 30}>
              <Plus size={16}/> {ui("New announcement")}
            </button>
          )}
        </div>
      </div>

      {isOwner && open && (
        <form id="class-announcement-form" className="class-announcement-form" onSubmit={publish}>
          <label className="field">
            <span>{ui("Title")}</span>
            <input required minLength={3} maxLength={100} value={title}
              placeholder={ui("e.g. Practice quiz on Thursday")}
              onChange={event => setTitle(event.target.value)} />
          </label>
          <label className="field">
            <span>{ui("Message")}</span>
            <textarea required minLength={4} maxLength={1500} rows={4}
              placeholder={ui("Share the important information students should know.")}
              value={message} onChange={event => setMessage(event.target.value)} />
          </label>
          <p className="muted">{ui("Visible only to approved students in this classroom. Announcements do not send email or push notifications.")}</p>
          <div className="class-announcement-form-actions">
            <button type="submit" className="btn primary" disabled={busy || !title.trim() || !message.trim()}>
              {busy ? ui("Publishing…") : ui("Publish announcement")}
            </button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => setOpen(false)}>
              {ui("Cancel")}
            </button>
          </div>
        </form>
      )}

      {!announcements.length ? (
        <div className="class-announcement-empty">
          <Bell size={24} aria-hidden="true"/>
          <strong>{ui("No announcements yet")}</strong>
          <p>{isOwner
            ? ui("Publish a class update to keep everyone informed.")
            : ui("Your instructor's announcements will appear here.")}</p>
        </div>
      ) : (
        <div className="class-announcement-feed">
          {announcements.map(item => (
            <article key={item.id} className={`class-announcement ${item.pinned ? "is-pinned" : ""}`}>
              <div className="class-announcement-top">
                <div className="class-announcement-meta">
                  {item.pinned && <span className="class-announcement-pin"><Pin size={12}/> {ui("PINNED")}</span>}
                  <span><CalendarClock size={13} aria-hidden="true" />{
                    Number.isFinite(Date.parse(item.createdAt))
                      ? new Date(item.createdAt).toLocaleDateString(undefined, {year:"numeric",month:"short",day:"numeric"})
                      : ui("Announcement")
                  }</span>
                  <span>{ui("By")} {item.authorName}</span>
                </div>
                {isOwner && (
                  <div className="class-announcement-controls">
                    <button type="button" className="btn ghost small" disabled={busy}
                      aria-label={item.pinned ? `Unpin ${item.title}` : `Pin ${item.title}`}
                      onClick={() => pin(item)}>
                      {item.pinned ? <PinOff size={15}/> : <Pin size={15}/>}
                      {item.pinned ? ui("Unpin") : ui("Pin")}
                    </button>
                    <button type="button" className="btn ghost small" disabled={busy}
                      aria-label={`Delete ${item.title}`} onClick={() => remove(item)}>
                      <Trash2 size={15}/> {ui("Delete")}
                    </button>
                  </div>
                )}
              </div>
              <h4>{item.title}</h4>
              <p className="class-announcement-text">{item.body}</p>
            </article>
          ))}
        </div>
      )}
      {isOwner && announcements.length >= 30 && (
        <p className="muted class-announcement-limit">{ui("The classroom has reached its 30-post limit. Remove an older post before publishing again.")}</p>
      )}
    </section>
  );
}
