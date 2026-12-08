"use client";
import {useEffect,useState} from "react";

type RangeValue={start:number;end:number};
type HighlightMap=Record<string,RangeValue[]>;

/** Temporary module-local annotations never change graded answers. */
export function useExamAnnotations(moduleKey:string|null){
  const [eliminator,setEliminator]=useState(false);
  const [eliminated,setEliminated]=useState<Record<string,number[]>>({});
  const [highlights,setHighlights]=useState<HighlightMap>({});
  const [notes,setNotes]=useState<Record<string,string>>({});
  const [notesOpen,setNotesOpen]=useState(false);
  const [lineReader,setLineReader]=useState(false);
  const [guidePosition,setGuidePosition]=useState(45);
  const [message,setMessage]=useState("");
  useEffect(()=>{
    setEliminator(false);setEliminated({});setHighlights({});setNotes({});
    setNotesOpen(false);setLineReader(false);setGuidePosition(45);setMessage("");
  },[moduleKey]);
  function toggleEliminated(id:string,index:number){
    setEliminated(previous=>{
      const values=previous[id]??[];
      return {...previous,[id]:values.includes(index)?values.filter(value=>value!==index):[...values,index]};
    });
  }
  function highlightSelection(questionId:string){
    const selection=window.getSelection();
    if(!selection||selection.rangeCount!==1||selection.isCollapsed){setMessage("Select question text first.");return;}
    const range=selection.getRangeAt(0);
    const root=(node:Node)=> (node.nodeType===Node.ELEMENT_NODE?node as Element:node.parentElement)?.closest<HTMLElement>("[data-exam-highlight-id]");
    const start=root(range.startContainer),end=root(range.endContainer);
    const id=start?.dataset.examHighlightId;
    if(!start||start!==end||!id||!id.startsWith(questionId+":")){setMessage("Select text within one passage, question, or answer choice.");return;}
    const prefix=document.createRange();
    prefix.selectNodeContents(start);
    prefix.setEnd(range.startContainer,range.startOffset);
    const from=prefix.toString().length;
    const to=from+range.toString().length;
    setHighlights(previous=>{
      const sorted=[...(previous[id]??[]),{start:from,end:to}].sort((a,b)=>a.start-b.start);
      const merged:RangeValue[]=[];
      for(const item of sorted){
        const last=merged.at(-1);
        if(last&&item.start<=last.end)last.end=Math.max(last.end,item.end);
        else merged.push({...item});
      }
      return {...previous,[id]:merged};
    });
    selection.removeAllRanges();
    setMessage("");
  }
  function clearHighlights(id:string){
    setHighlights(previous=>Object.fromEntries(Object.entries(previous).filter(([key])=>!key.startsWith(id+":"))));
    setMessage("");
  }
  return {eliminator,setEliminator,eliminated,toggleEliminated,highlights,highlightSelection,clearHighlights,
    hasHighlights:(id:string)=>Object.keys(highlights).some(key=>key.startsWith(id+":")),
    notes,setNotes,notesOpen,setNotesOpen,lineReader,setLineReader,guidePosition,setGuidePosition,message};
}
export function HighlightedExamText({text,id,ranges}:{text:string;id:string;ranges:HighlightMap}){
  const pieces=[];
  let position=0;
  for(const range of ranges[id]??[]){
    if(range.start>position)pieces.push(<span key={"text-"+position}>{text.slice(position,range.start)}</span>);
    pieces.push(<mark key={"mark-"+range.start}>{text.slice(range.start,range.end)}</mark>);
    position=range.end;
  }
  if(position<text.length)pieces.push(<span key={"text-"+position}>{text.slice(position)}</span>);
  return <span data-exam-highlight-id={id}>{pieces}</span>;
}
