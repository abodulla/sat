"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useEffect, useState, type FormEvent } from "react";
import { request, ApiError } from "@/lib/client/api";
import type { TeacherQuestion, TeacherQuestionDraft } from "@/lib/domain/teacher-bank";
import { MATH_CATEGORIES, RW_CATEGORIES } from "@/lib/core";

const fresh = (): TeacherQuestionDraft => ({
  exam: "sat", section: "rw", category: "Craft & Structure",
  difficulty: "Medium", passage: "", prompt: "",
  options: ["", "", "", ""], correct: 0, explanation: "",
  tags: [], status: "draft", rights: "original",
});
type Props = {
  selectedIds: string[];
  onToggle: (id: string) => void;
  onToast: (message: string, error?: boolean) => void;
};
export function TeacherQuestionBank({selectedIds, onToggle, onToast}: Props) {
  const { t: ui } = useInterfaceLanguage();
  const [items, setItems] = useState<TeacherQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editingVersion,setEditingVersion]=useState<number|null>(null);
  const [editConflict,setEditConflict]=useState(false);
  const [draft, setDraft] = useState<TeacherQuestionDraft>(fresh);
  const [search, setSearch] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const patch = (p: Partial<TeacherQuestionDraft>) => setDraft(prev => ({...prev, ...p}));
  useEffect(() => {
    let live = true;
    request<{questions:TeacherQuestion[]}>("/api/question-bank")
      .then(x => { if(live) setItems(x.questions); })
      .catch((error: Error) => {if(live) onToast(error.message, true);})
      .finally(() => {if(live) setLoading(false);});
    return () => {live = false;};
  }, [onToast]);
  const reset = () => {
    setDraft(fresh());setEditing(null);setEditingVersion(null);
    setTagsInput("");setEditConflict(false);setOpen(false);
  };
  const edit = (q: TeacherQuestion) => {
    const {id: _id, createdAt: _created, updatedAt: _updated,
      version: _version, status, ...rest} = q;
    setDraft({...rest, status: status === "archived" ? "draft" : status});
    setTagsInput(q.tags.join(", "));
    setEditing(q.id);setEditingVersion(q.version);setEditConflict(false);setOpen(true);
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if(busy || editConflict || (editing && !editingVersion)) return;
    setBusy(true);
    try {
      const result = await request<{question: TeacherQuestion}>("/api/question-bank","POST",{
        action: editing ? "update" : "create", id:editing ?? undefined,
        ...(editing ? {expectedVersion:editingVersion}:{}),
        ...draft, tags: tagsInput.split(",").map(t=>t.trim()).filter(Boolean),
      });
      setItems(current => editing
        ? current.map(q => q.id === editing ? result.question : q)
        : [...current, result.question]);
      reset();
      onToast(editing ? "Saved question updated." : "Question saved to your private bank.");
    } catch (error) {
      if(error instanceof ApiError && (error.status===409||error.status===428))
        setEditConflict(true);
      onToast((error as Error).message, true);
    } finally {setBusy(false);}
  };
  const reloadLatest=async()=>{
    if(busy || !window.confirm(
      "Reload the latest question bank? This discards unsaved edits here. Copy anything you need first."
    ))return;
    setBusy(true);
    try {
      const response=await request<{questions:TeacherQuestion[]}>("/api/question-bank");
      setItems(response.questions);
      const latest=response.questions.find(q=>q.id===editing);
      if(latest && latest.status!=="archived")edit(latest);
      else reset();
      onToast("Latest question version loaded. Review it before editing again.");
    }catch(error){onToast((error as Error).message,true);}
    finally{setBusy(false);}
  };
  const archive = async (q: TeacherQuestion) => {
    if(!window.confirm("Archive this question? Existing assignments will remain unchanged.")) return;
    setBusy(true);
    try {
      const result = await request<{question: TeacherQuestion}>("/api/question-bank","POST",{
        action:"archive", id:q.id, expectedVersion:q.version,
      });
      setItems(current=>current.map(item=>item.id===q.id?result.question:item));
      if(selectedIds.includes(q.id))onToggle(q.id);
      onToast("Question archived. Existing assignments were not changed.");
    } catch(error){
      onToast((error as Error).message,true);
      if(error instanceof ApiError && (error.status===409||error.status===428)){
        try {
          const latest=await request<{questions:TeacherQuestion[]}>("/api/question-bank");
          setItems(latest.questions);
        }catch { /* Leave the local bank intact if cloud refresh fails. */ }
      }
    } finally {setBusy(false);}
  };
  const visible = items.filter(q => q.exam === "sat" && q.status !== "archived" &&
    (q.prompt+" "+q.category+" "+q.tags.join(" ")).toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="card" aria-label={ui("Teacher reusable question bank")} style={{marginBottom:18}}>
    <div className="card-title"><h3>{ui("My Question Bank")}</h3><span className="tag lime">{items.filter(x=>x.exam==="sat"&&x.status!=="archived").length} {ui("SAT QUESTIONS")}</span></div>
    <p className="muted">{ui("Build and reuse your own original or appropriately licensed questions. Drafts stay private. Published SAT questions can be added to your next assignment; their answers are hidden from students until grading.")}</p>
    <div className="academy-row" style={{gap:12,margin:"12px 0",flexWrap:"wrap"}}>
      <label className="field" style={{flex:"1 1 190px"}}>
        <span>{ui("Find a saved question")}</span>
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder={ui("Search by skill, prompt or tag")}/>
      </label>
      <button className="btn secondary" type="button" onClick={()=>{reset();setOpen(true);}}>
        {ui("Add question")}
      </button>
    </div>
    {loading ? <p className="muted">{ui("Loading your question bank…")}</p> :
      visible.length === 0 ? <p className="muted">{ui("No matching questions yet. Add your first original question.")}</p> :
      <div className="academy-stack">{visible.slice().reverse().map(q=><div className="academy-question" key={q.id}>
        <div className="academy-row"><strong>{q.category}</strong><span className="tag">{q.exam.toUpperCase()} · {q.status} {ui("· v")}{q.version}</span></div>
        <p>{q.prompt}</p>
        <small className="muted">{q.difficulty} · {q.tags.join(", ") || "No tags"}</small>
        <div className="academy-row" style={{gap:8,justifyContent:"flex-start",flexWrap:"wrap",marginTop:10}}>
          <button className="btn ghost small" type="button" disabled={busy} onClick={()=>edit(q)}>{ui("Edit")}</button>
          {q.status==="published" && q.exam==="sat" &&
            <button className="btn secondary small" type="button" onClick={()=>onToggle(q.id)}>
              {selectedIds.includes(q.id)?ui("Remove from next quiz"):ui("Use in next quiz")}
            </button>}
          <button className="btn ghost small" type="button" disabled={busy} onClick={()=>void archive(q)}>{ui("Archive")}</button>
        </div>
      </div>)}</div>}
    {selectedIds.length>0 && <p className="academy-answer good" role="status">
      {selectedIds.length} {ui("saved SAT question(s) selected for the next classroom activity. Set the question count to at least")} {selectedIds.length}{ui(", when publishing the activity.")}
    </p>}
    {open && <form className="academy-compose academy-stack" onSubmit={save} style={{marginTop:18}}>
      <div className="academy-row"><h4>{editing?ui("Edit saved question"):ui("Create saved question")}</h4>
        {editingVersion!==null&&<span className="tag">{ui("Editing version")} {editingVersion}</span>}
        <button className="btn ghost small" type="button" onClick={reset}>{ui("Cancel")}</button></div>
      {editConflict&&<div className="notice" role="alert">
        {ui("This question changed in another tab or device. Your unsaved draft is still here, but it cannot overwrite the newer version.")}
        <button type="button" className="btn secondary small"
          disabled={busy} onClick={()=>void reloadLatest()}>
          {ui("Discard draft and reload latest")}
        </button>
      </div>}
      <div className="academy-form-grid">
        <div className="field"><span>{ui("SAT question bank")}</span><p className="muted">{ui("Create an original SAT Reading & Writing or Math question.")}</p></div>
        <label className="field"><span>{ui("Section")}</span><select value={draft.section} onChange={e=>patch({section:e.target.value as "rw"|"math",category:e.target.value==="rw"?RW_CATEGORIES[0]:MATH_CATEGORIES[0]})}>
          <option value="rw">{ui("Reading & Writing / English")}</option><option value="math">{ui("Math")}</option>
        </select></label>
        <label className="field"><span>{ui("Topic")}</span><select value={draft.category} onChange={e=>patch({category:e.target.value})}>
          {(draft.section==="rw"?RW_CATEGORIES:MATH_CATEGORIES).map(c=><option key={c}>{c}</option>)}
        </select></label>
        <label className="field"><span>{ui("Difficulty")}</span><select value={draft.difficulty} onChange={e=>patch({difficulty:e.target.value as TeacherQuestionDraft["difficulty"]})}>
          <option value="Easy">{ui("Easy")}</option><option value="Medium">{ui("Medium")}</option><option value="Hard">{ui("Hard")}</option>
        </select></label>
      </div>
      <label className="field"><span>{ui("Question prompt")}</span><textarea required minLength={8} maxLength={1800} rows={3} value={draft.prompt} onChange={e=>patch({prompt:e.target.value})}/></label>
      <label className="field"><span>{ui("Optional passage")}</span><textarea maxLength={2500} rows={2} value={draft.passage} onChange={e=>patch({passage:e.target.value})}/></label>
      {draft.options.map((value,i)=><label className="field" key={i}><span>{ui("Answer")} {String.fromCharCode(65+i)}</span>
        <input required maxLength={500} value={value} onChange={e=>patch({options:draft.options.map((x,j)=>i===j?e.target.value:x) as TeacherQuestionDraft["options"]})}/>
      </label>)}
      <div className="academy-form-grid">
        <label className="field"><span>{ui("Correct answer")}</span><select value={draft.correct} onChange={e=>patch({correct:Number(e.target.value)})}>
          {[0,1,2,3].map(x=><option value={x} key={x}>{String.fromCharCode(65+x)}</option>)}
        </select></label>
        <label className="field"><span>{ui("Status")}</span><select value={draft.status} onChange={e=>patch({status:e.target.value as "draft"|"published"})}>
          <option value="draft">{ui("Private draft")}</option><option value="published">{ui("Published for reuse")}</option>
        </select></label>
      </div>
      <label className="field"><span>{ui("Explanation")}</span><textarea required minLength={8} maxLength={1800} rows={2} value={draft.explanation} onChange={e=>patch({explanation:e.target.value})}/></label>
      <label className="field"><span>{ui("Tags (comma separated)")}</span><input maxLength={250} value={tagsInput} onChange={e=>setTagsInput(e.target.value)} placeholder={ui("linear equations, revision")}/></label>
      <label className="field"><span>{ui("Rights declaration")}</span><select value={draft.rights} onChange={e=>patch({rights:e.target.value as "original"|"authorized"})}>
        <option value="original">{ui("I wrote this original question")}</option><option value="authorized">{ui("I have permission to share this material")}</option>
      </select></label>
      <button className="btn primary" type="submit" disabled={busy||editConflict}>
        {busy?ui("Saving…"):editing?ui("Save new version"):ui("Save question")}
      </button>
    </form>}
  </section>;
}
