"use client";

import { useId, useRef, useState } from "react";
import { ArrowRight, CircleHelp, ClipboardCheck, LifeBuoy, Mail, Search } from "lucide-react";
import styles from "@/components/molecules/PublicVisual.module.css";
import { HELP_ICONS } from "@/features/marketing/publicVisualContent";
import { navigationForRole } from "@/features/studio/navigation";
import type { Page } from "@/features/studio/model";
import type { AccountRole } from "@/lib/roles";
import { guideDestination, HELP_ACTIONS, searchHelpTopics } from "./helpContent";

export function HelpCenter({
  role,
  onNavigate,
  supportEmail,
  onOpenSupport,
  onOpenReviews,
}: {
  role?: AccountRole | null;
  onNavigate?: (page: Page) => void;
  supportEmail?: string | null;
  onOpenSupport?: () => void;
  onOpenReviews?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [linkedOnly, setLinkedOnly] = useState(false);
  const searchId = useId();
  const firstGuide = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const instructionsId = useId();
  const searching = Boolean(query.trim());
  const clearSearch = () => {
    setQuery("");
    search.current?.focus();
  };
  const pages = new Map<Page, string>();
  if (role && onNavigate) {
    for (const group of navigationForRole(role)) {
      for (const item of group.items) pages.set(item.id, item.label);
    }
  }
  const topics = searchHelpTopics(
    query,
    linkedOnly ? (guide) => Boolean(guideDestination(guide, role, pages)) : undefined,
  );
  const hiddenMatches =
    linkedOnly && !topics.length && searchHelpTopics(query).length > 0;
  const resultCount = topics.reduce(
    (sum, topic) => sum + topic.guides.length,
    0,
  );
  const isWorkspace = Boolean(onNavigate);
  const showTopicDetails = !isWorkspace || role === "student";
  const Title = isWorkspace ? "h2" : "h1";
  const TopicTitle = isWorkspace ? "h3" : "h2";

  return (
    <div
      className={"help-center" + (isWorkspace ? "" : " " + styles.helpPublic)}
    >
      <header
        className={
          "help-center__header" + (isWorkspace ? "" : " " + styles.helpHero)
        }
      >
        <div className={isWorkspace ? undefined : styles.heroCopy}>
          <Title>
            {isWorkspace ? "What do you need help with?" : "Help & guides"}
          </Title>
          <label htmlFor={searchId}>Search guides</label>
          <span id={instructionsId} hidden>
            Press Enter to focus the first matching guide or Escape to clear the search.
          </span>
          <div className="help-center__search">
            <Search size={18} aria-hidden="true" />
            <input
              ref={search}
              type="search"
              id={searchId}
              aria-describedby={instructionsId}
              enterKeyHint="go"
              value={query}
              placeholder="Try exam history"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  clearSearch();
                }
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  firstGuide.current?.focus();
                }
              }}
            />
            {query && (
              <button
                type="button"
                className="help-center__clear"
                aria-label="Clear your search"
                onClick={clearSearch}
              >
                Clear
              </button>
            )}
          </div>
          <div role="status" className="help-center__feedback">
            {(searching || linkedOnly) &&
              (resultCount
                ? `${resultCount} ${resultCount === 1 ? "guide" : "guides"} found.`
                : hiddenMatches
                  ? "Matching guides have no links to your pages."
                  : "No guides match your search. Try a shorter phrase like “exam” or “payment”.")}
          </div>
          {hiddenMatches && (
            <button
              type="button"
              className="help-center__jump"
              onClick={() => {
                setLinkedOnly(false);
                search.current?.focus();
              }}
            >
              Turn off the page filter
            </button>
          )}
          {searching && resultCount > 0 && (
            <button
              type="button"
              className="help-center__jump"
              onClick={() => firstGuide.current?.focus()}
            >
              Jump to first guide
            </button>
          )}
          {isWorkspace && (
            <div className="help-center__controls">
              <label>
                <input
                  type="checkbox"
                  checked={linkedOnly}
                  onChange={(event) => setLinkedOnly(event.target.checked)}
                />
                Only guides with links to my pages
              </label>
              {onOpenReviews && (
                <button type="button" onClick={onOpenReviews}>
                  <ClipboardCheck size={17} aria-hidden="true" />
                  Answer disputes
                </button>
              )}
              {onOpenSupport && (
                <button type="button" onClick={onOpenSupport}>
                  <LifeBuoy size={17} aria-hidden="true" />
                  Support requests
                </button>
              )}
              <a href="/help#contact-support" target="_blank" rel="noopener noreferrer">
                Support options (new tab)
              </a>
            </div>
          )}
        </div>
        {!isWorkspace && (
          <section aria-label="Find an answer" className="help-center__quick">
            <h2>Common searches</h2>
            <div role="group" aria-label="Quick guide searches">
              {["Password reset", "Exam history", "Join a classroom"].map(
                (term) => (
                  <button
                    type="button"
                    key={term}
                    aria-pressed={query === term.toLowerCase()}
                    onClick={() => {
                      setQuery(term.toLowerCase());
                      search.current?.focus();
                    }}
                  >
                    {term}
                  </button>
                ),
              )}
            </div>
            {searching && topics[0] && (
              <a href={`#${topics[0].id}`}>{topics[0].title}</a>
            )}
            <a href="#contact-support">
              <Mail size={15} aria-hidden="true" />
              {supportEmail ? "Support contact" : "Support options"}
            </a>
          </section>
        )}
      </header>
      {!searching && !linkedOnly && role && onNavigate && (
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
      {resultCount > 0 && !searching && (
        <nav
          className={
            "help-center__topics" + (isWorkspace ? "" : " " + styles.helpTiles)
          }
          aria-label="Help topics"
        >
          {topics.map(({ id, title, guides }) => {
            const Icon = HELP_ICONS[id] ?? CircleHelp;
            return (
              <a
                href={`#${id}`}
                key={id}
                className={isWorkspace ? undefined : styles.helpTile}
              >
                {isWorkspace && !showTopicDetails ? (
                  <Icon size={17} aria-hidden="true" />
                ) : (
                  <span className={isWorkspace ? "help-center__topic-icon" : styles.icon}>
                    <Icon size={20} aria-hidden="true" />
                  </span>
                )}
                <span>
                  {title}
                  {showTopicDetails && (
                    <small>
                      {guides.length} {guides.length === 1 ? "guide" : "guides"}
                    </small>
                  )}
                </span>
              </a>
            );
          })}
        </nav>
      )}

      {topics.map(({ id, title, guides }, topicIndex) => (
        <section
          tabIndex={-1}
          id={id}
          key={id}
          data-platinum-surface={isWorkspace ? undefined : "card"}
        >
          <div className="help-center__topic-heading">
            <TopicTitle>{title}</TopicTitle>
            <button type="button" className="help-center__jump" onClick={() => search.current?.focus()}>
              Back to search
            </button>
          </div>
          {guides.map(
            (
              guide,
              guideIndex,
            ) => {
              const { question, answer, publicLink } = guide;
              const action = guideDestination(guide, role, pages);
              return (
                <details key={question}>
                  <summary
                    ref={
                      topicIndex === 0 && guideIndex === 0
                        ? firstGuide
                        : undefined
                    }
                  >
                    {question}
                  </summary>
                  <p>{answer}</p>
                  {!isWorkspace && publicLink && (
                    <a className="help-center__public-link" href={publicLink.href}>
                      {publicLink.label}
                      <ArrowRight size={15} aria-hidden="true" />
                    </a>
                  )}
                  {action && onNavigate && (
                    <button
                      className="btn secondary small"
                      type="button"
                      onClick={() => onNavigate(action.id)}
                    >
                      Go to {action.label}{" "}
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  )}
                </details>
              );
            },
          )}
        </section>
      ))}
      {!isWorkspace && (
        <section
          tabIndex={-1}
          id="contact-support"
          className="help-center__contact"
          data-platinum-surface="card"
        >
          <h2 className={styles.helpHeading}>
            <Mail size={21} aria-hidden="true" />{" "}
            {supportEmail ? "Contact support" : "Support options"}
          </h2>
          <p>
            Signed in? Open Help &amp; guides in your workspace and choose Support
            requests to report a problem or check a reply.
          </p>
          {supportEmail ? (
            <>
              <p>
                Email <a href={`mailto:${supportEmail}`}>{supportEmail}</a> for
                account, classroom or payment help.
              </p>
              <p>
                Include the affected account email and a short description. For
                payment questions, include the order reference from your billing
                history. Keep passwords, verification links and card details
                private.
              </p>
            </>
          ) : (
            <p>
              No support email is listed here. For enrollment or feedback,
              contact your instructor. For account access, use the recovery
              options on the sign-in screen.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
