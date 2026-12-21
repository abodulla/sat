"use client";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Pause, Play, Timer } from "lucide-react";
import { displayDateTime } from "@/lib/client/format";
import { request } from "@/lib/client/api";
import {
  focusAt,
  remaining,
  type FocusTimer,
  type FocusAction,
} from "@/lib/domain/focus-timer";
import { useTabDraft } from "@/features/studio/useTabDraft";
import { SaveToLibrary } from "@/features/library/SaveToLibrary";
import styles from "./StudyTools.module.css";

function clock(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return [Math.floor(seconds / 60), seconds % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function FocusPanel({ accountId }: { accountId: string }) {
  const [timer, setTimer] = useState<FocusTimer>();
  const [minutes, setMinutes] = useState("25");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  const skew = useRef(0);
  const sequence = useRef(0);
  const valid = Number.isInteger(+minutes) && +minutes >= 1 && +minutes <= 120;

  async function sync(action?: FocusAction) {
    const id = ++sequence.current;
    setMessage("");
    setBusy(true);
    try {
      const data = await request<FocusTimer & { now: number }>(
        "/api/student/focus",
        action ? "POST" : "GET",
        action
          ? { action, version: timer?.version, minutes: +minutes }
          : undefined,
        { accountId, timeoutMs: 12000 },
      );
      if (id !== sequence.current) return;
      skew.current = data.now - Date.now();
      setNow(data.now);
      setTimer(data);
      if (data.active) setMinutes(String(data.active.minutes));
    } catch (e) {
      if (id === sequence.current)
        setMessage(
          e instanceof Error ? e.message : "Reload the timer to try again.",
        );
    } finally {
      if (id === sequence.current) setBusy(false);
    }
  }
  useEffect(() => {
    void sync();
    return () => {
      sequence.current++;
    };
  }, [accountId]);
  const current = timer && focusAt(timer, now);
  const active = current?.active;
  const running = !!active && "deadline" in active.clock;
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now() + skew.current);
    const handle = window.setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(handle);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running]);

  const label = running
    ? "Pause focus"
    : active
      ? "Resume focus"
      : "Start focus";
  return (
    <section className={`card ${styles.tool}`} aria-label="Focus timer">
      <h3>
        <Timer size={20} aria-hidden /> Focus timer
      </h3>
      {message && <p role="alert">{message}</p>}
      {current ? (
        <>
          <div className={styles.dial}>
            <strong role="timer" aria-label="Focus time left">
              {active
                ? clock(remaining(active, now))
                : valid
                  ? clock(+minutes * 60000)
                  : "—"}
            </strong>
            <span role="status">
              {running
                ? "Focusing"
                : active
                  ? "Paused"
                  : timer?.active
                    ? "Session complete"
                    : "Ready"}
            </span>
          </div>
          <label className="field">
            Minutes (1–120)
            <input
              type="number"
              min="1"
              max="120"
              value={minutes}
              disabled={busy || !!active}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </label>
          <div className={styles.row}>
            <button
              type="button"
              className="btn primary"
              disabled={busy || !valid}
              data-focus-action
              aria-keyshortcuts="Alt+Shift+F"
              onClick={() =>
                void sync(running ? "pause" : active ? "resume" : "start")
              }
            >
              {running ? (
                <Pause size={15} aria-hidden />
              ) : (
                <Play size={15} aria-hidden />
              )}
              {label}
            </button>
            {active && (
              <button
                type="button"
                className="btn secondary"
                disabled={busy}
                onClick={() => void sync("finish")}
              >
                Finish early
              </button>
            )}
          </div>
          <p>
            Running sessions continue when you leave this page. Pause to keep
            the time left.
          </p>
          <details>
            <summary>Focus history ({current.history.length})</summary>
            {current.history.length ? (
              <ol className={styles.history}>
                {current.history.map((item) => (
                  <li key={item.started}>
                    <strong>
                      {clock(item.studiedMs)} ·{" "}
                      {item.completed ? "Completed" : "Ended early"}
                    </strong>
                    <small>
                      {displayDateTime(item.started)} · {item.minutes} min goal
                    </small>
                  </li>
                ))}
              </ol>
            ) : (
              <p>Finish a session to see it here.</p>
            )}
          </details>
        </>
      ) : (
        busy && <p role="status">Loading focus timer…</p>
      )}
      <button
        type="button"
        className="btn secondary small"
        disabled={busy}
        onClick={() => void sync()}
      >
        Reload timer
      </button>
    </section>
  );
}

export function StudyTools({ accountId }: { accountId: string }) {
  const draft = useTabDraft<string>("study-scratchpad");
  const [text, setText] = useState(() => draft.read() ?? "");
  const pad = useRef<HTMLTextAreaElement>(null);
  function shortcut(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.repeat ||
      !event.altKey ||
      !event.shiftKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    if (event.code === "KeyF") {
      event.preventDefault();
      event.currentTarget
        .querySelector<HTMLButtonElement>("[data-focus-action]")
        ?.click();
    } else if (event.code === "KeyN") {
      event.preventDefault();
      pad.current?.focus();
    }
  }
  return (
    <div className={styles.tools} onKeyDown={shortcut}>
      <FocusPanel accountId={accountId} />
      <section
        className={`card ${styles.tool}`}
        aria-labelledby="study-scratchpad"
      >
        <h3 id="study-scratchpad">Scratchpad</h3>
        <p>
          Drafts stay in this tab for up to a day. Save a private note to reopen
          it on another device.
        </p>
        <label className="field">
          Working notes
          <textarea
            ref={pad}
            rows={7}
            maxLength={4000}
            value={text}
            aria-keyshortcuts="Alt+Shift+N"
            onChange={(e) => {
              setText(e.target.value);
              draft.write(e.target.value || undefined);
            }}
          />
        </label>
        <SaveToLibrary
          accountId={accountId}
          title="Scratchpad"
          label="Save to Handbook"
          text={text}
        />
        <a href="/?view=bookmarks#personal-library">
          Search saved notes and questions
        </a>
        <p>
          In these panels, use <kbd>Alt + Shift + F</kbd> to start, pause or
          resume and <kbd>Alt + Shift + N</kbd> to write.
        </p>
      </section>
    </div>
  );
}
