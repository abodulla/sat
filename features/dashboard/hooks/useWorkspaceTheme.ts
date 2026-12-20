"use client";

import { useEffect, useState } from "react";
import { ApiError, request } from "@/lib/client/api";
import { defaultDisplay, validDisplayPatch, type Display } from "@/lib/domain/display";
import { nextWorkspaceTheme, type WorkspaceThemePreference } from "../workspaceTheme";

type Pending = { patch: Partial<Display>; expected: Partial<Display> };
type Sync = { display: Display; error: string; busy: boolean; conflict?: Display };
const initial: Sync = { display: defaultDisplay, error: "", busy: true };

// A queue belongs to one account/role pair. Keep the intended values in this
// tab until acknowledged, including across reloads or a lost HTTP response.
function displayQueue(accountId: string, role: string, publish: (value: Sync) => void) {
  const url = "/api/account/display?role=" + role;
  const storageKey = "sat:display-pending:" + accountId + ":" + role;
  let saved = defaultDisplay, loaded = false, running = false, disposed = false;
  let pending: Pending = { patch: {}, expected: {} };
  let conflict: Display | undefined;
  let temporary = false;
  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
    if (validDisplayPatch(stored?.patch,role) && validDisplayPatch(stored?.expected,role)) pending = stored;
  } catch { temporary = true; }
  const dirty = () => Object.keys(pending.patch).length > 0;
  function persist() {
    try {
      if (dirty()) sessionStorage.setItem(storageKey, JSON.stringify(pending));
      else sessionStorage.removeItem(storageKey);
    } catch { temporary = true; }
  }
  function render(error = "") {
    if (!disposed) publish({ display: {...saved,...pending.patch}, busy:running, conflict,
      error:error || (temporary && dirty() ? "Keep this tab open until display changes sync." : "") });
  }
  async function sync() {
    if (disposed || running || conflict) return;
    running = true;
    render();
    let error = "";
    const options = {accountId, timeoutMs:10000};
    try {
      if (!loaded || !dirty()) {
        saved = await request<Display>(url,"GET",undefined,options);
        loaded = true;
      }
      while (!disposed && dirty()) {
        const sent = {...pending.patch};
        try {
          saved = await request<Display>(url,"PUT",pending,options);
        } catch (e) {
          if (!(e instanceof ApiError && e.status === 409)) throw e;
          conflict = await request<Display>(url,"GET",undefined,options);
          break;
        }
        if (disposed) return;
        for (const key of Object.keys(sent) as (keyof Display)[]) {
          if (pending.patch[key] === sent[key]) {
            delete pending.patch[key];
            delete pending.expected[key];
          } else Object.assign(pending.expected,{[key]:saved[key]});
        }
        persist();
      }
    } catch {
      error = dirty() ? "Display changes are pending. Reconnect or retry." : "Display settings unavailable. Retry to sync.";
    } finally {
      running = false;
      render(error);
    }
  }
  return {
    sync,
    change(patch: Partial<Display>) {
      if (disposed || !validDisplayPatch(patch,role)) return;
      for (const k of Object.keys(patch) as (keyof Display)[])
        if (!(k in pending.expected)) Object.assign(pending.expected,{[k]:saved[k]});
      Object.assign(pending.patch,patch);
      persist();
      render();
      void sync();
    },
    resolve(keep: boolean) {
      if (!conflict) return;
      saved = conflict;
      conflict = undefined;
      if (!keep) pending.patch = {};
      pending.expected = Object.fromEntries((Object.keys(pending.patch) as (keyof Display)[]).map(k=>[k,saved[k]]));
      persist();
      void sync();
    },
    dispose(){ disposed = true; }
  };
}
export function useWorkspaceTheme(accountId: string | null, role: string | null) {
  const [systemDark, setSystemDark] = useState(false);
  const [state,setState] = useState<{key:string; value:Sync; queue:ReturnType<typeof displayQueue>}>();
  const key = accountId + ":" + role;
  useEffect(()=>{
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(media.matches);
    update();
    media.addEventListener("change",update);
    return ()=>media.removeEventListener("change",update);
  },[]);
  useEffect(()=>{
    if (!accountId || !role) {setState(undefined); return;}
    const queue = displayQueue(accountId,role,value=>setState({key,value,queue}));
    const refresh = () => { if (!document.hidden) void queue.sync(); };
    void queue.sync();
    window.addEventListener("online",refresh);
    window.addEventListener("focus",refresh);
    return ()=>{
      queue.dispose();
      window.removeEventListener("online",refresh);
      window.removeEventListener("focus",refresh);
    };
  },[key,accountId,role]);
  const current = state?.key === key ? state : undefined;
  const {display,busy,error,conflict} = current?.value ?? initial;
  const preference = display.theme;
  const theme = preference === "system" ? (systemDark ? "dark" : "light") : preference;
  const change = (patch:Partial<Display>) => current?.queue.change(patch);
  const selectTheme = (theme:WorkspaceThemePreference)=>change({theme});
  return { display, theme, preference, selectTheme, toggleTheme:()=>selectTheme(nextWorkspaceTheme(theme)),
    change, busy, error, conflict, retry:current?.queue.sync, resolve:current?.queue.resolve };
}
