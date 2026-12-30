"use client";
import { DraftOwner } from "@/features/studio/useTabDraft";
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
import "@/features/ai/pages.css";
import "@/features/ai/student.css";
import "@/features/ai/staff.css";
import "@/features/ai/family.css";
import { AppearanceSettings } from "@/features/studio/appearance/AppearanceSettings";
import { appearancePresentation } from "@/features/studio/appearance/presentation";
import { useStudentAppearance } from "@/features/studio/appearance/useStudentAppearance";
import { useEffect, useRef, useState } from "react";
import { dynamicWorkspaceEnabled, effectiveWorkspaceExperience } from "@/lib/domain/workspace-experience";
import { defaultWorkspaceAppearance } from "@/lib/domain/workspace-appearance";
import { DisplayControls, DisplayStatus } from "@/features/studio/appearance/DisplayControls";
import { CaseDesk } from "@/features/help/CaseDesk";
import { OfflinePractice } from "@/features/studio/OfflinePractice";
import { offlineOwner } from "@/lib/client/offline-shell";
import { useWorkspaceTheme } from "@/features/dashboard/hooks/useWorkspaceTheme";

import { useStudioController } from "@/features/studio/useStudioController";
import { RoadmapReview, Welcome } from "@/features/studio/onboarding/Welcome";
import { AuthView } from "@/features/studio/views/AuthView";

function navigationToggle(desktop: boolean) {
  const toggle = document.getElementById(desktop ? "workspace-desktop-toggle" : "workspace-mobile-toggle");
  // WebKit can retain the previous media styles on pages with query containers.
  // Invalidate the shell only if the wrong toggle is still rendered at the breakpoint.
  if (toggle && !toggle.getClientRects().length) {
    const shell = toggle.closest<HTMLElement>(".role-layout");
    const previous = document.getElementById(desktop ? "workspace-mobile-toggle" : "workspace-desktop-toggle");
    if (shell && previous?.getClientRects().length) {
      shell.style.setProperty("--workspace-reflow", "1");
      toggle.getClientRects();
      shell.style.removeProperty("--workspace-reflow");
    }
  }
  return toggle;
}

export default function Studio() {
  const [draftError, setDraftError] = useState(false);
  useEffect(()=>{
    const warn=()=>setDraftError(true);
    window.addEventListener("sat-draft-error",warn);
    return ()=>window.removeEventListener("sat-draft-error",warn);
  },[]);
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [authPageOpen, setAuthPageOpen] = useState(false);
  const [experienceDialogOpen, setExperienceDialogOpen] = useState(false);
  const restoreExperienceFocus = useRef(false);
  const experienceScroll = useRef({top:0,left:0});
  const session = useStudioController(() => setAuthPageOpen(true));
  const prefs = useWorkspaceTheme(session.sessionExpired ? null : session.accountId, session.accountRole);
  const { theme, toggleTheme, preference, selectTheme } = prefs;
  const { mode, data, toastMessage, accountRole } = session;
  const cloudStudent = mode === "cloud" && accountRole === "student";
  const canSwitchExperience = dynamicWorkspaceEnabled && cloudStudent;
  const studentAppearance = useStudentAppearance(cloudStudent && !session.sessionExpired ? session.accountId : null);
  const eligible = studentAppearance.access?.workspaces;
  // Keep the stored choice for the conditional save and possible renewal.
  const available = effectiveWorkspaceExperience(session.workspaceExperience, eligible);
  // Access denial is handled below. A running exam still needs a shell for recovery.
  const experience = available ?? "ai";
  const pendingLayout = useRef<{ owner: string; scroll: number } | null>(null);
  const owner = session.accountId + ":" + accountRole;
  const controller = {
    ...session,
    workspaceExperience: experience,
    setWorkspaceExperience(next: typeof experience) {
      if (dynamicWorkspaceEnabled && !cloudStudent && next !== experience && !session.workspaceExperienceBusy) {
        pendingLayout.current = {owner, scroll: window.scrollY};
      }
      return session.setWorkspaceExperience(next);
    },
  };
  // Switching shells replaces the sidebar, including the focused select.
  // Restore after the new drawer's initial focus effect has run.
  useEffect(() => {
    const pending = pendingLayout.current;
    if (!pending || session.workspaceExperienceBusy) return;
    pendingLayout.current = null;
    if (pending.owner !== owner || session.sessionExpired) return;
    document.getElementById("role-mode-choice")?.focus({preventScroll:true});
    window.scrollTo({top:pending.scroll,behavior:"instant"});
  }, [experience, owner, session.workspaceExperienceBusy, session.sessionExpired]);
  const { setAuthMode } = controller;
  const dynamic = dynamicWorkspaceEnabled && mode === "cloud" && controller.workspaceExperience === "dynamic";
  const Sidebar = dynamic ? DynamicWorkspaceSidebar : WorkspaceSidebar;
  const Topbar = dynamic ? DynamicWorkspaceTopbar : WorkspaceTopbar;
  const openExperienceDialog = () => {
    // Each top bar has its own height. Restore the reading position after
    // the browser has moved focus out of the modal and mounted the new bar.
    experienceScroll.current = { top: window.scrollY, left: window.scrollX };
    setExperienceDialogOpen(true);
  };
  const appearance = cloudStudent ? studentAppearance.appearance : {...defaultWorkspaceAppearance,...prefs.display};
  const sidebarPreference = appearance.sidebar;
  const workspacePresentation = appearancePresentation(appearance, theme);

  useEffect(() => {
    setSidebarExpanded(sidebarPreference !== "collapsed");
  }, [controller.accountId, accountRole, sidebarPreference]);

  useEffect(() => {
    if (!canSwitchExperience) setExperienceDialogOpen(false);
  }, [canSwitchExperience]);

  useEffect(() => {
    if (experienceDialogOpen || !restoreExperienceFocus.current) return;
    restoreExperienceFocus.current = false;
    const trigger = document.getElementById("workspace-experience-switch");
    if (!trigger) return;
    trigger.focus({ preventScroll: true });
    window.scrollTo({...experienceScroll.current, behavior:"instant"});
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
  const { mobileOpen, setMobileOpen } = controller;
  const restoreDesktopToggle = useRef(false);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 781px)");
    // The top bar stays inert until React commits the drawer dismissal.
    if (restoreDesktopToggle.current && !mobileOpen) {
      restoreDesktopToggle.current = false;
      if (desktop.matches) document.getElementById("workspace-desktop-toggle")?.focus({ preventScroll: true });
    }
    // Chromium can blur a disappearing control before reporting the media
    // change. Remember it only during that transition, never on a normal Tab.
    let wasDesktop = desktop.matches;
    let blurred: Element | null = null;
    function captureResizeBlur(event: FocusEvent) {
      if (!event.relatedTarget && event.target instanceof Element &&
          event.target.closest("#workspace-desktop-toggle, #workspace-mobile-toggle, #workspace-navigation") &&
          desktop.matches !== wasDesktop) {
        blurred = event.target;
      }
    }
    function adaptNavigation() {
      const active = document.activeElement === document.body ? blurred : document.activeElement;
      blurred = null;
      wasDesktop = desktop.matches;
      const toggle = navigationToggle(desktop.matches);
      if (desktop.matches && mobileOpen) {
        restoreDesktopToggle.current = true;
        setMobileOpen(false);
      } else if (desktop.matches && active?.id === "workspace-mobile-toggle") {
        toggle?.focus({ preventScroll: true });
      } else if (!desktop.matches && (active?.id === "workspace-desktop-toggle" || active?.closest("#workspace-navigation"))) {
        toggle?.focus({ preventScroll: true });
      }
    }
    document.addEventListener("focusout", captureResizeBlur);
    desktop.addEventListener("change", adaptNavigation);
    return () => {
      document.removeEventListener("focusout", captureResizeBlur);
      desktop.removeEventListener("change", adaptNavigation);
    };
  }, [mobileOpen, setMobileOpen]);

  if (mode === "loading")
    return <PlatinumPageLoader message="Preparing your workspace…" />;
  if (mode === "unavailable") {
    // An HTTP-cached entry document can load even when the session API
    // cannot. Only the current tab's downloaded sets are available here.
    if (location.search === "?view=practice" && offlineOwner())
      return <main><OfflinePractice /></main>;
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
          <nav className="studio-entry__links" aria-label="Account assistance">
            <a href="/help#accounts" className="studio-entry__link">Account help</a>
            <a href="/help#contact-support" className="studio-entry__link">Support options</a>
            <a href="/about" className="studio-entry__link">About SAT Studio</a>
          </nav>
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
    <HybridBrand/><h1>Your session expired</h1>
    <p>Sign in to the same account to recover any pending workspace changes. Review the saved version before replacing anything.</p>
    <a className="btn primary" href="/?entry=login">Sign in again</a>
  </div></main>;

  if (cloudStudent && session.accountId && !eligible) {
    if (!studentAppearance.error) return <PlatinumPageLoader message="Checking workspace access…" />;
    return <main className="studio-entry"><div className="studio-entry__card">
      <StudioError title="Workspace access unavailable" message={studentAppearance.error} onRetry={studentAppearance.load} retryLabel="Retry" />
      <button className="btn secondary" onClick={() => void controller.logout()}>Sign out</button>
    </div></main>;
  }
  if (cloudStudent && session.accountId && eligible && !available && !(controller.page === "exams" && data.activeExam))
    return (
      <div className="role-layout" data-workspace-theme={theme} data-session-owner={owner} data-text-size={prefs.display.text}>
        <main className="workspace-access">
          <header>
            <HybridBrand />
            <button className="btn ghost" onClick={() => void controller.logout()}>Sign out</button>
          </header>
          <div className="workspace-access__notice">
            <div>
              <h1>Workspace access</h1>
              <p>{!dynamicWorkspaceEnabled && eligible.dynamic
                ? "Your plan’s workspace is temporarily unavailable. Contact support to review your access."
                : "Your current plan doesn’t include workspace access."} Your study history is saved.</p>
            </div>
            <div className="workspace-access__actions">
              {data.activeExam && <button className="btn primary" onClick={() => controller.navigate("exams")}>Resume current exam</button>}
              <button className="btn ghost" disabled={studentAppearance.busy} onClick={() => void studentAppearance.load()}>
                {studentAppearance.busy ? "Checking access…" : "Refresh access"}
              </button>
              <a href="/help#contact-support">Contact support</a>
            </div>
          </div>
          {studentAppearance.error && <p role="alert">{studentAppearance.error}</p>}
          <DraftOwner.Provider value={owner}>
            <CaseDesk accountId={session.accountId} admin={false} />
          </DraftOwner.Provider>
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
    <DraftOwner.Provider value={session.accountId && accountRole ? session.accountId+":"+accountRole : ""}>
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
        data-session-owner={owner}
        data-text-size={prefs.display.text}
        data-page={controller.page}
        data-workspace-theme={theme}
        data-workspace-variant={dynamic ? "dynamic" : "ai"}
        data-exam-session={controller.page === "exams" && Boolean(data.activeExam) ? "active" : undefined}
      >
        <a className="workspace-skip-link" href="#workspace-main-content" inert={controller.mobileOpen}>
          Skip to main content
        </a>
        {controller.mobileOpen && (
          <div className="workspace-nav-scrim" aria-hidden="true" onClick={controller.dismissMobileMenu} />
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
            onSwitchWorkspace={canSwitchExperience ? openExperienceDialog : undefined}
          />
          <DisplayStatus prefs={prefs} />
          {draftError && <p role="alert">Draft storage unavailable. Keep this tab open until you save your work.</p>}
          <WorkspacePageContent alerts={prefs.display.alerts} key={controller.accountId + ":" + accountRole} controller={controller} data={data} dynamic={cloudStudent && dynamic}
            studentSettings={studentAppearance}
            appearanceSettings={accountRole && <>
              <DisplayControls prefs={prefs} role={accountRole} />
              {cloudStudent && (
              <>
              <AppearanceSettings
                settings={studentAppearance} theme={theme} experience={controller.workspaceExperience}
                preference={preference} onTheme={selectTheme}
              />
                {setup?.role==="student" && <RoadmapReview data={data} setup={setup} accountId={session.accountId}
                  enabled={Boolean(studentAppearance.access?.features["study.adaptive"].allowed && !session.cloudConflict && !session.examHistoryLoading && !session.examHistoryError)}/>}
              </>
            )}</>}
            onSignIn={() => { setAuthPageOpen(true); void controller.logout(); }} />
          <footer className="footer-small workspace-footer">
            SAT Studio is an independent SAT preparation platform, not affiliated with or endorsed by College Board.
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
    </CenterGate></DraftOwner.Provider>
  );
}
