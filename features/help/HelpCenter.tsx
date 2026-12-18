"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useId, useRef, useState } from "react";
import { CircleHelp, Mail, Search } from "lucide-react";
import { PlatinumPreviewFrame } from "@/components/molecules/PlatinumPreviewFrame";
import previewStyles from "@/components/templates/PlatinumLanding.module.css";
import styles from "@/components/molecules/PublicVisual.module.css";
import { HELP_ICONS } from "@/features/marketing/publicVisualContent";
import type { Page } from "@/features/studio/model";
import type { AccountRole } from "@/lib/roles";
import { HELP_ACTIONS, HELP_TOPICS } from "./helpContent";

export function HelpCenter({
  role,
  onNavigate,
  supportEmail,
}: {
  role?: AccountRole | null;
  onNavigate?: (page: Page) => void;
  supportEmail?: string | null;
}) {
  const { t: ui, language } = useInterfaceLanguage();
  const [query, setQuery] = useState("");
  const searchId = useId();
  const searchField = useRef<HTMLInputElement>(null);
  const normalize = (text: string) => text.toLowerCase().normalize("NFKD").replace(/[\u064B-\u065F\u0670\u0640]/g, "");
  const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const topics = HELP_TOPICS.flatMap((topic) => {
    const guides = topic.guides.filter(({ question, answer }) =>
      terms.every((term) =>
        normalize(`${topic.title} ${question} ${answer} ${ui(topic.title)} ${ui(question)} ${ui(answer)}`).includes(term),
      ),
    );
    return guides.length ? [{ ...topic, guides }] : [];
  });
  const resultCount = topics.reduce(
    (sum, topic) => sum + topic.guides.length,
    0,
  );
  const isWorkspace = Boolean(onNavigate);
  const showTopicDetails = !isWorkspace || role === "student";
  const Title = isWorkspace ? "h2" : "h1";
  const TopicTitle = isWorkspace ? "h3" : "h2";

  return (
    <div {...language} className={"help-center" + (isWorkspace ? "" : " " + styles.helpPublic)}>
      <header className={"help-center__header" + (isWorkspace ? "" : " " + styles.helpHero)}>
        <div className={isWorkspace ? undefined : styles.heroCopy}>
        {!isWorkspace && <span className={styles.kicker}><CircleHelp size={15} aria-hidden="true" /> {ui("Help center")}</span>}
        <Title>
          {isWorkspace ? ui("What do you need help with?") : ui("Help & guides")}
        </Title>
        <p>
          {ui("Find answers about accounts, SAT exams, classroom access and saved work.")}
        </p>
        <label htmlFor={searchId}>{ui("Search guides")}</label>
        <div className="help-center__search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            id={searchId}
            ref={searchField}
            value={query}
            placeholder={ui("Try exam history")}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {terms.length > 0 && (
          <div className="help-center__search-actions">
            <p role="status">{resultCount} {resultCount === 1 ? ui("guide") : ui("guides")} {ui("found")}</p>
            <button type="button" className="help-center__clear" onClick={() => {
              setQuery("");
              searchField.current?.focus();
            }}>{ui("Clear your search")}</button>
          </div>
        )}
        {isWorkspace && <a href="/help#contact-support" target="_blank" rel="noopener noreferrer">{ui("Support options (new tab)")}</a>}
        </div>
        {!isWorkspace && <PlatinumPreviewFrame title={ui("Find an answer")} description={ui("Pick a common question or search by topic.")} label={ui("Live guide search")} footer={<><span>{ui("Searches the help library")}</span><a href="#contact-support">{supportEmail ? ui("Support contact") : ui("Support options")} <Mail size={13} aria-hidden="true"/></a></>}>
          <div className={previewStyles.choices} role="group" aria-label={ui("Quick guide searches")}>
            {["Password reset","Exam history","Join a classroom"].map(ui).map(term=><button type="button" key={term} aria-pressed={query===term.toLowerCase()} onClick={()=>{setQuery(term.toLowerCase());searchField.current?.focus();}}>{term}</button>)}
          </div>
          <div className={previewStyles.demoTop} style={{marginTop:12}}><strong>{query.trim()?ui("Matching topics"):ui("Available topics")}</strong><span>{resultCount} {resultCount === 1 ? ui("guide") : ui("guides")}</span></div>
          <div className={previewStyles.previewStack}>{topics.length?topics.slice(0,3).map(({id,title,guides})=>{const Icon=HELP_ICONS[id]??CircleHelp;return <a href={"#"+id} key={id} className={previewStyles.previewRow}><Icon size={16} aria-hidden="true"/><strong>{ui(title)}</strong><span>{guides.length} {guides.length===1?ui("guide"):ui("guides")}</span></a>;}):<p className={previewStyles.previewHint}>{ui("Try another search term.")}</p>}</div>
        </PlatinumPreviewFrame>}
      </header>
      {role && onNavigate && (
        <nav className="help-center__actions" aria-label={ui("Workspace shortcuts")}>
          {HELP_ACTIONS[role].map(({ label, page }) => (
            <button
              key={page}
              type="button"
              className="btn secondary"
              onClick={() => onNavigate(page)}
            >
              {ui(label)}
            </button>
          ))}
        </nav>
      )}
      {resultCount > 0 && (
        <nav className={"help-center__topics" + (isWorkspace ? "" : " " + styles.helpTiles)} aria-label={ui("Help topics")}>
          {topics.map(({ id, title, guides }) => {
            const Icon = HELP_ICONS[id] ?? CircleHelp;
            return <a href={`#${id}`} key={id} className={isWorkspace ? undefined : styles.helpTile}>
              {showTopicDetails && <span className={isWorkspace ? "help-center__topic-icon" : styles.icon}><Icon size={20} aria-hidden="true" /></span>}
              <span>{ui(title)}{showTopicDetails && <small>{guides.length} {guides.length === 1 ? ui("guide") : ui("guides")}</small>}</span>
            </a>;
          })}
        </nav>
      )}
      {!resultCount && <p>{ui("No guides match your search. Try a different term.")}</p>}
      {topics.map(({ id, title, guides }) => (
        <section id={id} key={id} data-platinum-surface={isWorkspace ? undefined : "card"}>
          <TopicTitle>{ui(title)}</TopicTitle>
          {guides.map(({ question, answer }) => (
            <details key={question}>
              <summary>{ui(question)}</summary>
              <p>{ui(answer)}</p>
            </details>
          ))}
        </section>
      ))}
      {!isWorkspace && (
        <section id="contact-support" className="help-center__contact" data-platinum-surface="card">
          <h2 className={styles.helpHeading}><Mail size={21} aria-hidden="true" /> {supportEmail ? ui("Contact support") : ui("Support options")}</h2>
          {supportEmail ? (
            <>
              <p>{ui("Email")} <a href={`mailto:${supportEmail}`}>{supportEmail}</a> {ui("for account, classroom or payment help.")}</p>
              <p>{ui("Include the affected account email and a short description. For payment questions, include the order reference from your billing history. Keep passwords, verification links and card details private.")}</p>
            </>
          ) : (
            <p>{ui("No support email is listed here. For enrollment or feedback, contact your instructor. For account access, use the recovery options on the sign-in screen.")}</p>
          )}
        </section>
      )}
    </div>
  );
}
