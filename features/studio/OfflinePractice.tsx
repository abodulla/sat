"use client";

import { useEffect, useState } from "react";
import { effectiveWorkspaceExperience } from "@/lib/domain/workspace-experience";
import { emptyData } from "@/lib/domain/workspace";
import { offlineOwner } from "@/lib/client/offline-shell";
import { offlineKey } from "@/lib/client/offline-practice";
import { usePracticeSession } from "./usePracticeSession";
import { PracticeView } from "./views/PracticeView";

const returnToPractice = () => location.replace("/?view=practice");
const localOnly = () => {};

export function OfflinePractice() {
  const [owner, setOwner] = useState<string | null>(null);
  const [theme, setTheme] = useState("light");
  const [mode, setMode] = useState("ai");
  const [message, setMessage] = useState("");
  const [data] = useState(emptyData);
  // No workspace snapshot, account credential, or permission to send grades.
  // The regular authenticated workspace reconciles the frozen queue on return.
  const session = usePracticeSession({
    studentId: owner,
    data,
    changeData: localOnly,
    showToast: setMessage,
    saving: false,
    syncBlocked: true,
    isPracticeSaved: () => false,
  });
  const offline = session.offlinePractice;

  useEffect(() => {
    if (navigator.onLine && location.pathname === "/offline-practice") {
      returnToPractice();
      return;
    }
    const student = offlineOwner();
    if (!student) return;
    setOwner(student);
    setTheme(
      sessionStorage.getItem("sat-practice-theme") === "dark"
        ? "dark"
        : "light",
    );
    setMode(effectiveWorkspaceExperience(sessionStorage.getItem("sat-practice-mode")) ?? "ai");
    const clear = (e: StorageEvent) => {
      if (!e.key || (e.key === offlineKey(student) && !e.newValue))
        setOwner(null);
    };
    window.addEventListener("storage", clear);
    window.addEventListener("online", returnToPractice);
    return () => {
      window.removeEventListener("storage", clear);
      window.removeEventListener("online", returnToPractice);
    };
  }, []);

  return (
    <div
      className="role-layout role-student"
      data-workspace-variant={mode}
      data-workspace-theme={theme}
      data-page="practice"
      style={{ display: "block" }}
    >
      <div
        className="content"
        style={{
          maxWidth: 880,
          margin: "auto",
          padding: "clamp(12px,3vw,32px)",
        }}
      >
        <h1>Offline practice</h1>
        <p>
          When you reconnect, Practice will reopen and sync submitted sets with
          your account.
        </p>
        {owner && offline.error && <p role="alert">{offline.error}</p>}
        {owner && message && <p role="status">{message}</p>}
        {owner && session.practice.questions ? (
          <PracticeView
            {...session}
            data={data}
            changeData={localOnly}
            showToast={setMessage}
            navigate={returnToPractice}
            saveBookmark={localOnly}
            focusPractice={returnToPractice}
            openDiagnostic={returnToPractice}
          />
        ) : (
          <section className="card">
            {owner && offline.sets.length ? (
              offline.sets.map((set) => (
                <article className="academy-actions" key={set.session.id}>
                  <h2>
                    {set.session.questions.length} questions ·{" "}
                    {set.session.category === "all"
                      ? "Mixed topics"
                      : set.session.category}
                  </h2>
                  <p>
                    {set.session.timerMinutes
                      ? set.session.timerMinutes + " minutes"
                      : "Untimed"}
                  </p>
                  {set.submittedAt ? (
                    <p>Waiting to sync</p>
                  ) : (
                    <button
                      className="btn primary"
                      onClick={() => offline.open(set)}
                    >
                      {set.session.start
                        ? "Resume offline practice"
                        : "Start offline practice"}
                    </button>
                  )}
                </article>
              ))
            ) : (
              <p>
                No downloads available in this tab. Open Practice while
                connected and download a set first.
              </p>
            )}
            <a className="btn secondary" href="/?view=practice">
              Return to Practice
            </a>
          </section>
        )}
      </div>
    </div>
  );
}
