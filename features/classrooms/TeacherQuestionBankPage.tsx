"use client";
import {useState} from "react";
import {LibraryBig} from "lucide-react";
import {TeacherQuestionBank} from "./TeacherQuestionBank";

/** Standalone original SAT item authoring, using existing private bank APIs. */
export function TeacherQuestionBankPage({onToast}:{
  onToast:(message:string,error?:boolean)=>void;
}){
  const [selectedIds,setSelectedIds]=useState<string[]>([]);
  const onToggle=(id:string)=>setSelectedIds(current=>
    current.includes(id)?current.filter(item=>item!==id):[...current,id].slice(0,40));
  return <div className="role-operation-page">
    <header className="role-operation-header">
      <div><span className="role-operation-eyebrow">INSTRUCTOR / DIGITAL SAT</span>
        <h2>Question Bank Builder</h2>
        <p>Create, revise and publish original SAT questions. Changes use real account storage and conflict checks.</p></div>
      <LibraryBig size={30} aria-hidden="true"/>
    </header>
    <TeacherQuestionBank selectedIds={selectedIds} onToggle={onToggle} onToast={onToast}/>
    {selectedIds.length>0&&<p className="role-operation-footnote">
      {selectedIds.length} questions selected. Open an assignment composer in My Classrooms to publish work to students.
    </p>}
  </div>;
}
