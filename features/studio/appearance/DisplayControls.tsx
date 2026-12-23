"use client";
import { displayOptions, type Display } from "@/lib/domain/display";
import type { useWorkspaceTheme } from "@/features/dashboard/hooks/useWorkspaceTheme";
import type { AccountRole } from "@/lib/roles";

type Preferences = ReturnType<typeof useWorkspaceTheme>;
export function DisplayStatus({prefs}:{prefs:Preferences}) {
  if (prefs.conflict) return <aside className="notice" role="alert">
    <strong>Display settings changed in another session.</strong>
    {Object.keys(prefs.display).map(name=>{
      const k = name as keyof Display;
      return prefs.display[k] !== prefs.conflict![k] &&
        <p key={name}>{labels[k]} · Yours {prefs.display[k]} · Saved {prefs.conflict![k]}</p>;
    })}
    <button className="btn secondary" onClick={()=>prefs.resolve?.(false)}>Use saved display</button>
    <button className="btn primary" onClick={()=>prefs.resolve?.(true)}>Keep my changes</button>
  </aside>;
  return prefs.error ? <aside className="notice" role="alert">{prefs.error}{" "}
    <button className="btn secondary" onClick={prefs.retry}>Retry display sync</button>
  </aside> : null;
}
const labels:Record<keyof Display,string> = {
  theme:"Theme",text:"Text size",accent:"Accent theme",sidebar:"Sidebar layout",motion:"Animation intensity",
  speed:"Animation speed",cards:"Card corners",buttons:"Button shape",effects:"Visual effects",shadows:"Card shadows",
  alerts:"Teaching overview notifications"
};
const names: Record<string,string> = {all:"Enrollment and feedback",enrollment:"Enrollment only",feedback:"Feedback only",none:"Off",
  collapsed:"Start collapsed",plain:"Plain surfaces",circles:"Background circles",standard:"Standard",large:"Large",largest:"Extra large"};
export function DisplayControls({prefs,role}:{prefs:Preferences; role:AccountRole}) {
  return <section className="card appearance-settings" aria-label={role==="student"?"Reading preferences":"Workspace appearance"}>
    <h3>{role==="student"?"Reading preferences":"Workspace appearance"}</h3>
    <div className="appearance-settings__controls">
      {(Object.keys(labels) as (keyof Display)[]).filter(k=>role==="student"?k==="text":k!=="alerts"||role==="instructor").map(k=>
        <label key={k}>{labels[k]}
          <select value={prefs.display[k]} onChange={e=>prefs.change({[k]:e.target.value})}>
            {displayOptions[k].map(v=><option key={v} value={v}>{names[v]??v[0].toUpperCase()+v.slice(1)}</option>)}
          </select>
        </label>)}
    </div>
    <p className="muted" role="status">{prefs.busy?"Syncing display…":prefs.error||prefs.conflict?"Display sync needs attention.":"Display synced for this account and role."}</p>
  </section>;
}
