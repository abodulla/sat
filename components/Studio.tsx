"use client";
import { Toast } from "@/components/ui/StudioUI";
import { WorkspaceSidebar } from "@/components/organisms/WorkspaceSidebar";
import { WorkspaceTopbar } from "@/components/organisms/WorkspaceTopbar";
import { WorkspacePageContent } from "@/components/templates/WorkspacePageContent";
import { PublicLandingPage } from "@/components/templates/PublicLandingPage";
import { useEffect, useState } from "react";
import { useWorkspaceTheme } from "@/features/dashboard/hooks/useWorkspaceTheme";

import { useStudioController } from "@/features/studio/useStudioController";
import { AuthView } from "@/features/studio/views/AuthView";
export default function Studio() {
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [authPageOpen, setAuthPageOpen] = useState(false);
  const controller = useStudioController(() => setAuthPageOpen(true));
  const { theme, toggleTheme } = useWorkspaceTheme();
  const { mode, data, toastMessage, accountRole } = controller;
  const { setAuthMode } = controller;

  // Public pages use normal links; deep links must still open the existing auth flow.
  useEffect(() => {
    const requestedEntry = new URLSearchParams(window.location.search).get("entry");
    if (requestedEntry === "login" || requestedEntry === "register" || requestedEntry === "reset" || requestedEntry === "verify") {
      setAuthMode(requestedEntry === "register" ? "register" : "login");
      setAuthPageOpen(true);
    }
  }, [setAuthMode]);
  if (mode === "loading")
    return (
      <div className="boot">
        <div className="boot-logo">
          SAT<span>✦</span> STUDIO
        </div>
        <p>Preparing your workspace…</p>
      </div>
    );
  if (mode === "unavailable") {
    return (
      <main className="boot">
        <h1>Workspace temporarily unavailable</h1>
        <p role="alert">SAT Studio couldn’t check your session. Try connecting again.</p>
        <button type="button" className="btn primary" onClick={controller.retrySessionLoad}>
          Retry session check
        </button>
        <a href="/about">About SAT Studio</a>
      </main>
    );
  }
  if (mode === "auth" && !authPageOpen) {
    return (
      <PublicLandingPage
        onSignIn={() => {
          controller.setAuthMode("login");
          setAuthPageOpen(true);
        }}
        onRegister={() => {
          controller.setAuthMode("register");
          setAuthPageOpen(true);
        }}
      />
    );
  }
  if (mode === "auth" || !data) {
    return (
      <AuthView
        {...controller}
        onBackToHome={() => {
          setAuthPageOpen(false);
          if (window.location.search.includes("entry=")) {
            window.history.replaceState(null, "", "/");
          }
        }}
      />
    );
  }

  return (
    <>
      {controller.logoutBusy && <div className="boot" role="status">Signing out…</div>}
      <div
        inert={controller.logoutBusy}
        style={controller.logoutBusy ? { display: "none" } : undefined}
        className={`layout role-layout role-${accountRole ?? "student"} ${sidebarExpanded ? "navigation-expanded" : "navigation-collapsed"}`}
        data-workspace-theme={theme}
        data-exam-session={controller.page === "exams" && Boolean(data.activeExam) ? "active" : undefined}
      >
        <a className="workspace-skip-link" href="#workspace-main-content">
          Skip to main content
        </a>
        <WorkspaceSidebar
          controller={controller}
          data={data}
          onCollapse={() => setSidebarExpanded(false)}
        />
        <div className="main">
          <WorkspaceTopbar
            controller={controller}
            sidebarExpanded={sidebarExpanded}
            onToggleSidebar={() => setSidebarExpanded((expanded) => !expanded)}
            theme={theme}
            onToggleTheme={toggleTheme}
          />
          <WorkspacePageContent controller={controller} data={data} />
          <footer className="footer-small" style={{ padding: "0 30px 24px" }}>
            SAT Studio is an independent SAT preparation platform, not
            affiliated with or endorsed by College Board.
          </footer>
        </div>
      </div>
      {toastMessage && <Toast {...toastMessage} />}
    </>
  );
}
