"use client";
import type { useStudioController } from "@/features/studio/useStudioController";
import { PanelLeftClose, PanelLeftOpen, Menu, MessageCircle, Plus } from "lucide-react";
import { CommandPalette } from "@/features/studio/CommandPalette";
import { WorkspaceThemeToggle } from "@/components/molecules/WorkspaceThemeToggle";
import type { WorkspaceTheme } from "@/features/dashboard/workspaceTheme";
import { PAGE_LABELS } from "@/features/studio/navigation";
import { dateToday, displayDate } from "@/lib/client/format";

type StudioController = ReturnType<typeof useStudioController>;

export function WorkspaceTopbar({
  controller,
  sidebarExpanded,
  onToggleSidebar,
  theme,
  onToggleTheme,
}: {
  controller: StudioController;
  sidebarExpanded: boolean;
  onToggleSidebar: () => void;
  theme: WorkspaceTheme;
  onToggleTheme: () => void;
}) {
  const {
    mode,
    mobileOpen,
    setMobileOpen,
    page,
    navigate,
    activeTrack,
    accountRole,
    saving,
    cloudSaveError,
    cloudConflict,
  } = controller;

  return (
    <header className="topbar">
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <button
                    className="mobile-menu"
                    onClick={() => setMobileOpen((open) => !open)}
                    aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
                    aria-expanded={mobileOpen}
                    aria-controls="workspace-navigation"
                  >
                    <Menu size={20} />
                  </button>
                  <button
                    className="desktop-navigation-toggle"
                    onClick={onToggleSidebar}
                    aria-label={
                      sidebarExpanded ? "Collapse navigation" : "Open navigation"
                    }
                    aria-expanded={sidebarExpanded}
                    aria-controls="workspace-navigation"
                    title={
                      sidebarExpanded ? "Collapse navigation" : "Open navigation"
                    }
                  >
                    {sidebarExpanded ? (
                      <PanelLeftClose size={20} />
                    ) : (
                      <PanelLeftOpen size={20} />
                    )}
                  </button>
                  <div>
                    <div className="eyebrow">
                      SAT STUDIO / {accountRole==="admin"?"ADMIN":accountRole==="instructor"?"INSTRUCTOR":"DIGITAL SAT"}
                    </div>
                    <h1>{page==="dashboard" && accountRole==="admin"?"Platform overview":
                      page==="dashboard" && accountRole==="instructor"?"Instructor dashboard":page==="dashboard"?"Student dashboard":PAGE_LABELS[page]}</h1>
                  </div>
                </div>
                <div className="top-right">
                  <CommandPalette onNavigate={navigate} role={accountRole} workspace={activeTrack}/>
                  <WorkspaceThemeToggle theme={theme} onToggle={onToggleTheme} />
                  {mode === "demo" && <span className="demo-badge">DEMO</span>}
                  <span className="saved-indicator" role="status">
                    {cloudConflict
                      ? "Cloud sync paused"
                      : saving
                      ? "Saving…"
                      : cloudSaveError
                        ? "Cloud save failed"
                        : mode === "cloud"
                          ? "Cloud synced"
                          : "Saved in browser"}
                  </span>
                  <span className="date-chip">{displayDate(dateToday())}</span>
                  {accountRole==="admin" && <button className="btn primary small" onClick={()=>navigate("admin-users")}>
                    Manage accounts
                  </button>}
                  {accountRole==="instructor" && <button className="btn primary small" onClick={()=>navigate("classrooms")}>
                    My classrooms
                  </button>}
                  {accountRole!=="admin" && accountRole!=="instructor" && activeTrack==="sat" && <button
                    className="btn ghost small"
                    onClick={() => controller.openTutor("studio")}
                  >
                    <MessageCircle size={16} /> Ask tutor
                  </button>}
                  {accountRole!=="admin" && accountRole!=="instructor" && activeTrack==="sat" && <button
                    className="btn small primary"
                    onClick={() => navigate("add-test")}
                  >
                    <Plus size={16} /> Log a test
                  </button>}
                </div>
              </header>
  );
}
