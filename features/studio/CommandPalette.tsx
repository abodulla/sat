"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import { searchNavigation } from "./navigation";
import type { Page } from "./model";
import type { AccountRole } from "@/lib/roles";
import type { ExamWorkspace } from "./navigation";

/** Global shortcut works only while the authenticated workspace is rendered. */
export function CommandPalette({onNavigate,role,workspace}:{onNavigate:(page:Page)=>void;role:AccountRole|null;workspace:ExamWorkspace|null}) {
  const [open,setOpen]=useState(false);
  const [query,setQuery]=useState("");
  // Focus describes the initial result. Reserve live speech for changes.
  const [selection,setSelected]=useState<number | null>(null);
  const selected = selection ?? 0;
  const trigger=useRef<HTMLButtonElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const dialog=useRef<HTMLDivElement>(null);
  const resultsList=useRef<HTMLDivElement>(null);
  const navigating=useRef(false);

  // The shell also renders on timer ticks and draft changes. Only search
  // when the dialog is open and its query or available destinations change.
  const pages = useMemo(
    () => open ? searchNavigation("", role, workspace) : [],
    [open, role, workspace],
  );
  const results = useMemo(
    () => open && query ? searchNavigation(query, role, workspace) : pages,
    [open, query, role, workspace, pages],
  );

  function resetSearch() {
    setQuery("");
    setSelected(null);
  }

  useEffect(()=>{
    const handle=(event:globalThis.KeyboardEvent)=>{
      if (trigger.current?.closest('[inert], [data-exam-session="active"]')) return;
      if (event.isComposing || event.defaultPrevented) return;
      if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==="k"){
        const button = trigger.current;
        if (event.defaultPrevented || !button?.getClientRects().length ||
            document.querySelector(":modal")) return;
        event.preventDefault();
        if (event.repeat) return;
        resetSearch();
        setOpen(wasOpen=>!wasOpen);
      }
      if(event.key==="Escape")setOpen(false);
    };
    window.addEventListener("keydown",handle);
    return()=>window.removeEventListener("keydown",handle);
  },[]);
  useLayoutEffect(()=>{
    if (!open) return;
    const returnFocus = trigger.current;
    input.current?.focus();
    return () => {
      // Both shells use openDestination to focus the page after navigation.
      if (!navigating.current) returnFocus?.focus({ preventScroll: true });
      navigating.current = false;
    };
  },[open]);
  useEffect(() => {
    if (open) resultsList.current?.scrollTo({ top: 0 });
  }, [open, query]);
  function choose(page:Page){
    navigating.current = true;
    setOpen(false);
    setQuery("");
    onNavigate(page);
  }
  function trapFocus(event:KeyboardEvent<HTMLDivElement>){
    if(event.key!=="Tab")return;
    const elements=dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled])');
    if(!elements?.length)return;
    const first=elements[0];
    const last=elements[elements.length-1];
    if(event.shiftKey&&document.activeElement===first){
      event.preventDefault();last.focus();
    }else if(!event.shiftKey&&document.activeElement===last){
      event.preventDefault();first.focus();
    }
  }
  function keyDown(event:KeyboardEvent<HTMLInputElement>){
    if (event.nativeEvent.isComposing) return;
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && results.length) {
      event.preventDefault();
      const next = event.key === "ArrowDown"
        ? Math.min(selected + 1, results.length - 1)
        : Math.max(0, selected - 1);
      setSelected(next);
      resultsList.current?.children.item(next)?.scrollIntoView({ block: "nearest" });
    }
    if(event.key==="Enter"&&results[selected]){
      event.preventDefault();
      choose(results[selected].id);
    }
  }
  return (
    <>
      <button type="button" className="command-trigger" ref={trigger}
        aria-label="Find a page, Ctrl K"
        aria-keyshortcuts="Control+K Meta+K"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={()=>{resetSearch();setOpen(true);}}>
        <Search size={17} aria-hidden="true"/>
        <span>Find a page</span>{" "}
        <kbd aria-hidden="true">Ctrl K</kbd>
      </button>
      {open&&(
        <div className="command-overlay" onMouseDown={event=>{
          if(event.target===event.currentTarget)setOpen(false);
        }}>
          <div className="command-dialog" ref={dialog} onKeyDown={trapFocus} role="dialog" aria-modal="true"
            aria-label="Quick navigation">
            <div className="command-search">
              <Search size={20} aria-hidden="true"/>
              <input ref={input} type="search" value={query}
                placeholder="Find a page or tool..."
                aria-label="Search SAT Studio pages"
                aria-controls="command-results"
                aria-describedby="command-instructions"
                onChange={event=>{setQuery(event.target.value);setSelected(0);}}
                onKeyDown={keyDown}/>
              <button type="button" className="command-close" onClick={()=>setOpen(false)}
                aria-label="Close search"><X size={18}/></button>
            </div>
            <span id="command-instructions" hidden>
              {pages.length > 0 && `The full list starts with ${pages[0].label}. `}
              Use Up and Down to choose a page, Enter to open it, or Escape to close search.
            </span>
            <span id="command-selection" className="command-announcement" role="status" aria-atomic="true">
              {selection !== null && (results[selected]
                ? results[selected].label + ", " + (selected + 1) + " of " + results.length
                : "No matching pages")}
            </span>
            <div className="command-results" id="command-results" ref={resultsList}>
              {results.length===0 ? (
                <div className="command-empty">
                  <strong>No matching pages</strong>
                  <span>Try a shorter page name or look up a task in Help.</span>
                  <div className="command-retry">
                    <button type="button" onClick={() => {
                      resetSearch();
                      input.current?.focus();
                    }}>Show all pages</button>
                    <button type="button" onClick={() => choose("help")}>Help &amp; guides</button>
                  </div>
                </div>
              ) : results.map((item,i)=>{
                const Icon=item.icon;
                return <button key={item.id} type="button"
                  className={`command-result ${selected===i?"selected":""}`}
                  onFocus={()=>setSelected(i)}
                  onClick={()=>choose(item.id)}>
                  <span className="command-result-icon"><Icon size={19}/></span>
                  <span>{item.label}</span><ArrowRight size={16} aria-hidden="true"/>
                </button>;
              })}
            </div>
            <div className="command-foot" aria-hidden="true">
              <span><kbd>↑</kbd> <kbd>↓</kbd> move</span>
              <span><kbd>Enter</kbd> open</span>
              <span><kbd>Esc</kbd> close</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
