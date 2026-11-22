"use client";
import type { useStudioController } from "@/features/studio/useStudioController";
import { Menu, PanelLeftClose, PanelLeftOpen, MessageCircle } from "lucide-react";
import { CommandPalette } from "@/features/studio/CommandPalette";
import { WorkspaceThemeToggle } from "@/components/molecules/WorkspaceThemeToggle";
import type { WorkspaceTheme } from "@/features/dashboard/workspaceTheme";
import { PAGE_LABELS } from "@/features/studio/navigation";

type Controller=ReturnType<typeof useStudioController>;

/** Actual account navigation with the approved Hybrid topbar proportions. */
export function WorkspaceTopbar({controller,sidebarExpanded,onToggleSidebar,theme,onToggleTheme}:{
  controller:Controller;sidebarExpanded:boolean;onToggleSidebar:()=>void;
  theme:WorkspaceTheme;onToggleTheme:()=>void;
}){
  const {mode,mobileOpen,setMobileOpen,page,navigate,activeTrack,accountRole,
    accountName,saving,cloudSaveError,cloudConflict}=controller;
  const role=accountRole==="admin"?"Admin":accountRole==="instructor"?"Instructor":
    accountRole==="parent"?"Parent":accountRole==="center"?"Center":"Student";
  return <header className="topbar">
    <div className="hybrid-topbar-title">
      <button type="button" className="mobile-menu" onClick={()=>setMobileOpen(v=>!v)}
        aria-label={mobileOpen?"Close navigation":"Open navigation"}
        aria-expanded={mobileOpen} aria-controls="workspace-navigation"><Menu size={20}/></button>
      <button type="button" className="desktop-navigation-toggle"
        onClick={onToggleSidebar} aria-controls="workspace-navigation"
        aria-label={sidebarExpanded?"Collapse navigation":"Open navigation"}
        aria-expanded={sidebarExpanded}>
        {sidebarExpanded?<PanelLeftClose size={18}/>:<PanelLeftOpen size={18}/>}
      </button>
      <div><h1>{PAGE_LABELS[page]}</h1><p>{role} / SAT Studio</p></div>
    </div>
    <div className="top-right">
      <CommandPalette onNavigate={navigate} role={accountRole} workspace={activeTrack}/>
      <WorkspaceThemeToggle theme={theme} onToggle={onToggleTheme}/>
      <span className="hybrid-topbar-sync" role="status">
        {cloudConflict?"Sync paused":saving?"Saving…":cloudSaveError?"Save failed":
          mode==="cloud"?"Cloud synced":"Browser saved"}
      </span>
      <span className="hybrid-topbar-avatar" aria-label={`Signed in as ${accountName||role}`}>
        {(accountName||role).slice(0,2).toUpperCase()}
      </span>
      {accountRole==="admin"&&<button className="btn primary small" type="button"
        onClick={()=>navigate("admin-users")}>Manage accounts</button>}
      {accountRole==="center"&&<button className="btn primary small" type="button"
        onClick={()=>navigate("center-instructors")}>My instructors</button>}
      {accountRole==="parent"&&<button className="btn primary small" type="button"
        onClick={()=>navigate("parent-children")}>My children</button>}
      {accountRole==="instructor"&&<button className="btn primary small" type="button"
        onClick={()=>navigate("classrooms")}>My classrooms</button>}
      {accountRole==="student"&&activeTrack==="sat"&&<button className="hybrid-topbar-help"
        type="button" onClick={()=>controller.openTutor("studio")}>
        <MessageCircle size={15}/> Tutor
      </button>}
    </div>
  </header>;
}
