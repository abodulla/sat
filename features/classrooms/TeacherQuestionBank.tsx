"use client";
import { useContext, useEffect, useRef, useState, type FormEvent } from "react";
import { StudioError, StudioLoading } from "@/components/atoms/StudioStatus";
import { OverviewAI } from "@/features/dashboard/components/Overview";
import { request, ApiError } from "@/lib/client/api";
import type { TeacherQuestion, TeacherQuestionDraft } from "@/lib/domain/teacher-bank";
import { MATH_CATEGORIES, RW_CATEGORIES } from "@/lib/core";
import { satSkills, SAT_SKILLS, type SatSkill } from "@/lib/domain/sat-skills";
import { parseMathResponse } from "@/lib/domain/math-number";
import { DiagramFields, TeacherQuestionDetails } from "./TeacherQuestionDetails";
import { ClassroomQuestionPreview } from "./ClassroomQuestionPreview";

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
  const ai = useContext(OverviewAI);
  const [loadError, setLoadError] = useState("");
  const [version, setVersion] = useState(0);
  const searchField = useRef<HTMLInputElement>(null);
  const editor = useRef<HTMLHeadingElement>(null);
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
  const [collection, setCollection] = useState("");
  const operation = useRef("");
  const patch = (p: Partial<TeacherQuestionDraft>) => setDraft(prev => ({...prev, ...p}));
  useEffect(() => {
    let live = true;
    setLoadError("");
    setLoading(true);
    request<{questions:TeacherQuestion[]}>("/api/question-bank")
      .then(x => { if(live) setItems(x.questions); })
      .catch((error: Error) => {
        if (!live) return;
        setLoadError(error.message || "Try loading the bank again.");
        onToast(error.message, true);
      })
      .finally(() => {if(live) setLoading(false);});
    return () => {live = false;};
  }, [onToast, version]);
  useEffect(() => {
    if (open) editor.current?.focus();
  }, [open, editing]);
  const reset = () => {
    operation.current = "";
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
    if(draft.answerType === "numeric" && parseMathResponse(draft.numericAnswer) === null) {
      onToast("Enter a valid number or fraction up to ±1,000,000.", true);
      return;
    }
    setBusy(true);
    try {
      if(!editing && !operation.current) operation.current = crypto.randomUUID();
      const result = await request<{question: TeacherQuestion}>("/api/question-bank","POST",{
        action: editing ? "update" : "create", id:editing ?? undefined,
        ...(editing ? {expectedVersion:editingVersion}:{operation:operation.current}),
        ...draft, tags: tagsInput.split(",").map(t=>t.trim()).filter(Boolean),
      });
      setItems(current => current.some(q => q.id === result.question.id)
        ? current.map(q => q.id === result.question.id ? result.question : q)
        : [...current, result.question]);
      if(selectedIds.includes(result.question.id) && result.question.status !== "published")
        onToggle(result.question.id);
      setSearch("");
      setCollection("");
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
  const active = items.filter(q => q.exam === "sat" && q.status !== "archived");
  const collections = [...new Set(active.map(q=>q.collection).filter((v):v is string=>!!v))].sort();
  const selectedCollection = collections.includes(collection) ? collection : "";
  const reusable = active.filter(q => selectedCollection && q.collection === selectedCollection &&
    q.status === "published" && !selectedIds.includes(q.id));
  const visible = active.filter(q => (!selectedCollection || selectedCollection === q.collection) &&
    [q.prompt, q.category, q.collection, q.source, SAT_SKILLS.find(s => s.id === q.skill)?.label, ...q.tags]
      .join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  const numeric = draft.answerType === "numeric";
  return <section className="card" aria-label="Teacher reusable question bank" style={{marginBottom:18}}>
    <div className="card-title"><h3>My Question Bank</h3>{(!ai || !(loading || loadError)) && <span className="tag lime">{active.length} SAT QUESTIONS</span>}</div>
    <p className="muted">Build and reuse your own original or appropriately licensed questions. Drafts stay private. Published SAT questions can be added to your next assignment; their answers are hidden from students until grading.</p>
    <div className="academy-row" style={{gap:12,margin:"12px 0",flexWrap:"wrap"}}>
      <label className="field" style={{flex:"1 1 190px"}}>
        <span>Find a saved question</span>
        <input ref={searchField} value={search} onChange={e=>setSearch(e.target.value)} placeholder={ai ? "Skill, prompt or tag" : "Search by skill, prompt or tag"}/>
      </label>
      {collections.length > 0 && <label className="field" style={{flex:"1 1 180px", minWidth:0}}>
        <span>Filter by collection</span>
        <select value={selectedCollection} onChange={e=>setCollection(e.target.value)}>
          <option value="">All collections</option>
          {collections.map(c=><option key={c}>{c}</option>)}
        </select>
      </label>}
      <button className="btn secondary" type="button" disabled={busy || (ai && (loading || !!loadError))} onClick={()=>{reset();setOpen(true);}}>
        Add question
      </button>
    </div>
    {selectedCollection && <div className="academy-stack">
      <p className="muted">Select all published questions in {selectedCollection} for your next classroom activity. Private drafts stay here.</p>
      <button type="button" className="btn secondary small"
        disabled={busy || !reusable.length || !!search.trim() || selectedIds.length + reusable.length > 40}
        onClick={()=>reusable.forEach(q=>onToggle(q.id))}>Use collection in next quiz ({reusable.length})</button>
      {!!search.trim() && <small>Clear search to select the full collection.</small>}
      {selectedIds.length + reusable.length > 40 && <small>Choose individual questions to stay within the 40-question limit.</small>}
    </div>}
    {loading ? (ai ? <StudioLoading>Loading your question bank…</StudioLoading> : <p className="muted">Loading your question bank…</p>) :
      ai && loadError ? <StudioError title="Question bank unavailable" message={loadError} onRetry={()=>setVersion(v=>v+1)} retryLabel="Retry question bank" /> :
      ai && visible.length === 0 && (search.trim() || selectedCollection) ?
        <p className="role-operation-status" role="status">No questions match these filters. <button className="btn ghost small" type="button"
          onClick={()=>{setSearch("");setCollection("");searchField.current?.focus();}}>Clear filters</button></p> :
      ai && active.length === 0 ? <p className="role-operation-status" role="status">Your bank is empty. Add an original question to save a draft or publish it for your next assignment.</p> :
      visible.length === 0 ? <p className="muted">No matching questions yet. Add your first original question.</p> :
      <div className="academy-stack">{visible.slice().reverse().map(q=><div className="academy-question" key={q.id}>
        <div className="academy-row"><strong>{q.category}</strong><span className="tag">{q.exam.toUpperCase()} · {q.status} · v{q.version}</span></div>
        <p>{q.prompt}</p>
        <small className="muted">{[q.difficulty, SAT_SKILLS.find(s=>s.id===q.skill)?.label,
          q.answerType==="numeric" ? "Numeric" : "Multiple choice", q.collection, ...q.tags].filter(Boolean).join(" · ")}</small>
        <TeacherQuestionDetails question={q} key={q.version}/>
        <div className="academy-row" style={{gap:8,justifyContent:"flex-start",flexWrap:"wrap",marginTop:10}}>
          <button className="btn ghost small" type="button" disabled={busy} onClick={()=>edit(q)}>Edit</button>
          {q.status==="published" && q.exam==="sat" &&
            <button className="btn secondary small" type="button" aria-pressed={ai ? selectedIds.includes(q.id) : undefined} onClick={()=>onToggle(q.id)}>
              {selectedIds.includes(q.id)?"Remove from next quiz":"Use in next quiz"}
            </button>}
          <button className="btn ghost small" type="button" disabled={busy} onClick={()=>void archive(q)}>Archive</button>
        </div>
      </div>)}</div>}
    {selectedIds.length>0 && <p className="academy-answer good" role="status">
      {selectedIds.length} saved SAT question(s) selected for the next classroom activity. Set the question count to at least {selectedIds.length}, when publishing the activity.
    </p>}
    {open && <form className="academy-compose academy-stack" onSubmit={save} style={{marginTop:18}}>
      <div className="academy-row"><h4 ref={editor} tabIndex={ai ? -1 : undefined}>{editing?"Edit saved question":"Create saved question"}</h4>
        {editingVersion!==null&&<span className="tag">Editing version {editingVersion}</span>}
        <button className="btn ghost small" type="button" disabled={busy} onClick={reset}>Cancel</button></div>
      {editConflict&&<div className="notice" role="alert">
        This question changed in another tab or device. Your unsaved draft is still here, but it cannot overwrite the newer version.
        <button type="button" className="btn secondary small"
          disabled={busy} onClick={()=>void reloadLatest()}>
          Discard draft and reload latest
        </button>
      </div>}
      <div className="academy-form-grid">
        <div className="field"><span>SAT question bank</span><p className="muted">Create an original SAT Reading & Writing or Math question.</p></div>
        <label className="field"><span>Section</span><select value={draft.section} onChange={e=>patch({
          section:e.target.value as "rw"|"math",category:e.target.value==="rw"?RW_CATEGORIES[0]:MATH_CATEGORIES[0],
          skill:undefined, answerType:undefined, numericAnswer:undefined,
          ...(numeric ? {options:["","","",""], correct:0} : {}),
        })}>
          <option value="rw">Reading & Writing / English</option><option value="math">Math</option>
        </select></label>
        <label className="field"><span>Topic</span><select value={draft.category} onChange={e=>patch({category:e.target.value,skill:undefined})}>
          {(draft.section==="rw"?RW_CATEGORIES:MATH_CATEGORIES).map(c=><option key={c}>{c}</option>)}
        </select></label>
        <label className="field"><span>Difficulty</span><select value={draft.difficulty} onChange={e=>patch({difficulty:e.target.value as TeacherQuestionDraft["difficulty"]})}>
          <option value="Easy">Easy</option><option value="Medium">Medium</option><option value="Hard">Hard</option>
        </select></label>
        <label className="field"><span>SAT skill</span><select required={numeric || !editing}
          value={draft.skill ?? ""} onChange={e=>patch({skill:e.target.value as SatSkill || undefined})}>
          <option value="">Choose a skill</option>
          {satSkills(draft.section, draft.category).map(skill=><option key={skill.id} value={skill.id}>{skill.label}</option>)}
        </select></label>
        <label className="field"><span>Collection name</span>
          <input maxLength={80} value={draft.collection ?? ""} onChange={e=>patch({collection:e.target.value})}
            list="teacher-bank-collections" placeholder="Optional collection"/>
          <datalist id="teacher-bank-collections">{collections.map(c=><option key={c}>{c}</option>)}</datalist>
        </label>
        {draft.section==="math" && <label className="field"><span>Response type</span>
          <select value={numeric ? "numeric" : "choice"} onChange={e=>patch(
            e.target.value==="numeric" ? {answerType:"numeric"} :
              {answerType:undefined,numericAnswer:undefined,...(!draft.options.length ? {options:["","","",""],correct:0} : {})}
          )}>
            <option value="choice">Multiple choice</option>
            <option value="numeric">Numeric response</option>
          </select>
        </label>}
      </div>
      <label className="field"><span>Question prompt</span><textarea required minLength={8} maxLength={1800} rows={3} value={draft.prompt} onChange={e=>patch({prompt:e.target.value})}/></label>
      <label className="field"><span>Optional passage</span><textarea maxLength={2500} rows={2} value={draft.passage} onChange={e=>patch({passage:e.target.value})}/></label>
      <DiagramFields key={editing ?? "new"} value={draft.diagram} onChange={diagram=>patch({diagram})}/>
      {numeric ? <label className="field"><span>Numeric answer key</span>
        <input required maxLength={40} value={draft.numericAnswer ?? ""} onChange={e=>patch({numericAnswer:e.target.value})}
          placeholder="Integer, decimal or fraction"/>
        <small>Equivalent values are accepted within 0.00000001. Use a number up to ±1,000,000.</small>
      </label> : draft.options.map((value,i)=><label className="field" key={i}><span>Answer {String.fromCharCode(65+i)}</span>
        <input required maxLength={500} value={value} onChange={e=>patch({options:draft.options.map((x,j)=>i===j?e.target.value:x) as TeacherQuestionDraft["options"]})}/>
      </label>)}
      <div className="academy-form-grid">
        {!numeric && <label className="field"><span>Correct answer</span><select value={draft.correct} onChange={e=>patch({correct:Number(e.target.value)})}>
          {[0,1,2,3].map(x=><option value={x} key={x}>{String.fromCharCode(65+x)}</option>)}
        </select></label>}
        <label className="field"><span>Status</span><select value={draft.status} onChange={e=>patch({status:e.target.value as "draft"|"published"})}>
          <option value="draft">Private draft</option><option value="published">Published for reuse</option>
        </select></label>
      </div>
      <label className="field"><span>Explanation</span><textarea required minLength={8} maxLength={1800} rows={2} value={draft.explanation} onChange={e=>patch({explanation:e.target.value})}/></label>
      <label className="field"><span>Tags (comma separated)</span><input maxLength={250} value={tagsInput} onChange={e=>setTagsInput(e.target.value)} placeholder="linear equations, revision"/></label>
      <label className="field"><span>Rights declaration</span><select value={draft.rights} onChange={e=>patch({rights:e.target.value as "original"|"authorized"})}>
        <option value="original">I wrote this original question</option><option value="authorized">I have permission to share this material</option>
      </select></label>
      <label className="field"><span>Question source</span>
        <input maxLength={240} required={draft.rights==="authorized"} value={draft.source ?? ""}
          placeholder={draft.rights==="authorized"?"Source and license reference":"Original instructor work"}
          onChange={e=>patch({source:e.target.value})}/>
      </label>
      <details>
        <summary>Preview this draft as a student</summary>
        <ClassroomQuestionPreview q={draft} title="Preview only · responses are not saved"/>
      </details>
      <button className="btn primary" type="submit" disabled={busy||editConflict}>
        {busy?"Saving…":editing?"Save new version":"Save question"}
      </button>
    </form>}
  </section>;
}
