"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight, BookOpen, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock3,
  GraduationCap, Layers, Plus, RotateCcw, Search, Sparkles, Trash2, X,
} from "lucide-react";
import { useContentExclusions } from "@/features/admin/useContentExclusions";
import { useLearningFeature } from "../studio/useLearningFeature";
import type { Data } from "@/lib/domain/types";
import {
  MAX_VOCABULARY_CARDS, addStarterVocabulary, createVocabularyCard, addVocabularyCard, validateVocabularySize,
  dueVocabularyCards, reviewVocabularyCard, todayVocabularyKey,
  type ReviewRating, type VocabularyCard,
} from "@/lib/domain/vocabulary";

type Props = {
  data: Data;
  onChange: (update: (previous: Data) => Data) => void;
  onToast: (message: string, error?: boolean) => void;
};
type ReviewFilter = "due" | "all";
type RoundRating = {id:string;rating:ReviewRating};

const RATINGS = [
  {id:"again",label:"Again",detail:"Forgot it"},
  {id:"hard",label:"Hard",detail:"Needed effort"},
  {id:"good",label:"Good",detail:"Remembered"},
  {id:"easy",label:"Easy",detail:"Instant recall"},
] as const;

function nextInterval(card:VocabularyCard,rating:ReviewRating,today:string){
  const next=reviewVocabularyCard(card,rating,today).dueOn;
  const days=Math.round((Date.parse(next+"T00:00:00Z")-Date.parse(today+"T00:00:00Z"))/86400000);
  return days===0?"Today":days===1?"1 day":days+" days";
}
function dateLabel(day:string){
  return new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"}).format(new Date(day+"T00:00:00Z"));
}

function DeckInput({cards,current}:{cards:VocabularyCard[];current?:string}){
  return <label>Deck name (optional)
    <input name="deck" defaultValue={current} list="vocabulary-decks" maxLength={50} placeholder="e.g. Evidence and claims"/>
    <datalist id="vocabulary-decks">{[...new Set(cards.map(card=>card.deck).filter(Boolean))].map(name=><option key={name}>{name}</option>)}</datalist>
  </label>;
}

export function ContextCard({accountId,example,data,onToast,onChange}:Props & {accountId:string|null;example:string}){
  const [open,setOpen]=useState(false);
  const [error,setError]=useState("");
  const [saved,setSaved]=useState("");
  const access=useLearningFeature(open?accountId:null, "study.vocabulary");
  const words=[...new Set(example.match(/[A-Za-z][A-Za-z’-]*/g))];
  function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const fields=new FormData(event.currentTarget);
    try{
      const card=createVocabularyCard(String(fields.get("word")),String(fields.get("meaning")),String(fields.get("context")),
        crypto.randomUUID(),todayVocabularyKey(),"custom",String(fields.get("deck")));
      const vocabulary=addVocabularyCard(data.vocabulary??[],card);
      onChange(previous=>({...previous,vocabulary}));
      setError("");setSaved(card.term);setOpen(false);
      onToast("Vocabulary card added. Account save pending.");
    }catch(e){setError((e as Error).message);}
  }
  return <section className="student-vocabulary">
    <button type="button" className="btn secondary small" aria-expanded={open} onClick={()=>setOpen(!open)}>Save a word in context</button>
    {saved&&!open&&<p role="status">Added “{saved}” to Vocabulary.</p>}
    {open&&(accountId&&!access.result?access.status:
      <form onSubmit={save} className="student-vocab__form">
        <label>Word from this example
          <input required name="word" list="example-words" maxLength={70} placeholder="Choose or type a word"/>
          <datalist id="example-words">{words.map(word=><option key={word}>{word}</option>)}</datalist>
        </label>
        <label>Meaning in this context<textarea required name="meaning" maxLength={350} rows={2}/></label>
        <label>Example sentence<textarea required name="context" defaultValue={example.slice(0,300)} maxLength={300} rows={3}/></label>
        <DeckInput cards={data.vocabulary??[]}/>
        {error&&<p role="alert">{error}</p>}
        <button className="btn primary" type="submit">Save vocabulary card</button>
      </form>)}
  </section>;
}

export function VocabularyPanel({accountId,...props}:Props & {accountId:string|null}){
  const access=useLearningFeature(accountId, "study.vocabulary");
  const {blocked,error,loading,reload}=useContentExclusions();
  if(accountId && !access.result) return access.status;
  if(error)return <section className="card"><h2>SAT Vocabulary</h2><p role="alert">{error}</p><button className="btn secondary" onClick={reload}>Retry</button></section>;
  if(loading)return <section className="card" aria-busy="true"><h2>SAT Vocabulary</h2><p role="status">Loading available cards…</p></section>;
  // Preserve unsynced local edits while the workspace write queue drains.
  const cards = props.data.vocabulary ?? [];
  const matches = access.result && JSON.stringify(access.result.cards) === JSON.stringify(cards);
  return <VocabularyCollection {...props} blocked={blocked} serverDue={matches ? access.result?.due : undefined} />;
}

function VocabularyCollection({data,onChange,onToast,serverDue,blocked}:Props & {serverDue?:VocabularyCard[];blocked:ReadonlySet<string>}){
  const [mode,setMode]=useState<"review"|"collection">("review");
  const [view,setView]=useState<ReviewFilter>("due");
  const [query,setQuery]=useState("");
  const [activeId,setActiveId]=useState<string|null>(null);
  const [flippedId,setFlippedId]=useState<string|null>(null);
  const [rated,setRated]=useState<RoundRating[]>([]);
  const [formOpen,setFormOpen]=useState(false);
  const [term,setTerm]=useState("");
  const [definition,setDefinition]=useState("");
  const [example,setExample]=useState("");
  const [formError,setFormError]=useState("");
  const dialog=useRef<HTMLDialogElement>(null);
  const openFormButton=useRef<HTMLButtonElement>(null);
  const flashcard=useRef<HTMLButtonElement>(null);
  const roundHeading=useRef<HTMLHeadingElement>(null);
  const focusReview=useRef(false);
  const allCards=data.vocabulary??[];
  const allowed=(card:VocabularyCard)=>card.source!=="starter"||!blocked.has("vocabulary:"+card.term.toLowerCase());
  const cards=allCards.filter(allowed);
  const decks=[...new Set(cards.map(card=>card.deck).filter((deck):deck is string=>Boolean(deck)))].sort();
  const [deck,setDeck]=useState("");
  const currentDeck=decks.includes(deck)?deck:"";
  const today=todayVocabularyKey();
  const due=serverDue && today===new Date().toISOString().slice(0,10) ? serverDue.filter(allowed) : dueVocabularyCards(cards,today);
  const reviewed=cards.filter(card=>card.reviews>0).length;
  const reviewedToday=cards.filter(card=>card.lastReviewedAt===today).length;
  const starterRemaining=addStarterVocabulary(allCards,today,blocked).length-allCards.length;
  const search=query.trim().toLocaleLowerCase("en-US");
  const visible=(view==="due"?due:[...cards].sort((a,b)=>a.term.localeCompare(b.term, "en-US")))
    .filter(card=>!currentDeck||card.deck===currentDeck)
    .filter(card=>!search||[card.term,card.definition,card.example,card.deck??""].some(part=>part.toLocaleLowerCase("en-US").includes(search)));
  const ratedIds=new Set(rated.map(item=>item.id));
  const pending=visible.filter(card=>!ratedIds.has(card.id));
  const active=pending.find(card=>card.id===activeId)??pending[0];
  const flipped=Boolean(active&&flippedId===active.id);
  const activeIndex=active?pending.findIndex(card=>card.id===active.id):-1;
  const roundTotal=rated.length+pending.length;
  const recalled=rated.filter(item=>item.rating!=="again").length;

  useEffect(()=>{
    const node=dialog.current;
    if(!node)return;
    if(formOpen&&!node.open)node.showModal();
    if(!formOpen&&node.open)node.close();
  },[formOpen]);

  useEffect(()=>{
    if(!focusReview.current)return;
    focusReview.current=false;
    (flashcard.current??roundHeading.current)?.focus();
  },[active?.id,flipped,mode]);

  function resetRound(id:string|null=null){
    setRated([]);setActiveId(id);setFlippedId(null);
  }
  function chooseView(next:ReviewFilter){
    if(next===view)return;
    setView(next);resetRound();
  }
  function changeQuery(next:string){
    setQuery(next);resetRound();
  }
  function createDeck(){
    try{
      const added=addStarterVocabulary(allCards,today,blocked).length-allCards.length;
      if(!added){onToast("All available starter words are already in your collection.");return;}
      const vocabulary=addStarterVocabulary(allCards,today,blocked);
      validateVocabularySize(vocabulary);
      onChange(previous=>({...previous,vocabulary}));
      setDeck("");
      setMode("review");setView("due");setQuery("");resetRound();
      onToast(`Added ${added} SAT vocabulary cards. Account save pending.`);
    }catch(error){onToast((error as Error).message,true);}
  }
  function submitCard(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    try{
      if(allCards.length>=MAX_VOCABULARY_CARDS)throw Error(`The collection is full (${MAX_VOCABULARY_CARDS} cards).`);
      const name=String(new FormData(event.currentTarget).get("deck")??"");
      const card=createVocabularyCard(term,definition,example,crypto.randomUUID(),today,"custom",name);
      const vocabulary=addVocabularyCard(allCards,card);
      onChange(previous=>({...previous,vocabulary}));
      setDeck(card.deck??"");
      setTerm("");setDefinition("");setExample("");setFormError("");setFormOpen(false);
      setQuery("");setView("due");setMode("review");resetRound(card.id);
      onToast("Vocabulary card added. Account save pending.");
    }catch(error){setFormError((error as Error).message);}
  }
  function grade(card:VocabularyCard,rating:ReviewRating){
    if(!flipped||card.id!==active?.id||ratedIds.has(card.id))return;
    const next=pending.length>1?pending[(activeIndex+1)%pending.length].id:null;
    onChange(previous=>({...previous,vocabulary:(previous.vocabulary??[]).map(item=>
      item.id===card.id?reviewVocabularyCard(item,rating,today):item)}));
    setRated(previous=>previous.some(item=>item.id===card.id)?previous:[...previous,{id:card.id,rating}]);
    focusReview.current=true;
    setActiveId(next);setFlippedId(null);
    onToast(rating==="again"?"Card kept in today's review. Account save pending.":"Next review scheduled. Account save pending.");
  }
  function move(direction:number){
    if(!active||pending.length<2)return;
    setActiveId(pending[(activeIndex+direction+pending.length)%pending.length].id);
    setFlippedId(null);
  }
  function studyCard(card:VocabularyCard){
    focusReview.current=true;
    setMode("review");resetRound(card.id);
  }
  function removeCard(card:VocabularyCard){
    if(!window.confirm(`Remove "${card.term}" from your vocabulary collection?`))return;
    onChange(previous=>({...previous,vocabulary:(previous.vocabulary??[]).filter(item=>item.id!==card.id)}));
    setRated(previous=>previous.filter(item=>item.id!==card.id));
    if(activeId===card.id)setActiveId(null);
    if(flippedId===card.id)setFlippedId(null);
    onToast("Vocabulary card removed. Account save pending.");
  }

  return <div className="student-vocabulary">
    <header className="student-vocab__header">
      <div><h2>Vocabulary flashcards</h2><p>Review a word, then rate your recall to schedule its next review.</p></div>
      <button type="button" ref={openFormButton} className="btn primary" disabled={allCards.length>=MAX_VOCABULARY_CARDS} onClick={()=>{setFormError("");setFormOpen(true);}}><Plus size={18} aria-hidden="true"/> Make a card</button>
    </header>

    <section className="student-vocab__metrics" aria-label="Vocabulary statistics">
      {[
        {label:"Saved cards",value:cards.length,Icon:Layers,tone:"blue"},
        {label:"Due now",value:due.length,Icon:Clock3,tone:"amber"},
        {label:"Words practiced",value:reviewed,Icon:GraduationCap,tone:"teal"},
      ].map(({label,value,Icon,tone})=><div key={label} className="card student-vocab__metric" data-tone={tone}>
        <span className="student-vocab__metric-icon"><Icon size={24} strokeWidth={1.8} aria-hidden="true"/></span>
        <div><span>{label}</span><strong>{value}</strong></div>
        {tone==="amber"&&<small>{reviewedToday} reviewed today</small>}
      </div>)}
    </section>

    <div className="student-vocab__toolbar">
      <div className="student-vocab__tabs" role="group" aria-label="Vocabulary view">
        <button type="button" aria-pressed={mode==="review"} onClick={()=>setMode("review")}><BookOpen size={18} aria-hidden="true"/> Review</button>
        <button type="button" aria-pressed={mode==="collection"} onClick={()=>setMode("collection")}><Layers size={18} aria-hidden="true"/> Word collection</button>
      </div>
      <div className="student-vocab__toolbar-actions">
        <button type="button" className="btn secondary" onClick={createDeck} disabled={starterRemaining===0}><Sparkles size={16} aria-hidden="true"/> Add starter words</button>
      </div>
    </div>
    <section className="card student-vocab__filters" aria-label="Vocabulary controls">
      <div className="student-vocab__filter-tabs" role="group" aria-label="Review filter">
        <button type="button" aria-pressed={view==="due"} onClick={()=>chooseView("due")}>Due now <span>{due.length}</span></button>
        <button type="button" aria-pressed={view==="all"} onClick={()=>chooseView("all")}>All cards <span>{cards.length}</span></button>
      </div>
      {decks.length>0&&<label className="field" style={{minWidth:0,maxWidth:"100%"}}>Deck
        <select value={currentDeck} onChange={event=>{setDeck(event.target.value);resetRound();}} style={{maxWidth:"100%"}}>
          <option value="">All decks</option>
          {decks.map(name=><option key={name}>{name}</option>)}
        </select>
      </label>}
      <div className="student-vocab__search">
        <label className="student-vocab__sr-only" htmlFor="vocab-search">Search your vocabulary</label>
        <Search size={18} aria-hidden="true"/>
        <input id="vocab-search" type="search" value={query} maxLength={150} placeholder="Search words or definitions" onChange={event=>changeQuery(event.target.value)}/>
        {query&&<button type="button" aria-label="Clear vocabulary search" onClick={()=>changeQuery("")}><X size={16} aria-hidden="true"/></button>}
      </div>
    </section>

    {mode==="review"&&active?<section className="card student-vocab__review" aria-label="Flashcard review">
      <div className="student-vocab__review-top">
        <div><h3>{view==="due"?"Today's review":"Practice your words"}</h3><p>{rated.length} of {roundTotal} cards rated · {pending.length} remaining</p></div>
        <span className="student-vocab__position">{activeIndex+1} / {pending.length} remaining</span>
      </div>
      <progress aria-label="Review round progress" max={Math.max(1,roundTotal)} value={rated.length}/>
      <div className="student-vocab__card-toolbar">
        <span>{active.deck??(active.source==="starter"?"SAT starter word":"Your word")}</span>
        <div><span><Clock3 size={14} aria-hidden="true"/>{active.dueOn<=today?"Due now":`Due ${dateLabel(active.dueOn)}`}</span>
          <button type="button" className="student-vocab__remove" aria-label={`Remove ${active.term}`} onClick={()=>removeCard(active)}><Trash2 size={17} aria-hidden="true"/></button></div>
      </div>
      <button key={active.id} type="button" ref={flashcard} className="student-vocab__flashcard" data-side={flipped?"definition":"word"}
        onClick={()=>setFlippedId(flipped?null:active.id)}>
        <span className="student-vocab__card-side">{flipped?"DEFINITION":"WORD"}</span>
        {flipped?<div className="student-vocab__definition">
          <span className="student-vocab__definition-word">{active.term}</span>
          <strong>{active.definition}</strong>
          {active.example&&<p><span>IN CONTEXT</span>{active.example}</p>}
        </div>:<div className="student-vocab__word"><strong>{active.term}</strong><p>Try to recall its meaning.</p></div>}
        <span className="student-vocab__flip-hint"><RotateCcw size={16} aria-hidden="true"/>{flipped?"Show word":"Reveal definition"}</span>
      </button>
      {flipped?<div className="student-vocab__ratings" aria-label="How well did you remember?">
        <h4>How well did you remember?</h4>
        <div className="student-vocab__rating-grid">
          {RATINGS.map(({id,label,detail})=><button type="button" key={id} className="student-vocab__rating" data-rating={id} aria-label={label}
            onClick={()=>grade(active,id)}><strong>{label}</strong><span>{detail}</span><small>Next: {nextInterval(active,id,today)}</small></button>)}
        </div>
      </div>:<div className="student-vocab__reveal"><button type="button" className="btn primary" onClick={()=>{focusReview.current=true;setFlippedId(active.id);}}>Reveal definition <RotateCcw size={17} aria-hidden="true"/></button></div>}
      <footer className="student-vocab__review-footer">
        <button type="button" className="btn ghost" disabled={pending.length<2} onClick={()=>move(-1)}><ChevronLeft size={17} aria-hidden="true"/> Previous</button>
        <span>{active.reviews===0?"New word":`${active.reviews} previous review${active.reviews===1?"":"s"}`}</span>
        <button type="button" className="btn ghost" disabled={pending.length<2} onClick={()=>move(1)}>Next <ChevronRight size={17} aria-hidden="true"/></button>
      </footer>
    </section>:mode==="review"&&rated.length>0?<section className="card student-vocab__empty student-vocab__round-complete" aria-label="Review round summary">
      <span className="student-vocab__empty-icon"><CheckCircle2 size={32} aria-hidden="true"/></span>
      <h3 ref={roundHeading} tabIndex={-1}>Review round complete</h3>
      <div className="student-vocab__round-stats">
        <div><strong>{rated.length}</strong><span>Cards rated</span></div>
        <div><strong>{recalled}</strong><span>Rated hard, good or easy</span></div>
        <div><strong>{rated.length-recalled}</strong><span>Rated again</span></div>
      </div>
      <p>{visible.length>0?"You can review the remaining cards in this view again.":"Your next review dates have been scheduled."}</p>
      <div className="student-vocab__empty-actions">
        {visible.length>0?<button type="button" className="btn primary" onClick={()=>resetRound()}>Review again <RotateCcw size={17} aria-hidden="true"/></button>:<button type="button" className="btn primary" onClick={()=>{setView("all");setQuery("");resetRound();}}>Practice all cards <ArrowRight size={16} aria-hidden="true"/></button>}
        <button type="button" className="btn secondary" onClick={()=>setMode("collection")}>Word collection</button>
      </div>
    </section>:mode==="collection"&&visible.length>0?<section className="card student-vocab__collection" aria-label="Word collection">
      <header><h3>Word collection</h3><span>{visible.length} {visible.length===1?"word":"words"}</span></header>
      <ul>{visible.map(card=><li key={card.id} className="student-vocab__collection-row">
        <span className="student-vocab__collection-icon" data-reviewed={card.reviews>0}>{card.reviews>0?<Check size={18} aria-hidden="true"/>:<BookOpen size={18} aria-hidden="true"/>}</span>
        <div className="student-vocab__collection-copy"><strong>{card.term}</strong><p>{card.definition}</p><small>{card.deck??(card.source==="starter"?"SAT starter":"Personal card")} · {card.reviews===0?"New":`${card.reviews} review${card.reviews===1?"":"s"}`}</small></div>
        <span className="student-vocab__due-label" data-due={card.dueOn<=today}>{card.dueOn<=today?"Due now":dateLabel(card.dueOn)}</span>
        <div className="student-vocab__collection-actions"><button type="button" className="btn secondary small" aria-label={`Study ${card.term}`} onClick={()=>studyCard(card)}>Study <ChevronRight size={15} aria-hidden="true"/></button>
          <button type="button" className="student-vocab__remove" aria-label={`Remove ${card.term}`} onClick={()=>removeCard(card)}><Trash2 size={16} aria-hidden="true"/></button></div>
      </li>)}</ul>
    </section>:<section className="card student-vocab__empty" aria-label="Vocabulary empty state">
      <span className="student-vocab__empty-icon">{cards.length===0?<BookOpen size={32} aria-hidden="true"/>:due.length===0&&view==="due"&&!search?<CheckCircle2 size={32} aria-hidden="true"/>:<Search size={32} aria-hidden="true"/>}</span>
      <h3>{cards.length===0?"Start your vocabulary collection":due.length===0&&view==="due"&&!search?"All caught up for today":"No matching cards"}</h3>
      <p>{cards.length===0?"Add the SAT starter deck or create your own word card.":due.length===0&&view==="due"&&!search?"Your next review dates are saved. Practice all cards whenever you want.":"Try another search or select all cards."}</p>
      <div className="student-vocab__empty-actions">
        {cards.length===0?<button type="button" className="btn primary" onClick={createDeck}><Sparkles size={17} aria-hidden="true"/> Add starter words</button>:
          <button type="button" className="btn primary" onClick={()=>{setQuery("");setDeck("");setView("all");resetRound();}}>Show all cards <ArrowRight size={16} aria-hidden="true"/></button>}
      </div>
    </section>}

    <p className="student-vocab__disclaimer">Review dates use a simple spaced-review heuristic. Recall ratings are self-reported and do not affect SAT scores.</p>

    <dialog ref={dialog} className="student-vocab__dialog" aria-labelledby="vocab-create-title" onClose={()=>{setFormOpen(false);openFormButton.current?.focus();}}
      onCancel={()=>setFormOpen(false)} onClick={event=>{if(event.target===event.currentTarget)setFormOpen(false);}}>
      <form onSubmit={submitCard} className="student-vocab__form">
        <header><div><h3 id="vocab-create-title">Create a word card</h3><p>Add a word to your personal collection.</p></div><button type="button" className="student-vocab__close" aria-label="Close card form" onClick={()=>setFormOpen(false)}><X size={20} aria-hidden="true"/></button></header>
        <label>Word or phrase<input required maxLength={70} value={term} onChange={event=>setTerm(event.target.value)} placeholder="e.g. substantiate"/></label>
        <label>Definition (write it in your own words)<textarea required maxLength={350} rows={3} value={definition} onChange={event=>setDefinition(event.target.value)} placeholder="What does the word mean?"/></label>
        <label>Example sentence (optional)<textarea maxLength={300} rows={3} value={example} onChange={event=>setExample(event.target.value)} placeholder="Use the word in context"/></label>
        <DeckInput key={String(formOpen)} cards={cards} current={currentDeck}/>
        {formError&&<p className="student-vocab__form-error" role="alert">{formError}</p>}
        <footer><button type="button" className="btn ghost" onClick={()=>setFormOpen(false)}>Cancel</button><button type="submit" className="btn primary">Save vocabulary card <Plus size={17} aria-hidden="true"/></button></footer>
      </form>
    </dialog>
  </div>;
}
