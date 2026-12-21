"use client";
import { Download, FileText, LockKeyhole, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import type { ClassroomFile } from "./types";
import { request, workspaceOwner } from "@/lib/client/api";

const MAX_UPLOAD_BYTES = 1024 * 1024;
const ACCEPTED_FILES = ".pdf,.txt,.csv,.png,.jpg,.jpeg,.webp,.docx,.pptx,.xlsx";
function formatSize(bytes: number) {
  return bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ClassroomFiles({
  roomId,
  files,
  isOwner,
  onRefresh,
  onToast,
}: {
  roomId: string;
  files: ClassroomFile[];
  isOwner: boolean;
  onRefresh: () => Promise<void>;
  onToast: (message: string, error?: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [sharingAllowed, setSharingAllowed] = useState(false);
  const [lesson, setLesson] = useState("");
  const [kind, setKind] = useState("Lesson");
  const [visibility, setVisibility] = useState("classroom");
  const [lessonFilter, setLessonFilter] = useState("");
  const [changingId, setChangingId] = useState("");
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const busy = uploading || deletingId !== null || !!changingId;
  const lessons = [...new Set(files.map(f => f.lesson).filter((l): l is string => !!l))].sort();
  const filter = lessons.includes(lessonFilter) ? lessonFilter : "";
  const visible = files.filter(f => !filter || f.lesson === filter);
  async function toggleSharing(item: ClassroomFile) {
    if (!isOwner || busy) return;
    setChangingId(item.id);
    setError("");
    try {
      await request(`/api/classrooms/${roomId}/files/${item.id}`, "PATCH", {
        revision: item.revision ?? null, private: !item.private,
      });
      await onRefresh();
      onToast(item.private ? "Shared with approved students." : "Student access revoked.");
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setChangingId("");
    }
  }
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !sharingAllowed || !isOwner) return;
    if (file.size < 1 || file.size > MAX_UPLOAD_BYTES) {
      setError("Choose a nonempty file no larger than 1 MB.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const payload = new FormData();
      payload.append("file", file);
      payload.append("lesson", lesson);
      payload.append("kind", kind);
      payload.append("visibility", visibility);
      const response = await fetch(`/api/classrooms/${roomId}/files`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-SAT-Request": "1", "X-SAT-Owner": workspaceOwner() ?? "" },
        body: payload,
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(result.error ?? "The file could not be uploaded.");
      setFile(null);
      setLessonFilter(lesson.trim());
      setSharingAllowed(false);
      if (inputRef.current) inputRef.current.value = "";
      await onRefresh();
      onToast(visibility === "private" ? "File saved for your use only." : "File shared privately with your approved students.");
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setUploading(false);
    }
  }
  async function remove(sharedFile: ClassroomFile) {
    if (
      !isOwner ||
      !window.confirm(`Remove ${sharedFile.name} from this classroom?`)
    )
      return;
    setDeletingId(sharedFile.id);
    setError("");
    try {
      const response = await fetch(
        `/api/classrooms/${roomId}/files/${sharedFile.id}`,
        {
          method: "DELETE",
          credentials: "same-origin",
          headers: { "X-SAT-Request": "1", "X-SAT-Owner": workspaceOwner() ?? "" },
        },
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(result.error ?? "The file could not be removed.");
      await onRefresh();
      onToast("Classroom file removed.");
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setDeletingId(null);
    }
  }
  return (
    <section
      className="card classroom-files"
      aria-labelledby="classroom-files-title"
    >
      <div className="card-title">
        <h3 id="classroom-files-title">
          <LockKeyhole size={18} /> Private classroom files
        </h3>
        <span className="tag">{files.length} FILES</span>
      </div>
      <p className="muted">
        {isOwner
          ? "Share your teaching materials with students you have approved. Only you can upload or remove files."
          : "Materials shared by your instructor. Files are available only to the owner and approved students."}
      </p>
      {error && (
        <p role="alert" className="classroom-error">
          {error}
        </p>
      )}
      {!!lessons.length && <label className="field">
        <span>Filter by lesson</span>
        <select value={filter} onChange={e => setLessonFilter(e.target.value)}>
          <option value="">All lessons</option>
          {lessons.map(item => <option key={item}>{item}</option>)}
        </select>
      </label>}
      {visible.length ? (
        <ul className="classroom-file-list">
          {visible.map((sharedFile) => (
            <li key={sharedFile.id} className="classroom-file-row">
              <FileText size={22} aria-hidden="true" />
              <div className="classroom-file-meta">
                <strong>{sharedFile.name}</strong>
                <small>{[sharedFile.kind, sharedFile.lesson,
                  isOwner ? sharedFile.private ? "Only me" : "Classroom" : ""].filter(Boolean).join(" · ")}</small>
                <small className="muted">
                  {formatSize(sharedFile.size)} ·{" "}
                  {new Date(sharedFile.createdAt).toLocaleDateString("en-US")}
                </small>
              </div>
              <div className="classroom-file-actions">
                <a
                  className="btn ghost small"
                  href={`/api/classrooms/${roomId}/files/${sharedFile.id}` +
                    (sharedFile.revision ? "?revision=" + sharedFile.revision : "")}
                  download={sharedFile.name}
                  aria-label={`Download ${sharedFile.name}`}
                >
                  <Download size={15} />
                  <span>Download</span>
                </a>
                {isOwner && <button className="btn secondary small" type="button"
                  disabled={busy} onClick={() => void toggleSharing(sharedFile)}>
                  {changingId === sharedFile.id ? "Saving…" : sharedFile.private ? "Share with class" : "Revoke access"}
                </button>}
                {isOwner && (
                  <button
                    className="btn ghost small"
                    type="button"
                    onClick={() => void remove(sharedFile)}
                    disabled={busy}
                    aria-label={`Remove ${sharedFile.name}`}
                  >
                    <Trash2 size={15} />
                    {deletingId === sharedFile.id ? "Removing…" : "Remove"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted classroom-empty">
          {isOwner
            ? "No files shared yet. Upload your first worksheet or lesson below."
            : "Your instructor has not shared any files yet."}
        </p>
      )}
      {isOwner && (
        <form
          onSubmit={(event) => void upload(event)}
          className="classroom-upload-form"
        >
          <label className="field">
            <span>Lesson name</span>
            <input maxLength={100} value={lesson} disabled={busy} list={"lessons-" + roomId}
              onChange={e => setLesson(e.target.value)} placeholder="Use the same name to group related files"/>
            <datalist id={"lessons-" + roomId}>{lessons.map(item => <option key={item}>{item}</option>)}</datalist>
          </label>
          <label className="field">
            <span>Material type</span>
            <select value={kind} onChange={e => setKind(e.target.value)} disabled={busy}>
              <option>Lesson</option><option>Worked example</option><option>Worksheet</option>
            </select>
          </label>
          <label className="field">
            <span>File access</span>
            <select value={visibility} onChange={e => setVisibility(e.target.value)} disabled={busy}>
              <option value="classroom">Approved students in this classroom</option>
              <option value="private">Only me</option>
            </select>
          </label>
          <label className="field">
            <span>Choose a classroom file (up to 1 MB)</span>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED_FILES}
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setError("");
              }}
              disabled={busy || files.length >= 30}
            />
          </label>
          <small className="muted">
            PDF, text, CSV, images, Word, PowerPoint, and Excel documents. Up to 30 files per classroom.
          </small>
          <label className="academy-check">
            <input
              type="checkbox"
              checked={sharingAllowed}
              onChange={(event) => setSharingAllowed(event.target.checked)}
              disabled={busy}
            />
            <span>
              I own this file or have permission to share it with my students.
            </span>
          </label>
          <button
            type="submit"
            className="btn primary"
            disabled={!file || !sharingAllowed || busy || files.length >= 30}
          >
            <Upload size={16} />
            {uploading ? "Uploading…" : visibility === "private" ? "Save privately" : "Share file"}
          </button>
          {files.length >= 30 && (
            <p className="muted">
              This classroom has reached its file limit. Remove a file before uploading another.
            </p>
          )}
        </form>
      )}
    </section>
  );
}
