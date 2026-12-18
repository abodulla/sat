"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight, BookOpen, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock3,
  GraduationCap, Layers, Plus, RotateCcw, Search, Sparkles, Trash2, X,
} from "lucide-react";
import { useLearningFeature } from "../studio/useLearningFeature";
import type { Data } from "@/lib/domain/types";
import {
  MAX_VOCABULARY_CARDS, addStarterVocabulary, createVocabularyCard,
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

export function VocabularyPanel({accountId,...props}:Props & {accountId:string|null}){
  const access=useLearningFeature(accountId, "study.vocabulary");
  if(accountId && !access.result) return access.status;
  // Preserve unsynced local edits while the workspace write queue drains.
  const cards = props.data.vocabulary ?? [];
  const matches = access.result && JSON.stringify(access.result.cards) === JSON.stringify(cards);
  return <VocabularyCollection {...props} serverDue={matches ? access.result?.due : undefined} />;
}

function VocabularyCollection({data,onChange,onToast,serverDue}:Props & {serverDue?:VocabularyCard[]}){
  const { t: ui } = useInterfaceLanguage();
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
  const cards=data.vocabulary??[];
  const today=todayVocabularyKey();
  const due=serverDue ?? dueVocabularyCards(cards,today);
  const reviewed=cards.filter(card=>card.reviews>0).length;
  const reviewedToday=cards.filter(card=>card.lastReviewedAt===today).length;
  const starterRemaining=addStarterVocabulary(cards,today).length-cards.length;
  const search=query.trim().toLocaleLowerCase();
  const visible=(view==="due"?due:[...cards].sort((a,b)=>a.term.localeCompare(b.term)))
    .filter(card=>!search||[card.term,card.definition,card.example].some(part=>part.toLocaleLowerCase().includes(search)));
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
      const added=addStarterVocabulary(cards,today).length-cards.length;
      if(!added){onToast("All available starter words are already in your collection.");return;}
      onChange(previous=>({...previous,vocabulary:addStarterVocabulary(previous.vocabulary??[],today)}));
      setMode("review");setView("due");setQuery("");resetRound();
      onToast(`Added ${added} SAT vocabulary cards. Account save pending.`);
    }catch(error){onToast((error as Error).message,true);}
  }
  function submitCard(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    try{
      if(cards.length>=MAX_VOCABULARY_CARDS)throw Error(`The collection is full (${MAX_VOCABULARY_CARDS} cards).`);
      const card=createVocabularyCard(term,definition,example,crypto.randomUUID(),today);
      onChange(previous=>({...previous,vocabulary:[...(previous.vocabulary??[]),card]}));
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
      <div><h2>{ui("SAT Vocabulary")}</h2><p>{ui("Learn words, test your recall, and review them over time.")}</p></div>
      <button type="button" ref={openFormButton} className="btn primary" disabled={cards.length>=MAX_VOCABULARY_CARDS} onClick={()=>{setFormError("");setFormOpen(true);}}><Plus size={18} aria-hidden="true"/> {ui("Make a card")}</button>
    </header>

    <section className="student-vocab__metrics" aria-label={ui("Vocabulary statistics")}>
      {[
        {label:"Saved cards",value:cards.length,Icon:Layers,tone:"blue"},
        {label:"Due now",value:due.length,Icon:Clock3,tone:"amber"},
        {label:"Words practiced",value:reviewed,Icon:GraduationCap,tone:"teal"},
      ].map(({label,value,Icon,tone})=><div key={label} className="card student-vocab__metric" data-tone={tone}>
        <span className="student-vocab__metric-icon"><Icon size={24} strokeWidth={1.8} aria-hidden="true"/></span>
        <div><span>{label}</span><strong>{value}</strong></div>
        {tone==="amber"&&<small>{reviewedToday} {ui("reviewed today")}</small>}
      </div>)}
    </section>

    <div className="student-vocab__toolbar">
      <div className="student-vocab__tabs" role="group" aria-label={ui("Vocabulary view")}>
        <button type="button" aria-pressed={mode==="review"} onClick={()=>setMode("review")}><BookOpen size={18} aria-hidden="true"/> {ui("Review")}</button>
        <button type="button" aria-pressed={mode==="collection"} onClick={()=>setMode("collection")}><Layers size={18} aria-hidden="true"/> {ui("Word collection")}</button>
      </div>
      <div className="student-vocab__toolbar-actions">
        <button type="button" className="btn secondary" onClick={createDeck} disabled={starterRemaining===0}><Sparkles size={16} aria-hidden="true"/> {ui("Add starter words")}</button>
      </div>
    </div>
    <section className="card student-vocab__filters" aria-label={ui("Vocabulary controls")}>
      <div className="student-vocab__filter-tabs" role="group" aria-label={ui("Review filter")}>
        <button type="button" aria-pressed={view==="due"} onClick={()=>chooseView("due")}>{ui("Due now")} <span>{due.length}</span></button>
        <button type="button" aria-pressed={view==="all"} onClick={()=>chooseView("all")}>{ui("All cards")} <span>{cards.length}</span></button>
      </div>
      <div className="student-vocab__search">
        <label className="student-vocab__sr-only" htmlFor="vocab-search">{ui("Search your vocabulary")}</label>
        <Search size={18} aria-hidden="true"/>
        <input id="vocab-search" type="search" value={query} maxLength={150} placeholder={ui("Search words or definitions")} onChange={event=>changeQuery(event.target.value)}/>
        {query&&<button type="button" aria-label={ui("Clear vocabulary search")} onClick={()=>changeQuery("")}><X size={16} aria-hidden="true"/></button>}
      </div>
    </section>

    {mode==="review"&&active?<section className="card student-vocab__review" aria-label={ui("Flashcard review")}>
      <div className="student-vocab__review-top">
        <div><h3>{view==="due"?ui("Today's review"):ui("Practice your words")}</h3><p>{rated.length} {ui("of")} {roundTotal} {ui("cards rated ·")} {pending.length} {ui("remaining")}</p></div>
        <span className="student-vocab__position">{activeIndex+1} / {pending.length} {ui("remaining")}</span>
      </div>
      <progress aria-label={ui("Review round progress")} max={Math.max(1,roundTotal)} value={rated.length}/>
      <div className="student-vocab__card-toolbar">
        <span>{active.source==="starter"?ui("SAT starter word"):ui("Your word")}</span>
        <div><span><Clock3 size={14} aria-hidden="true"/>{active.dueOn<=today?ui("Due now"):`Due ${dateLabel(active.dueOn)}`}</span>
          <button type="button" className="student-vocab__remove" aria-label={`Remove ${active.term}`} onClick={()=>removeCard(active)}><Trash2 size={17} aria-hidden="true"/></button></div>
      </div>
      <button key={active.id} type="button" ref={flashcard} className="student-vocab__flashcard" data-side={flipped?"definition":"word"}
        onClick={()=>setFlippedId(flipped?null:active.id)}>
        <span className="student-vocab__card-side">{flipped?ui("DEFINITION"):ui("WORD")}</span>
        {flipped?<div className="student-vocab__definition">
          <span className="student-vocab__definition-word">{active.term}</span>
          <strong>{active.definition}</strong>
          {active.example&&<p><span>{ui("IN CONTEXT")}</span>{active.example}</p>}
        </div>:<div className="student-vocab__word"><strong>{active.term}</strong><p>{ui("Try to recall its meaning.")}</p></div>}
        <span className="student-vocab__flip-hint"><RotateCcw size={16} aria-hidden="true"/>{flipped?ui("Show word"):ui("Reveal definition")}</span>
      </button>
      {flipped?<div className="student-vocab__ratings" aria-label={ui("How well did you remember?")}>
        <h4>{ui("How well did you remember?")}</h4>
        <div className="student-vocab__rating-grid">
          {RATINGS.map(({id,label,detail})=><button type="button" key={id} className="student-vocab__rating" data-rating={id} aria-label={label}
            onClick={()=>grade(active,id)}><strong>{label}</strong><span>{detail}</span><small>{ui("Next:")} {nextInterval(active,id,today)}</small></button>)}
        </div>
      </div>:<div className="student-vocab__reveal"><button type="button" className="btn primary" onClick={()=>{focusReview.current=true;setFlippedId(active.id);}}>{ui("Reveal definition")} <RotateCcw size={17} aria-hidden="true"/></button></div>}
      <footer className="student-vocab__review-footer">
        <button type="button" className="btn ghost" disabled={pending.length<2} onClick={()=>move(-1)}><ChevronLeft size={17} aria-hidden="true"/> {ui("Previous")}</button>
        <span>{active.reviews===0?ui("New word"):`${active.reviews} previous review${active.reviews===1?"":"s"}`}</span>
        <button type="button" className="btn ghost" disabled={pending.length<2} onClick={()=>move(1)}>{ui("Next")} <ChevronRight size={17} aria-hidden="true"/></button>
      </footer>
    </section>:mode==="review"&&rated.length>0?<section className="card student-vocab__empty student-vocab__round-complete" aria-label={ui("Review round summary")}>
      <span className="student-vocab__empty-icon"><CheckCircle2 size={32} aria-hidden="true"/></span>
      <h3 ref={roundHeading} tabIndex={-1}>{ui("Review round complete")}</h3>
      <div className="student-vocab__round-stats">
        <div><strong>{rated.length}</strong><span>{ui("Cards rated")}</span></div>
        <div><strong>{recalled}</strong><span>{ui("Rated hard, good or easy")}</span></div>
        <div><strong>{rated.length-recalled}</strong><span>{ui("Rated again")}</span></div>
      </div>
      <p>{visible.length>0?ui("You can review the remaining cards in this view again."):ui("Your next review dates have been scheduled.")}</p>
      <div className="student-vocab__empty-actions">
        {visible.length>0?<button type="button" className="btn primary" onClick={()=>resetRound()}>{ui("Review again")} <RotateCcw size={17} aria-hidden="true"/></button>:<button type="button" className="btn primary" onClick={()=>{setView("all");setQuery("");resetRound();}}>{ui("Practice all cards")} <ArrowRight size={16} aria-hidden="true"/></button>}
        <button type="button" className="btn secondary" onClick={()=>setMode("collection")}>{ui("Word collection")}</button>
      </div>
    </section>:mode==="collection"&&visible.length>0?<section className="card student-vocab__collection" aria-label={ui("Word collection")}>
      <header><h3>{ui("Word collection")}</h3><span>{visible.length} {visible.length===1?ui("word"):ui("words")}</span></header>
      <ul>{visible.map(card=><li key={card.id} className="student-vocab__collection-row">
        <span className="student-vocab__collection-icon" data-reviewed={card.reviews>0}>{card.reviews>0?<Check size={18} aria-hidden="true"/>:<BookOpen size={18} aria-hidden="true"/>}</span>
        <div className="student-vocab__collection-copy"><strong>{card.term}</strong><p>{card.definition}</p><small>{card.source==="starter"?ui("SAT starter"):ui("Personal card")} · {card.reviews===0?ui("New"):`${card.reviews} review${card.reviews===1?"":"s"}`}</small></div>
        <span className="student-vocab__due-label" data-due={card.dueOn<=today}>{card.dueOn<=today?ui("Due now"):dateLabel(card.dueOn)}</span>
        <div className="student-vocab__collection-actions"><button type="button" className="btn secondary small" aria-label={`Study ${card.term}`} onClick={()=>studyCard(card)}>{ui("Study")} <ChevronRight size={15} aria-hidden="true"/></button>
          <button type="button" className="student-vocab__remove" aria-label={`Remove ${card.term}`} onClick={()=>removeCard(card)}><Trash2 size={16} aria-hidden="true"/></button></div>
      </li>)}</ul>
    </section>:<section className="card student-vocab__empty" aria-label={ui("Vocabulary empty state")}>
      <span className="student-vocab__empty-icon">{cards.length===0?<BookOpen size={32} aria-hidden="true"/>:due.length===0&&view==="due"&&!search?<CheckCircle2 size={32} aria-hidden="true"/>:<Search size={32} aria-hidden="true"/>}</span>
      <h3>{cards.length===0?ui("Start your vocabulary collection"):due.length===0&&view==="due"&&!search?ui("All caught up for today"):ui("No matching cards")}</h3>
      <p>{cards.length===0?ui("Add the SAT starter deck or create your own word card."):due.length===0&&view==="due"&&!search?ui("Your next review dates are saved. Practice all cards whenever you want."):ui("Try another search or select all cards.")}</p>
      <div className="student-vocab__empty-actions">
        {cards.length===0?<button type="button" className="btn primary" onClick={createDeck}><Sparkles size={17} aria-hidden="true"/> {ui("Add starter words")}</button>:
          <button type="button" className="btn primary" onClick={()=>{setQuery("");setView("all");resetRound();}}>{ui("Show all cards")} <ArrowRight size={16} aria-hidden="true"/></button>}
      </div>
    </section>}

    <p className="student-vocab__disclaimer">{ui("Review dates use a simple spaced-review heuristic. Recall ratings are self-reported and do not affect SAT scores.")}</p>

    <dialog ref={dialog} className="student-vocab__dialog" aria-labelledby="vocab-create-title" onClose={()=>{setFormOpen(false);openFormButton.current?.focus();}}
      onCancel={()=>setFormOpen(false)} onClick={event=>{if(event.target===event.currentTarget)setFormOpen(false);}}>
      <form onSubmit={submitCard} className="student-vocab__form">
        <header><div><h3 id="vocab-create-title">{ui("Create a word card")}</h3><p>{ui("Add a word to your personal collection.")}</p></div><button type="button" className="student-vocab__close" aria-label={ui("Close card form")} onClick={()=>setFormOpen(false)}><X size={20} aria-hidden="true"/></button></header>
        <label>{ui("Word or phrase")}<input required maxLength={70} value={term} onChange={event=>setTerm(event.target.value)} placeholder={ui("e.g. substantiate")}/></label>
        <label>{ui("Definition (write it in your own words)")}<textarea required maxLength={350} rows={3} value={definition} onChange={event=>setDefinition(event.target.value)} placeholder={ui("What does the word mean?")}/></label>
        <label>{ui("Example sentence (optional)")}<textarea maxLength={300} rows={3} value={example} onChange={event=>setExample(event.target.value)} placeholder={ui("Use the word in context")}/></label>
        {formError&&<p className="student-vocab__form-error" role="alert">{formError}</p>}
        <footer><button type="button" className="btn ghost" onClick={()=>setFormOpen(false)}>{ui("Cancel")}</button><button type="submit" className="btn primary">{ui("Save vocabulary card")} <Plus size={17} aria-hidden="true"/></button></footer>
      </form>
    </dialog>
  </div>;
}
