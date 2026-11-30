import { ArrowRight, ExternalLink, ShieldCheck } from "lucide-react";
import { PublicWebsiteHeader } from "@/components/organisms/PublicWebsiteHeader";
import { PublicWebsiteFooter } from "@/components/organisms/PublicWebsiteFooter";
import {
  PUBLIC_PAGES,
  type PublicPageKey,
} from "@/features/marketing/publicContent";

/** Structured long-form pages share a visual system but own their editorial copy. */
export function PublicInformationPage({ pageKey }: { pageKey: PublicPageKey }) {
  const page = PUBLIC_PAGES[pageKey];

  return (
    <div className="public-landing public-information-page">
      <a className="public-skip" href="#public-main">Skip to main content</a>
      <PublicWebsiteHeader activePath={"/" + pageKey} />
      <main id="public-main" className="public-main">
        <section className="public-detail-hero" aria-labelledby="public-detail-title">
          <div className="public-detail-hero__copy">
            <span className="public-kicker">{page.eyebrow}</span>
            <h1 id="public-detail-title">{page.title}</h1>
            <p>{page.lead}</p>
            <div className="public-hero__actions">
              <a className="public-button public-button--primary public-button--large" href="/?entry=register">
                Start with SAT Studio <ArrowRight size={17} aria-hidden="true" />
              </a>
              <a className="public-button public-button--outline public-button--large" href="#page-content">
                Explore this page
              </a>
            </div>
          </div>
          <aside className="public-detail-hero__aside" aria-label="At a glance">
            <span>AT A GLANCE</span>
            {page.facts.map(({ label, value }) => (
              <div className="public-detail-fact" key={label}>
                <small>{label}</small>
                <strong>{value}</strong>
              </div>
            ))}
          </aside>
        </section>

        <section className="public-detail-summary" id="page-content" aria-labelledby="public-detail-summary-title">
          <span className="public-kicker">THE BIG PICTURE</span>
          <h2 id="public-detail-summary-title">{page.summaryTitle}</h2>
          <p>{page.summary}</p>
        </section>

        <nav className="public-page-index" aria-label="Sections on this page">
          <strong>Explore</strong>
          {page.sections.map((section) => (
            <a key={section.id} href={"#" + section.id}>{section.title}</a>
          ))}
          <a href="#frequently-asked-questions">Common questions</a>
        </nav>

        {page.sections.map((section) => (
          <section className="public-detail-section" id={section.id} key={section.id}
            aria-labelledby={section.id + "-title"}>
            <div className="public-section__lead">
              <div>
                <span className="public-kicker">{section.eyebrow}</span>
                <h2 id={section.id + "-title"}>{section.title}</h2>
                <p>{section.description}</p>
              </div>
            </div>
            <div className="public-detail-card-grid">
              {section.cards.map((card) => (
                <article className="public-detail-card" key={card.title}>
                  {card.status && (
                    <span className="public-detail-card__status">{card.status}</span>
                  )}
                  <h3>{card.title}</h3>
                  <p>{card.body}</p>
                </article>
              ))}
            </div>
          </section>
        ))}

        {page.links && (
          <section className="public-detail-section" aria-labelledby="public-official-links">
            <span className="public-kicker">ADDITIONAL SOURCES</span>
            <h2 id="public-official-links">Reliable resources to explore</h2>
            <p className="public-section__description">
              These are external resources, not content or services owned by SAT Studio.
            </p>
            <div className="public-detail-card-grid">
              {page.links.map((link) => (
                <a className="public-detail-card public-resource-link" href={link.href}
                  key={link.href} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={17} aria-hidden="true" />
                  <h3>{link.label}</h3>
                  <p>{link.description}</p>
                  <span>Visit source</span>
                </a>
              ))}
            </div>
          </section>
        )}

        <section className="public-detail-section public-detail-faq" id="frequently-asked-questions"
          aria-labelledby="public-faq-title">
          <span className="public-kicker">PRACTICAL ANSWERS</span>
          <h2 id="public-faq-title">Frequently asked questions</h2>
          <div className="public-faq-list">
            {page.questions.map(({ question, answer }) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <aside className="public-detail-note">
          <ShieldCheck size={20} aria-hidden="true" />
          <p>{page.note}</p>
        </aside>

        <section className="public-end">
          <div>
            <span className="public-kicker">MORE TO EXPLORE</span>
            <h2>Keep exploring the SAT Studio experience.</h2>
            <p>See the related workflows or return to the homepage when you're ready.</p>
          </div>
          <div className="public-end__actions">
            {page.related.slice(0, 2).map((key) => (
              <a className="public-button public-button--outline" key={key} href={"/" + key}>
                {PUBLIC_PAGES[key].navLabel} <ArrowRight size={15} aria-hidden="true" />
              </a>
            ))}
            <a href="/" className="public-button public-button--primary">Home</a>
          </div>
        </section>
      </main>
      <PublicWebsiteFooter />
    </div>
  );
}
