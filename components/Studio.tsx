"use client";
import { HybridBrand } from "@/components/atoms/HybridBrand";
import { StudioError, StudioLoading } from "@/components/atoms/StudioStatus";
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
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 781px)");
    function closeDrawerAtDesktop() {
      if (desktop.matches) controller.setMobileOpen(false);
    }
    desktop.addEventListener("change", closeDrawerAtDesktop);
    return () => desktop.removeEventListener("change", closeDrawerAtDesktop);
  }, [controller.setMobileOpen]);

  if (mode === "loading")
    return (
      <main className="studio-entry">
        <div className="studio-entry__card">
          <HybridBrand />
          <h1>Opening SAT Studio</h1>
          <StudioLoading>Preparing your workspace…</StudioLoading>
        </div>
      </main>
    );
  if (mode === "unavailable") {
    return (
      <main className="studio-entry">
        <div className="studio-entry__card">
          <HybridBrand />
          <h1>Workspace temporarily unavailable</h1>
          <StudioError
            title="Session check failed"
            message="SAT Studio couldn’t check your session. Try connecting again."
            onRetry={controller.retrySessionLoad}
            retryLabel="Retry session check"
          />
          <a href="/about" className="studio-entry__link">About SAT Studio</a>
        </div>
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
      {controller.logoutBusy && (
        <main className="studio-entry"><StudioLoading>Signing out…</StudioLoading></main>
      )}
      <div
        inert={controller.logoutBusy}
        style={controller.logoutBusy ? { display: "none" } : undefined}
        className={`layout role-layout role-${accountRole ?? "student"} ${sidebarExpanded ? "navigation-expanded" : "navigation-collapsed"}`}
        data-page={controller.page}
        data-workspace-theme={theme}
        data-exam-session={controller.page === "exams" && Boolean(data.activeExam) ? "active" : undefined}
      >
        <a className="workspace-skip-link" href="#workspace-main-content" inert={controller.mobileOpen}>
          Skip to main content
        </a>
        {controller.mobileOpen && (
          <div className="workspace-nav-scrim" aria-hidden="true" onClick={() => {
            controller.setMobileOpen(false);
            requestAnimationFrame(() => document.getElementById("workspace-mobile-toggle")?.focus());
          }} />
        )}
        <WorkspaceSidebar
          controller={controller}
          data={data}
          onCollapse={() => {
            setSidebarExpanded(false);
            document.getElementById("workspace-desktop-toggle")?.focus();
          }}
        />
        <div className="main" inert={controller.mobileOpen}>
          <WorkspaceTopbar
            controller={controller}
            sidebarExpanded={sidebarExpanded}
            onToggleSidebar={() => setSidebarExpanded((expanded) => !expanded)}
            theme={theme}
            onToggleTheme={toggleTheme}
          />
          <WorkspacePageContent key={controller.accountId ?? accountRole} controller={controller} data={data}
            onSignIn={() => { setAuthPageOpen(true); void controller.logout(); }} />
          <footer className="footer-small workspace-footer">
            SAT Studio is an independent SAT preparation platform, not
            affiliated with or endorsed by College Board.
          </footer>
        </div>
      </div>
      {toastMessage && <Toast {...toastMessage} />}
    </>
  );
}
