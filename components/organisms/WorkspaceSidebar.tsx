"use client";
import { useState } from "react";
import { ChevronDown, ChevronRight, LogOut, PanelLeftClose } from "lucide-react";
import { Brand } from "@/components/atoms/Brand";
import { fmt } from "@/lib/client/format";
import { navigationForRole } from "@/features/studio/navigation";
import type { useStudioController } from "@/features/studio/useStudioController";

type StudioController = ReturnType<typeof useStudioController>;

export function WorkspaceSidebar({
  controller,
  data,
  onCollapse,
}: {
  controller: StudioController;
  data: NonNullable<StudioController["data"]>;
  onCollapse: () => void;
}) {
  const [moreToolsOpen, setMoreToolsOpen] = useState(false);
  const {
    mode,
    mobileOpen,
    setMobileOpen,
    page,
    navigate,
    activeTrack,
    total,
    gap,
    accountRole,
    logout,
  } = controller;
  const isExternalExam = activeTrack === "est-i" || activeTrack === "act";

  return (
    <aside
              id="workspace-navigation"
              className={`sidebar ${mobileOpen ? "open" : ""}`}
              aria-label="Workspace sidebar"
            >
              <div style={{ display: "flex", alignItems: "center" }}>
                <Brand />
                <button
                  className="sidebar-desktop-close"
                  onClick={onCollapse}
                  aria-label="Hide sidebar"
                  title="Hide sidebar"
                >
                  <PanelLeftClose size={18} />
                </button>
                <button
                  className="sidebar-close"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close menu"
                >
                  ×
                </button>
              </div>
              <div className="role-sidebar-label">
                <span className="role-status-dot" aria-hidden="true"/>
                {accountRole==="admin"?"ADMIN CONTROL CENTER":
                  accountRole==="instructor"?"INSTRUCTOR PORTAL":"SAT STUDENT PORTAL"}
              </div>
              <nav className="nav" aria-label="Main navigation">
                {navigationForRole(accountRole,activeTrack).map((group) => (
                  <div className="nav-group" key={group.label}>
                    {group.label==="MORE TOOLS"
                      ?<button type="button" className="nav-group-label"
                        aria-expanded={moreToolsOpen}
                        onClick={()=>setMoreToolsOpen(value=>!value)}
                        style={{display:"flex",gap:8,alignItems:"center",width:"100%",cursor:"pointer",background:"transparent",border:0}}>
                        {moreToolsOpen?<ChevronDown size={14}/>:<ChevronRight size={14}/>}
                        MORE TOOLS
                      </button>
                      :<div className="nav-group-label">{group.label}</div>}
                    {(group.label!=="MORE TOOLS"||moreToolsOpen)&&group.items.map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        className={`nav-btn ${page === id ? "active" : ""}`}
                        aria-current={page === id ? "page" : undefined}
                        onClick={() => navigate(id)}
                      >
                        <span className="icon"><Icon size={19} /></span>
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </nav>
              <div className="sidebar-bottom">
                {accountRole==="admin" ? <div className="mini-goal">
                  <div className="small">ROLE</div>
                  <strong>Administrator</strong>
                  <div className="small">Accounts and platform operations</div>
                </div> : accountRole==="instructor" ? <div className="mini-goal">
                  <div className="small">ROLE</div>
                  <strong>Instructor</strong>
                  <div className="small">Classes, questions and assessments</div>
                </div> : activeTrack===null ? <div className="mini-goal">
                  <div className="small">YOUR EXAM WORKSPACES</div>
                  <strong>SAT · EST · ACT</strong>
                  <div className="small">Choose a learning path to begin.</div>
                </div> : isExternalExam ? <div className="mini-goal">
                  <div className="small">CURRENT EXAM WORKSPACE</div>
                  <strong>{page==="est-i"?"EST I":"ACT"}</strong>
                  <div className="small">Your timed sections and private results are separate from SAT.</div>
                </div> : <div className="mini-goal">
                  <div className="small">YOUR TARGET SCORE</div>
                  <strong>
                    {fmt(data.target)}{" "}
                    <span style={{ color: "var(--lime)", fontSize: 17 }}>◎</span>
                  </strong>
                  <div className="goalbar">
                    <span
                      style={{
                        width:
                          total === null
                            ? "0%"
                            : `${Math.min(100, (100 * total) / data.target)}%`,
                      }}
                    />
                  </div>
                  <div className="small">
                    {total !== null
                      ? `${fmt(total)} latest score · ${gap} to go`
                      : "Log a test to begin"}
                  </div>
                </div>}
                <div className="user-mini">
                  <div className="avatar">
                    {data.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong>{data.name}</strong>
                    <small>
                      {mode === "demo"
                        ? "Demo workspace"
                        : mode === "cloud"
                          ? accountRole === "admin"
                            ? "Administrator account"
                            : accountRole === "instructor"
                              ? "Instructor account"
                              : "Student account"
                          : "Local workspace"}
                    </small>
                  </div>
                  <button
                    className="text-btn"
                    onClick={logout}
                    aria-label="Sign out"
                    title="Sign out"
                  >
                    <LogOut size={18} />
                  </button>
                </div>
              </div>
            </aside>
  );
}
