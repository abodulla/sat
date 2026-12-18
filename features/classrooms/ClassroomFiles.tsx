"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { Download, FileText, LockKeyhole, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import type { ClassroomFile } from "./types";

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
  const { t: ui } = useInterfaceLanguage();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [sharingAllowed, setSharingAllowed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const busy = uploading || deletingId !== null;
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
      const response = await fetch(`/api/classrooms/${roomId}/files`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-SAT-Request": "1" },
        body: payload,
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(result.error ?? "The file could not be uploaded.");
      setFile(null);
      setSharingAllowed(false);
      if (inputRef.current) inputRef.current.value = "";
      await onRefresh();
      onToast("File shared privately with your approved students.");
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
          headers: { "X-SAT-Request": "1" },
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
          <LockKeyhole size={18} /> {ui("Private classroom files")}
        </h3>
        <span className="tag">{files.length} {ui("FILES")}</span>
      </div>
      <p className="muted">
        {isOwner
          ? ui("Share your teaching materials with students you have approved. Only you can upload or remove files.")
          : ui("Materials shared by your instructor. Files are available only to the owner and approved students.")}
      </p>
      {error && (
        <p role="alert" className="classroom-error">
          {error}
        </p>
      )}
      {files.length ? (
        <ul className="classroom-file-list">
          {files.map((sharedFile) => (
            <li key={sharedFile.id} className="classroom-file-row">
              <FileText size={22} aria-hidden="true" />
              <div className="classroom-file-meta">
                <strong>{sharedFile.name}</strong>
                <small className="muted">
                  {formatSize(sharedFile.size)} ·{" "}
                  {new Date(sharedFile.createdAt).toLocaleDateString()}
                </small>
              </div>
              <div className="classroom-file-actions">
                <a
                  className="btn ghost small"
                  href={`/api/classrooms/${roomId}/files/${sharedFile.id}`}
                  download={sharedFile.name}
                  aria-label={`Download ${sharedFile.name}`}
                >
                  <Download size={15} />
                  <span>{ui("Download")}</span>
                </a>
                {isOwner && (
                  <button
                    className="btn ghost small"
                    type="button"
                    onClick={() => void remove(sharedFile)}
                    disabled={busy}
                    aria-label={`Remove ${sharedFile.name}`}
                  >
                    <Trash2 size={15} />
                    {deletingId === sharedFile.id ? ui("Removing…") : ui("Remove")}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted classroom-empty">
          {isOwner
            ? ui("No files shared yet. Upload your first worksheet or lesson below.")
            : ui("Your instructor has not shared any files yet.")}
        </p>
      )}
      {isOwner && (
        <form
          onSubmit={(event) => void upload(event)}
          className="classroom-upload-form"
        >
          <label className="field">
            <span>{ui("Choose a classroom file (up to 1 MB)")}</span>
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
            {ui("PDF, text, CSV, images, Word, PowerPoint, and Excel documents. Up to 30 files per classroom.")}
          </small>
          <label className="academy-check">
            <input
              type="checkbox"
              checked={sharingAllowed}
              onChange={(event) => setSharingAllowed(event.target.checked)}
              disabled={busy}
            />
            <span>
              {ui("I own this file or have permission to share it with my students.")}
            </span>
          </label>
          <button
            type="submit"
            className="btn primary"
            disabled={!file || !sharingAllowed || busy || files.length >= 30}
          >
            <Upload size={16} />
            {uploading ? ui("Uploading…") : ui("Share file")}
          </button>
          {files.length >= 30 && (
            <p className="muted">
              {ui("This classroom has reached its file limit. Remove a file before uploading another.")}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
