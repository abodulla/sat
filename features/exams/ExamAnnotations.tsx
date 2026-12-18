"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import {useEffect,useState,type MouseEvent,type ReactNode} from "react";
import {Highlighter,NotebookPen,X} from "lucide-react";

type RangeValue={start:number;end:number};
type HighlightMap=Record<string,RangeValue[]>;
type SelectionTarget=RangeValue&{id:string;quote:string;x:number;top:number;bottom:number};
type ExamNote=RangeValue&{id:string;quote:string;text:string};
type NoteMap=Record<string,ExamNote>;
const keyFor=(target:RangeValue&{id:string})=>target.id+":"+target.start+":"+target.end;
const overlaps=(a:RangeValue,b:RangeValue)=>a.start<b.end&&b.start<a.end;
function textRoot(node:Node){
  return (node.nodeType===Node.ELEMENT_NODE?node as Element:node.parentElement)?.closest<HTMLElement>("[data-exam-highlight-id]");
}
function readSelection(questionId:string):SelectionTarget|null{
  const selection=window.getSelection();
  if(!selection||selection.rangeCount!==1||selection.isCollapsed)return null;
  const range=selection.getRangeAt(0);
  const root=textRoot(range.startContainer),end=textRoot(range.endContainer);
  const id=root?.dataset.examHighlightId;
  if(!root||root!==end||!id||!id.startsWith(questionId+":"))return null;
  const quote=range.toString();
  if(!quote.trim())return null;
  const prefix=document.createRange();
  prefix.selectNodeContents(root);
  prefix.setEnd(range.startContainer,range.startOffset);
  const start=prefix.toString().length;
  const rect=range.getBoundingClientRect();
  if(!rect.height||rect.bottom<0||rect.top>window.innerHeight)return null;
  return {id,start,end:start+quote.length,quote,x:rect.left+rect.width/2,top:rect.top,bottom:rect.bottom};
}
function popoverPosition(target:SelectionTarget,width:number,height:number){
  const w=Math.min(width,window.innerWidth-16);
  const top=target.top>=height+12?target.top-height-8:target.bottom+8;
  return {left:Math.max(8,Math.min(target.x-w/2,window.innerWidth-w-8)),
    top:Math.max(8,Math.min(top,window.innerHeight-height-8)),width:w};
}

/** Annotations are temporary, module-local, and never modify graded answers. */
export function useExamAnnotations(moduleKey:string|null,questionId:string,enabled:boolean){
  const [eliminator,setEliminator]=useState(false);
  const [eliminated,setEliminated]=useState<Record<string,number[]>>({});
  const [highlights,setHighlights]=useState<HighlightMap>({});
  const [notes,setNotes]=useState<NoteMap>({});
  const [selection,setSelection]=useState<SelectionTarget|null>(null);
  const [editor,setEditor]=useState<{target:SelectionTarget;key:string}|null>(null);
  const [draft,setDraft]=useState("");
  const [lineReader,setLineReader]=useState(false);
  const [guidePosition,setGuidePosition]=useState(45);
  useEffect(()=>{
    setEliminator(false);setEliminated({});setHighlights({});setNotes({});
    setSelection(null);setEditor(null);setDraft("");setLineReader(false);setGuidePosition(45);
  },[moduleKey]);
  useEffect(()=>{setSelection(null);setEditor(null);setDraft("");},[questionId,enabled]);
  useEffect(()=>{
    if(!enabled||editor)return;
    let frame=0,dragging=false;
    const inTools=(target:EventTarget|null)=>target instanceof Element&&Boolean(target.closest("[data-exam-selection-tools]"));
    const update=()=>{
      if(dragging)return;
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        if(inTools(document.activeElement))return;
        setSelection(readSelection(questionId));
      });
    };
    const down=(event:PointerEvent)=>{
      if(inTools(event.target))return;
      dragging=true;
      setSelection(null);
    };
    const up=(event:PointerEvent)=>{dragging=false;if(!inTools(event.target))update();};
    const cancel=()=>{dragging=false;update();};
    const scroll=(event:Event)=>{if(!inTools(event.target))update();};
    document.addEventListener("selectionchange",update);
    document.addEventListener("pointerdown",down);
    document.addEventListener("pointerup",up);
    document.addEventListener("pointercancel",cancel);
    document.addEventListener("keyup",update);
    window.addEventListener("resize",update);
    window.addEventListener("scroll",scroll,true);
    return ()=>{
      cancelAnimationFrame(frame);
      document.removeEventListener("selectionchange",update);
      document.removeEventListener("pointerdown",down);
      document.removeEventListener("pointerup",up);
      document.removeEventListener("pointercancel",cancel);
      document.removeEventListener("keyup",update);
      window.removeEventListener("resize",update);
      window.removeEventListener("scroll",scroll,true);
    };
  },[enabled,questionId,editor]);
  useEffect(()=>{
    if(!selection&&!editor)return;
    const escape=(event:KeyboardEvent)=>{
      if(event.key==="Escape"){setSelection(null);setEditor(null);window.getSelection()?.removeAllRanges();}
    };
    document.addEventListener("keydown",escape);
    return ()=>document.removeEventListener("keydown",escape);
  },[selection,editor]);
  function toggleEliminated(id:string,index:number){
    setEliminated(previous=>{
      const values=previous[id]??[];
      return {...previous,[id]:values.includes(index)?values.filter(value=>value!==index):[...values,index]};
    });
  }
  const isHighlighted=Boolean(selection&&(highlights[selection.id]??[]).some(item=>item.start<=selection.start&&item.end>=selection.end));
  const selectedNoteKey=selection?Object.keys(notes).find(key=>notes[key].id===selection.id&&overlaps(notes[key],selection)):undefined;
  function toggleHighlight(){
    if(!selection)return;
    const {id,start,end}=selection;
    setHighlights(previous=>{
      const existing=previous[id]??[];
      if(existing.some(item=>item.start<=start&&item.end>=end)){
        const next=existing.flatMap(item=>overlaps(item,selection)
          ?[...(item.start<start?[{start:item.start,end:start}]:[]),...(item.end>end?[{start:end,end:item.end}]:[])]
          :[item]);
        return {...previous,[id]:next};
      }
      const sorted=[...existing,{start,end}].sort((a,b)=>a.start-b.start);
      const merged:RangeValue[]=[];
      for(const item of sorted){
        const last=merged.at(-1);
        if(last&&item.start<=last.end)last.end=Math.max(last.end,item.end);
        else merged.push({...item});
      }
      return {...previous,[id]:merged};
    });
    window.getSelection()?.removeAllRanges();setSelection(null);
  }
  function beginNote(target:SelectionTarget,existingKey?:string){
    const key=existingKey??keyFor(target),saved=notes[key];
    setEditor({key,target:saved?{...target,id:saved.id,start:saved.start,end:saved.end,quote:saved.quote}:target});
    setDraft(saved?.text??"");
    setSelection(null);window.getSelection()?.removeAllRanges();
  }
  function openSelectedNote(){if(selection)beginNote(selection,selectedNoteKey);}
  function onNoteAnchorClick(event:MouseEvent<HTMLElement>){
    if(!enabled||!(event.target instanceof Element)||readSelection(questionId))return;
    const anchor=event.target.closest<HTMLElement>("[data-exam-note-key]");
    const key=anchor?.dataset.examNoteKey;
    if(!anchor||!key||!notes[key])return;
    event.preventDefault();event.stopPropagation();
    const rect=anchor.getBoundingClientRect();
    beginNote({...notes[key],x:rect.left+rect.width/2,top:rect.top,bottom:rect.bottom},key);
  }
  function saveNote(){
    if(!editor||!draft.trim())return;
    const {id,start,end,quote}=editor.target;
    setNotes(previous=>({...previous,[editor.key]:{id,start,end,quote,text:draft.trim()}}));
    setEditor(null);
  }
  function deleteNote(){
    if(!editor)return;
    setNotes(previous=>Object.fromEntries(Object.entries(previous).filter(([key])=>key!==editor.key)));
    setEditor(null);
  }
  return {eliminator,setEliminator,eliminated,toggleEliminated,highlights,notes,
    selection,editor,draft,setDraft,isHighlighted,selectedNoteKey,toggleHighlight,openSelectedNote,onNoteAnchorClick,saveNote,deleteNote,
    closeEditor:()=>setEditor(null),hasTextSelection:()=>Boolean(readSelection(questionId)),
    lineReader,setLineReader,guidePosition,setGuidePosition,enabled};
}
export function ExamSelectionTools({annotations:a}:{annotations:ReturnType<typeof useExamAnnotations>}){
  const { t: ui } = useInterfaceLanguage();
  if(!a.enabled)return null;
  if(a.editor)return <div className="exam-selection-note" data-exam-selection-tools="" role="group" aria-label={ui("Selected text note")}
    style={popoverPosition(a.editor.target,340,258)}>
    <div className="exam-selection-note__heading"><strong>{a.notes[a.editor.key]?ui("Edit note"):ui("Add note")}</strong>
      <button type="button" aria-label={ui("Close note")} onClick={a.closeEditor}><X size={16} aria-hidden="true"/></button>
    </div>
    <blockquote>{a.editor.target.quote}</blockquote>
    <textarea aria-label={ui("Note text")} autoFocus value={a.draft} maxLength={2000} rows={3} onChange={event=>a.setDraft(event.target.value)} placeholder={ui("Write a note…")}/>
    <div className="exam-selection-note__actions">
      {a.notes[a.editor.key]&&<button type="button" onClick={a.deleteNote}>{ui("Delete note")}</button>}
      <button type="button" onClick={a.closeEditor}>{ui("Cancel")}</button>
      <button type="button" className="exam-note-save" disabled={!a.draft.trim()} onClick={a.saveNote}>{ui("Save note")}</button>
    </div>
  </div>;
  if(!a.selection)return null;
  return <div className="exam-selection-menu" role="group" aria-label={ui("Selected text actions")} data-exam-selection-tools=""
    style={popoverPosition(a.selection,262,44)} onMouseDown={event=>event.preventDefault()}>
    <button type="button" onClick={a.toggleHighlight}><Highlighter size={16} aria-hidden="true"/>{a.isHighlighted?ui("Remove highlight"):ui("Highlight")}</button>
    <button type="button" onClick={a.openSelectedNote}><NotebookPen size={16} aria-hidden="true"/>{a.selectedNoteKey?ui("Edit note"):ui("Add note")}</button>
  </div>;
}
export function HighlightedExamText({text,id,ranges,notes}:{text:string;id:string;ranges:HighlightMap;notes:NoteMap}){
  const marks=ranges[id]??[];
  const anchors=Object.entries(notes).filter(([,note])=>note.id===id);
  const bounds=new Set<number>([0,text.length]);
  for(const range of [...marks,...anchors.map(([,note])=>note)]){
    bounds.add(Math.max(0,Math.min(text.length,range.start)));
    bounds.add(Math.max(0,Math.min(text.length,range.end)));
  }
  const offsets=[...bounds].sort((a,b)=>a-b),pieces:ReactNode[]=[];
  for(let i=0;i<offsets.length-1;i++){
    const start=offsets[i],end=offsets[i+1],value=text.slice(start,end);
    const marked=marks.some(range=>overlaps(range,{start,end}));
    const note=anchors.find(([,range])=>overlaps(range,{start,end}));
    const contents=marked?<mark>{value}</mark>:value;
    pieces.push(<span key={start} data-exam-note-key={note?.[0]} className={note?"exam-note-anchor":undefined}
      title={note?"Note: "+note[1].text:undefined}>{contents}</span>);
  }
  return <span data-exam-highlight-id={id}>{pieces}</span>;
}
