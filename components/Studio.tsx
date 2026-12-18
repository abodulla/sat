"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { CenterGate } from "@/features/center/CenterReview";
import { HybridBrand } from "@/components/atoms/HybridBrand";
import { StudioError } from "@/components/atoms/StudioStatus";
import { PlatinumPageLoader } from "@/components/atoms/PlatinumPageLoader";
import { Toast } from "@/components/ui/StudioUI";
import { WorkspaceSidebar } from "@/components/organisms/WorkspaceSidebar";
import { WorkspaceTopbar } from "@/components/organisms/WorkspaceTopbar";
import { WorkspacePageContent } from "@/components/templates/WorkspacePageContent";
import { PublicLandingPage } from "@/components/templates/PublicLandingPage";
import { DynamicWorkspaceSidebar, DynamicWorkspaceTopbar } from "@/features/dynamic/DynamicWorkspaceShell";
import { MyPlanPanel } from "@/features/billing/MyPlanPanel";
import { WorkspaceEligibility } from "@/features/studio/WorkspaceExperiencePicker";
import { WorkspaceExperienceDialog } from "@/features/studio/WorkspaceExperienceDialog";
import "@/features/dynamic/dynamic-active-exam.css";
import "@/features/studio/appearance/appearance.css";
import { AppearanceSettings } from "@/features/studio/appearance/AppearanceSettings";
import { appearancePresentation } from "@/features/studio/appearance/presentation";
import { useStudentAppearance } from "@/features/studio/appearance/useStudentAppearance";
import { useEffect, useRef, useState } from "react";
import { useWorkspaceTheme } from "@/features/dashboard/hooks/useWorkspaceTheme";

import { useStudioController } from "@/features/studio/useStudioController";
import { RoadmapReview, Welcome } from "@/features/studio/onboarding/Welcome";
import { AuthView } from "@/features/studio/views/AuthView";
export default function Studio() {
  const { t: ui } = useInterfaceLanguage();
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [authPageOpen, setAuthPageOpen] = useState(false);
  const [experienceDialogOpen, setExperienceDialogOpen] = useState(false);
  const restoreExperienceFocus = useRef(false);
  const session = useStudioController(() => setAuthPageOpen(true));
  const { theme, toggleTheme, preference, selectTheme, temporary } = useWorkspaceTheme();
  const { mode, data, toastMessage, accountRole } = session;
  const canSwitchExperience = mode === "cloud" && accountRole === "student";
  const studentAppearance = useStudentAppearance(canSwitchExperience ? session.accountId : null);
  const eligible = studentAppearance.access?.workspaces;
  // Keep the stored choice for the conditional save and possible renewal.
  const experience = !eligible || eligible[session.workspaceExperience] ? session.workspaceExperience
    : eligible.ai ? "ai" as const : "dynamic" as const;
  const controller = { ...session, workspaceExperience: experience };
  const { setAuthMode } = controller;
  const dynamic = canSwitchExperience && controller.workspaceExperience === "dynamic";
  const Sidebar = dynamic ? DynamicWorkspaceSidebar : WorkspaceSidebar;
  const Topbar = dynamic ? DynamicWorkspaceTopbar : WorkspaceTopbar;
  const openExperienceDialog = () => setExperienceDialogOpen(true);
  const sidebarPreference = studentAppearance.appearance.sidebar;
  const workspacePresentation = canSwitchExperience
    ? appearancePresentation(studentAppearance.appearance, theme) : undefined;

  useEffect(() => {
    setSidebarExpanded(sidebarPreference !== "collapsed");
  }, [controller.accountId, sidebarPreference]);

  useEffect(() => {
    if (!canSwitchExperience) setExperienceDialogOpen(false);
  }, [canSwitchExperience]);

  useEffect(() => {
    if (experienceDialogOpen || !restoreExperienceFocus.current) return;
    restoreExperienceFocus.current = false;
    document.getElementById("workspace-experience-switch")?.focus({ preventScroll: true });
  }, [experienceDialogOpen]);

  function closeExperienceDialog() {
    restoreExperienceFocus.current = true;
    setExperienceDialogOpen(false);
  }

  // Public pages use normal links; deep links must still open the existing auth flow.
  useEffect(() => {
    const requestedEntry = new URLSearchParams(window.location.search).get("entry");
    if (requestedEntry === "login" || requestedEntry === "register" || requestedEntry === "reset" || requestedEntry === "verify") {
      setAuthMode(requestedEntry === "register" ? "register" : "login");
      setAuthPageOpen(true);
    }
  }, [setAuthMode]);
  const { setMobileOpen } = controller;
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 781px)");
    function closeDrawerAtDesktop() {
      if (desktop.matches) setMobileOpen(false);
    }
    desktop.addEventListener("change", closeDrawerAtDesktop);
    return () => desktop.removeEventListener("change", closeDrawerAtDesktop);
  }, [setMobileOpen]);

  if (mode === "loading")
    return <PlatinumPageLoader message="Preparing your workspace…" />;
  if (mode === "unavailable") {
    return (
      <main className="studio-entry">
        <div className="studio-entry__card">
          <HybridBrand />
          <h1>{ui("Workspace temporarily unavailable")}</h1>
          <StudioError
            title={ui("Session check failed")}
            message="SAT Studio couldn’t check your session. Try connecting again."
            onRetry={controller.retrySessionLoad}
            retryLabel="Retry session check"
          />
          <a href="/about" className="studio-entry__link">{ui("About SAT Studio")}</a>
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
        key={controller.authMode}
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

  if (session.sessionExpired) return <main className="studio-entry"><div className="studio-entry__card">
    <HybridBrand/><h1>{ui("Your session expired")}</h1>
    <p>{ui("Sign in to the same account to recover any pending workspace changes. Review the saved version before replacing anything.")}</p>
    <a className="btn primary" href="/?entry=login">{ui("Sign in again")}</a>
  </div></main>;

  if (canSwitchExperience && session.accountId && !eligible) {
    if (!studentAppearance.error) return <PlatinumPageLoader message="Checking workspace access…" />;
    return <main className="studio-entry"><div className="studio-entry__card">
      <StudioError title={ui("Workspace access unavailable")} message={studentAppearance.error} onRetry={studentAppearance.load} retryLabel="Retry" />
      <button className="btn secondary" onClick={() => void controller.logout()}>{ui("Sign out")}</button>
    </div></main>;
  }
  if (canSwitchExperience && session.accountId && eligible && !eligible.ai && !eligible.dynamic && !(controller.page === "exams" && data.activeExam))
    return (
      <div className="role-layout" data-workspace-theme={theme}>
        <main className="workspace-access">
          <header>
            <HybridBrand />
            <button className="btn ghost" onClick={() => void controller.logout()}>{ui("Sign out")}</button>
          </header>
          <div className="workspace-access__notice">
            <div>
              <h1>{ui("Workspace access")}</h1>
              <p>{ui("Your current plan doesn’t include either workspace. Your study history is saved.")}</p>
            </div>
            <div className="workspace-access__actions">
              {data.activeExam && <button className="btn primary" onClick={() => controller.navigate("exams")}>{ui("Resume current exam")}</button>}
              <button className="btn ghost" disabled={studentAppearance.busy} onClick={() => void studentAppearance.load()}>
                {studentAppearance.busy ? ui("Checking access…") : ui("Refresh access")}
              </button>
              <a href="/help#contact-support">{ui("Contact support")}</a>
            </div>
          </div>
          {studentAppearance.error && <p role="alert">{studentAppearance.error}</p>}
          <MyPlanPanel key={session.accountId} accountId={session.accountId} />
        </main>
      </div>
    );

  const setup = session.accountSetup;
  if (setup && setup.stage !== "complete" && session.accountId &&
      !data.activeExam && !session.cloudConflict && controller.page === "dashboard" &&
      (setup.role === accountRole || (setup.role === "instructor" && accountRole === "student")))
    return <Welcome key={session.accountId} controller={{...controller,data}} setup={setup} settings={studentAppearance}
      theme={theme} toggleTheme={toggleTheme}/>;

  return (
    <CenterGate accountId={accountRole==="center"?session.accountId:null} logout={()=>void controller.logout()}>
    <WorkspaceEligibility.Provider value={eligible ?? {ai:true, dynamic:true}}>
      {controller.logoutBusy && (
        <PlatinumPageLoader message="Signing out…" />
      )}
      {controller.restoreBusy && <PlatinumPageLoader message="Restoring your study records…" />}
      <div
        {...workspacePresentation}
        inert={controller.logoutBusy || controller.restoreBusy}
        style={controller.logoutBusy ? { ...workspacePresentation?.style, display: "none" } : workspacePresentation?.style}
        className={`layout role-layout role-${accountRole ?? "student"} ${sidebarExpanded ? "navigation-expanded" : "navigation-collapsed"}`}
        data-page={controller.page}
        data-workspace-theme={theme}
        data-workspace-variant={dynamic ? "dynamic" : "ai"}
        data-exam-session={controller.page === "exams" && Boolean(data.activeExam) ? "active" : undefined}
      >
        <a className="workspace-skip-link" href="#workspace-main-content" inert={controller.mobileOpen}>
          {ui("Skip to main content")}
        </a>
        {controller.mobileOpen && (
          <div className="workspace-nav-scrim" aria-hidden="true" onClick={() => {
            controller.setMobileOpen(false);
            requestAnimationFrame(() => document.getElementById("workspace-mobile-toggle")?.focus());
          }} />
        )}
        <Sidebar
          controller={controller}
          data={data}
          onCollapse={() => {
            setSidebarExpanded(false);
            document.getElementById("workspace-desktop-toggle")?.focus();
          }}
        />
        <div className="main" inert={controller.mobileOpen}>
          <Topbar
            controller={controller}
            sidebarExpanded={sidebarExpanded}
            onToggleSidebar={() => setSidebarExpanded((expanded) => !expanded)}
            theme={theme}
            onToggleTheme={toggleTheme}
            onSwitchWorkspace={openExperienceDialog}
          />
          <WorkspacePageContent key={controller.accountId ?? accountRole} controller={controller} data={data} dynamic={dynamic}
            dashboardLayout={studentAppearance.appearance.dashboard}
            appearanceSettings={canSwitchExperience ? (
              <>
              <AppearanceSettings
                settings={studentAppearance} theme={theme} experience={controller.workspaceExperience}
                preference={preference} onTheme={selectTheme} temporary={temporary}
              />
                {setup?.role==="student" && <RoadmapReview data={data} setup={setup} accountId={session.accountId}
                  enabled={Boolean(studentAppearance.access?.features["study.adaptive"].allowed && !session.cloudConflict && !session.examHistoryLoading && !session.examHistoryError)}/>}
              </>
            ) : undefined}
            onSignIn={() => { setAuthPageOpen(true); void controller.logout(); }} />
          <footer className="footer-small workspace-footer">
            {ui("SAT Studio is an independent SAT preparation platform, not affiliated with or endorsed by College Board.")}
          </footer>
        </div>
      </div>
      {canSwitchExperience && experienceDialogOpen && (
        <WorkspaceExperienceDialog
          value={controller.workspaceExperience}
          busy={controller.workspaceExperienceBusy}
          error={controller.workspaceExperienceError}
          dark={theme === "dark"}
          onApply={controller.setWorkspaceExperience}
          onDismiss={closeExperienceDialog}
        />
      )}
      {toastMessage && <Toast {...toastMessage} />}
    </WorkspaceEligibility.Provider>
    </CenterGate>
  );
}
