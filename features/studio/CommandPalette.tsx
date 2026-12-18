"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import {useLanguage} from "@/features/studio/Language";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import { searchNavigation } from "./navigation";
import type { Page } from "./model";
import type { AccountRole } from "@/lib/roles";
import type { ExamWorkspace } from "./navigation";

/** Global shortcut works only while the authenticated workspace is rendered. */
export function CommandPalette({onNavigate,role,workspace}:{onNavigate:(page:Page)=>void;role:AccountRole|null;workspace:ExamWorkspace|null}) {
  const { t: ui } = useInterfaceLanguage();
  const [open,setOpen]=useState(false);
  const [query,setQuery]=useState("");
  const [selected,setSelected]=useState(0);
  const trigger=useRef<HTMLButtonElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const dialog=useRef<HTMLDivElement>(null);
  const resultsList=useRef<HTMLDivElement>(null);
  const navigated=useRef(false);
  const {language,t}=useLanguage();
  const results=searchNavigation(query,role,workspace).map(item=>({...item,label:t(item.label)}));

  useEffect(()=>{
    const handle=(event:globalThis.KeyboardEvent)=>{
      if (trigger.current?.closest("[inert]")) return;
      if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==="k"){
        const button = trigger.current;
        if (event.defaultPrevented || !button?.getClientRects().length ||
            document.querySelector(":modal")) return;
        event.preventDefault();
        setOpen(wasOpen=>!wasOpen);
      }
      if(event.key==="Escape")setOpen(false);
    };
    window.addEventListener("keydown",handle);
    return()=>window.removeEventListener("keydown",handle);
  },[]);
  useEffect(()=>{
    if (!open) return;
    const returnFocus = trigger.current;
    navigated.current = false;
    setQuery("");
    input.current?.focus();
    setSelected(0);
    return () => {
      if (!navigated.current) returnFocus?.focus();
    };
  },[open]);
  useEffect(() => {
    if (open) resultsList.current?.scrollTo({ top: 0 });
  }, [open, query]);
  function choose(page:Page){
    navigated.current = true;
    setOpen(false);
    setQuery("");
    onNavigate(page);
    requestAnimationFrame(() => {
      document.getElementById("workspace-main-content")?.focus({ preventScroll: true });
    });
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
        aria-label={t("Find a page, Ctrl K")}
        aria-keyshortcuts="Control+K Meta+K"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={()=>setOpen(true)}>
        <Search size={17} aria-hidden="true"/>
        <span>{ui("Find a page")}</span>{" "}
        <kbd aria-hidden="true">Ctrl K</kbd>
      </button>
      {open&&(
        <div className="command-overlay" onMouseDown={event=>{
          if(event.target===event.currentTarget)setOpen(false);
        }}>
          <div {...language} className="command-dialog" ref={dialog} onKeyDown={trapFocus} role="dialog" aria-modal="true"
            aria-label={t("Quick navigation")}>
            <div className="command-search">
              <Search size={20} aria-hidden="true"/>
              <input ref={input} type="search" value={query}
                placeholder={t("Find a page or tool...")}
                aria-label={t("Search SAT Studio pages")}
                aria-controls="command-results"
                aria-describedby="command-selection"
                onChange={event=>{setQuery(event.target.value);setSelected(0);}}
                onKeyDown={keyDown}/>
              <button type="button" className="command-close" onClick={()=>setOpen(false)}
                aria-label={t("Close search")}><X size={18}/></button>
            </div>
            <span id="command-selection" className="command-announcement" role="status">
              {results[selected] ? results[selected].label + ", " + (selected + 1) + " of " + results.length : ui("No matching pages")}
            </span>
            <div className="command-results" id="command-results" ref={resultsList}>
              {results.length===0 ? (
                <div className="command-empty">
                  <strong>{ui("No matching pages")}</strong>
                  <span>{ui("Try Settings or Help & guides.")}</span>
                </div>
              ) : results.map((item,i)=>{
                const Icon=item.icon;
                return <button key={item.id} type="button"
                  className={`command-result ${selected===i?"selected":""}`}
                  onMouseEnter={()=>setSelected(i)}
                  onClick={()=>choose(item.id)}>
                  <span className="command-result-icon"><Icon size={19}/></span>
                  <span>{item.label}</span><ArrowRight size={16} aria-hidden="true"/>
                </button>;
              })}
            </div>
            <span className="studio-sr" role="status" aria-atomic="true">
              {results.length ? `${results[selected]?.label}, ${selected+1} of ${results.length}` : ui("No matching pages")}
            </span>
            <div className="command-foot">
              <span><kbd>↑</kbd> <kbd>↓</kbd> {ui("move")}</span>
              <span><kbd>{ui("Enter")}</kbd> {ui("open")}</span>
              <span><kbd>Esc</kbd> {ui("close")}</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
