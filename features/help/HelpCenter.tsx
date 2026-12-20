"use client";

import { useId, useRef, useState } from "react";
import { CircleHelp, Mail, Search } from "lucide-react";
import { PlatinumPreviewFrame } from "@/components/molecules/PlatinumPreviewFrame";
import previewStyles from "@/components/templates/PlatinumLanding.module.css";
import styles from "@/components/molecules/PublicVisual.module.css";
import { HELP_ICONS } from "@/features/marketing/publicVisualContent";
import type { Page } from "@/features/studio/model";
import type { AccountRole } from "@/lib/roles";
import { HELP_ACTIONS, HELP_TOPICS } from "./helpContent";

function searchText(value: string) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function HelpCenter({
  role,
  onNavigate,
  supportEmail,
}: {
  role?: AccountRole | null;
  onNavigate?: (page: Page) => void;
  supportEmail?: string | null;
}) {
  const [query, setQuery] = useState("");
  const searchId = useId();
  const search = useRef<HTMLInputElement>(null);
  const terms = searchText(query).split(/\s+/).filter(Boolean);
  const clearSearch = () => {
    setQuery("");
    search.current?.focus();
  };
  const topics = HELP_TOPICS.flatMap((topic) => {
    const guides = topic.guides.filter(({ question, answer }) => {
      const text = searchText([topic.title, question, answer].join(" "));
      return terms.every((term) => text.includes(term));
    });
    return guides.length ? [{ ...topic, guides }] : [];
  });
  const resultCount = topics.reduce(
    (sum, topic) => sum + topic.guides.length,
    0,
  );
  const isWorkspace = Boolean(onNavigate);
  const Title = isWorkspace ? "h2" : "h1";
  const TopicTitle = isWorkspace ? "h3" : "h2";

  return (
    <div className={"help-center" + (isWorkspace ? "" : " " + styles.helpPublic)}>
      <header className={"help-center__header" + (isWorkspace ? "" : " " + styles.helpHero)}>
        <div className={isWorkspace ? undefined : styles.heroCopy}>
        {!isWorkspace && <span className={styles.kicker}><CircleHelp size={15} aria-hidden="true" /> Help center</span>}
        <Title>
          {isWorkspace ? "What do you need help with?" : "Help & guides"}
        </Title>
        <p>
          Find answers about accounts, SAT exams, classroom access and saved
          work.
        </p>
        <label htmlFor={searchId}>Search guides</label>
        <div className="help-center__search">
          <Search size={18} aria-hidden="true" />
          <input
            ref={search}
            type="search"
            id={searchId}
            value={query}
            placeholder="Try exam history"
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button type="button" className="help-center__clear" aria-label="Clear your search" onClick={clearSearch}>
              Clear
            </button>
          )}
        </div>
        {terms.length > 0 && (
          <p role="status">
            {resultCount} {resultCount === 1 ? "guide" : "guides"} found
          </p>
        )}
        {isWorkspace && <a href="/help#contact-support" target="_blank" rel="noopener noreferrer">Support options (new tab)</a>}
        </div>
        {!isWorkspace && <PlatinumPreviewFrame title="Find an answer" description="Pick a common question or search by topic." label="Live guide search" footer={<><span>Searches the help library</span><a href="#contact-support">{supportEmail ? "Support contact" : "Support options"} <Mail size={13} aria-hidden="true"/></a></>}>
          <div className={previewStyles.choices} role="group" aria-label="Quick guide searches">
            {["Password reset","Exam history","Join a classroom"].map(term=><button type="button" key={term} aria-pressed={query===term.toLowerCase()} onClick={()=>{setQuery(term.toLowerCase());search.current?.focus();}}>{term}</button>)}
          </div>
          <div className={previewStyles.demoTop} style={{marginTop:12}}><strong>{query.trim()?"Matching topics":"Available topics"}</strong><span>{resultCount} {resultCount === 1 ? "guide" : "guides"}</span></div>
          <div className={previewStyles.previewStack}>{topics.length?topics.slice(0,3).map(({id,title,guides})=>{const Icon=HELP_ICONS[id]??CircleHelp;return <a href={"#"+id} key={id} className={previewStyles.previewRow}><Icon size={16} aria-hidden="true"/><strong>{title}</strong><span>{guides.length} {guides.length===1?"guide":"guides"}</span></a>;}):<p className={previewStyles.previewHint}>Try another search term.</p>}</div>
        </PlatinumPreviewFrame>}
      </header>
      {role && onNavigate && (
        <nav className="help-center__actions" aria-label="Workspace shortcuts">
          {HELP_ACTIONS[role].map(({ label, page }) => (
            <button
              key={page}
              type="button"
              className="btn secondary"
              onClick={() => onNavigate(page)}
            >
              {label}
            </button>
          ))}
        </nav>
      )}
      {resultCount > 0 && (
        <nav className={"help-center__topics" + (isWorkspace ? "" : " " + styles.helpTiles)} aria-label="Help topics">
          {topics.map(({ id, title, guides }) => {
            const Icon = HELP_ICONS[id] ?? CircleHelp;
            return <a href={`#${id}`} key={id} className={isWorkspace ? undefined : styles.helpTile}>
              {!isWorkspace && <span className={styles.icon}><Icon size={20} aria-hidden="true" /></span>}
              <span>{title}{!isWorkspace && <small>{guides.length} {guides.length === 1 ? "guide" : "guides"}</small>}</span>
            </a>;
          })}
        </nav>
      )}
      {!resultCount && (
        <p>
          No guides match your search. Try a shorter phrase like “exam” or “payment”.
        </p>
      )}
      {topics.map(({ id, title, guides }) => (
        <section tabIndex={-1} id={id} key={id} data-platinum-surface={isWorkspace ? undefined : "card"}>
          <TopicTitle>{title}</TopicTitle>
          {guides.map(({ question, answer }) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </section>
      ))}
      {!isWorkspace && (
        <section id="contact-support" className="help-center__contact" data-platinum-surface="card">
          <h2 className={styles.helpHeading}><Mail size={21} aria-hidden="true" /> {supportEmail ? "Contact support" : "Support options"}</h2>
          {supportEmail ? (
            <>
              <p>Email <a href={`mailto:${supportEmail}`}>{supportEmail}</a> for account, classroom or payment help.</p>
              <p>Include the affected account email and a short description. For payment questions, include the order reference from your billing history. Keep passwords, verification links and card details private.</p>
            </>
          ) : (
            <p>No support email is listed here. For enrollment or feedback, contact your instructor. For account access, use the recovery options on the sign-in screen.</p>
          )}
        </section>
      )}
    </div>
  );
}
