"use client";
import { useEffect, useRef, useState } from "react";
import { request } from "@/lib/client/api";

type Source = "handwriting" | "voice";

function readMedia(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error("Could not read the file."));
    reader.onload = () =>
      resolve(String(reader.result).replace(/;codecs=[^;]+;/, ";"));
    reader.readAsDataURL(file);
  });
}

export function TutorInput({
  accountId,
  draft,
  setDraft,
  disabled,
}: {
  accountId: string;
  draft: string;
  setDraft: (text: string) => void;
  disabled: boolean;
}) {
  const [stage, setStage] = useState<
    "idle" | "requesting" | "recording" | "sending" | "review"
  >("idle");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const finish = useRef<() => void>(() => {});
  const cleanup = useRef<() => void>(() => {});
  const version = useRef(0);
  function dispose() {
    version.current++;
    cleanup.current();
    finish.current = () => {};
    cleanup.current = () => {};
  }
  function clear() {
    dispose();
    setStage("idle");
    setConsent(false);
    setText("");
    setError("");
  }
  useEffect(() => {
    function hide() {
      if (document.hidden) clear();
    }
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", clear);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", clear);
      dispose();
    };
  }, []);

  async function transcribe(kind: Source, file: Blob) {
    clear();
    if (!file.size || file.size > 2_000_000) {
      setError("Choose a nonempty file up to 2 MB.");
      return;
    }
    const id = version.current;
    setStage("sending");
    try {
      const dataUrl = await readMedia(file);
      if (id !== version.current) return;
      const controller = new AbortController();
      cleanup.current = () => controller.abort();
      const result = await request<{ text: string }>(
        "/api/student/transcribe",
        "POST",
        { requestId: crypto.randomUUID(), kind, dataUrl, consent: true },
        {
          accountId,
          fetcher: (url, init) =>
            fetch(url, {
              ...init,
              signal: AbortSignal.any([
                controller.signal,
                AbortSignal.timeout(45000),
              ]),
            }),
        },
      );
      if (id !== version.current) return;
      setText(result.text);
      setStage("review");
    } catch (e) {
      if (id !== version.current) return;
      clear();
      setError(e instanceof Error ? e.message : "Transcription failed.");
    } finally {
      window.dispatchEvent(new Event("sat:study-usage"));
    }
  }

  async function record() {
    if (!consent) return;
    setStage("requesting");
    setError("");
    const id = ++version.current;
    function fail() {
      if (id !== version.current) return;
      clear();
      setError("Microphone access was denied or recording is unavailable.");
    }
    try {
      const type = ["audio/webm", "audio/mp4"].find((t) =>
        MediaRecorder.isTypeSupported(t),
      );
      if (!type) return fail();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const release = () => stream.getTracks().forEach((track) => track.stop());
      if (id !== version.current) return release();
      cleanup.current = release;
      const recorder = new MediaRecorder(stream, {
        mimeType: type,
        audioBitsPerSecond: 64000,
      });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (id === version.current) chunks.push(e.data);
      };
      recorder.onerror = fail;
      recorder.onstop = () => {
        if (id === version.current)
          void transcribe("voice", new Blob(chunks, { type }));
      };
      recorder.start();
      setStage("recording");
      function stop() {
        if (recorder.state === "recording") recorder.stop();
        release();
      }
      const timeout = window.setTimeout(stop, 30000);
      cleanup.current = () => {
        window.clearTimeout(timeout);
        stop();
        chunks.length = 0;
      };
      finish.current = stop;
    } catch {
      fail();
    }
  }
  const next = [draft.trim(), text.trim()].filter(Boolean).join("\n");
  function upload(kind: Source) {
    return (
      <label className="field">
        {kind === "voice"
          ? "Upload a voice note (WebM or MP4)"
          : "Review handwriting (JPEG or PNG)"}
        <input
          type="file"
          disabled={disabled || (kind === "voice" && !consent)}
          accept={
            kind === "voice" ? "audio/webm,audio/mp4" : "image/jpeg,image/png"
          }
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) void transcribe(kind, file);
          }}
        />
      </label>
    );
  }
  return (
    <details
      className="tutor-selected-question tutor-input"
      onToggle={(e) => {
        if (!e.currentTarget.open) clear();
      }}
    >
      <summary>Handwriting review and voice tutoring</summary>
      <p className="muted">
        Choose a file up to 2 MB or record up to 30 seconds. Selecting a file or
        stopping sends it to the AI provider for transcription. Leave out names
        and private details. Studio discards the media. You can type below
        instead.
      </p>
      {stage === "idle" && (
        <>
          {upload("handwriting")}
          <label>
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />{" "}
            I consent to recording and sending my voice for transcription.
          </label>
          <button
            type="button"
            className="btn secondary small"
            disabled={!consent || disabled}
            onClick={record}
          >
            Start recording
          </button>
          {upload("voice")}
        </>
      )}
      {stage === "requesting" && (
        <p role="status">Waiting for microphone permission…</p>
      )}
      {stage === "recording" && (
        <>
          <p role="status">Recording for up to 30 seconds…</p>
          <button
            className="btn primary small"
            type="button"
            onClick={() => finish.current()}
          >
            Stop and transcribe
          </button>
        </>
      )}
      {stage === "sending" && <p role="status">Transcribing…</p>}
      {stage === "review" && (
        <>
          <label className="field">
            Review transcription
            <textarea
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <p className="muted">
            Check the wording and math before adding to your draft. Send only
            when ready.
          </p>
          {next.length > 1500 && (
            <p role="alert">Shorten your combined draft to 1,500 characters.</p>
          )}
          <button
            type="button"
            className="btn primary small"
            disabled={disabled || !text.trim() || next.length > 1500}
            onClick={() => {
              setDraft(next);
              clear();
            }}
          >
            Confirm and add to draft
          </button>
        </>
      )}
      {stage !== "idle" && (
        <button type="button" className="btn ghost small" onClick={clear}>
          {stage === "review"
            ? "Delete transcription"
            : stage === "recording"
              ? "Discard recording"
              : "Cancel"}
        </button>
      )}
      {error && (
        <p role="alert">{error} Try again or type your question below.</p>
      )}
    </details>
  );
}
