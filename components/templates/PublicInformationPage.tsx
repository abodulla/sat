import { ArrowRight, ExternalLink } from "lucide-react";
import { StudentFeatureShowcase } from "./StudentFeatureShowcase";
import { PublicWebsiteHeader } from "@/components/organisms/PublicWebsiteHeader";
import { PublicWebsiteFooter } from "@/components/organisms/PublicWebsiteFooter";
import {
  PUBLIC_PAGES,
  type PublicPageKey,
} from "@/features/marketing/publicContent";

export function PublicInformationPage({ pageKey }: { pageKey: PublicPageKey }) {
  const page = PUBLIC_PAGES[pageKey];
  return (
    <div className="public-landing public-information-page">
      <a className="public-skip" href="#public-main">
        Skip to main content
      </a>
      <PublicWebsiteHeader activePath={`/${pageKey}`} />
      <main id="public-main" className="public-main" tabIndex={-1}>
        <section
          className="public-detail-hero public-detail-hero--editorial"
          aria-labelledby="public-detail-title"
        >
          <div className="public-detail-hero__copy">
            <h1 id="public-detail-title">{page.title}</h1>
            <p>{page.lead}</p>
            <a
              className="public-button public-button--primary public-button--large"
              href="/?entry=register"
            >
              Create account <ArrowRight size={17} aria-hidden="true" />
            </a>
          </div>
        </section>
        <nav
          className="public-page-index"
          id="page-content"
          aria-label="Sections on this page"
        >
          {page.sections.map(({ id, title }) => (
            <a key={id} href={`#${id}`}>
              {title}
            </a>
          ))}
          {page.links && (
            <a href="#public-official-links">External resources</a>
          )}
          {page.questions && (
            <a href="#frequently-asked-questions">Common questions</a>
          )}
        </nav>
        {pageKey === "students" ? <StudentFeatureShowcase /> : page.sections.map(({ id, title, cards }) => (
          <section
            className="public-detail-section"
            id={id}
            key={id}
            aria-labelledby={`${id}-title`}
          >
            <h2 id={`${id}-title`}>{title}</h2>
            <div className="public-detail-card-grid">
              {cards.map(({ title, body }) => (
                <article className="public-detail-card" key={title}>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </article>
              ))}
            </div>
          </section>
        ))}
        {page.links && (
          <section
            className="public-detail-section"
            aria-labelledby="public-official-links"
          >
            <h2 id="public-official-links">External resources</h2>
            <div className="public-detail-card-grid">
              {page.links.map(({ href, label, description }) => (
                <a
                  className="public-detail-card public-resource-link"
                  key={href}
                  href={href}
                >
                  <ExternalLink size={17} aria-hidden="true" />
                  <h3>{label}</h3>
                  <p>{description}</p>
                </a>
              ))}
            </div>
          </section>
        )}
        {page.questions && (
          <section
            className="public-detail-section public-detail-faq"
            id="frequently-asked-questions"
            aria-labelledby="public-faq-title"
          >
            <h2 id="public-faq-title">Common questions</h2>
            <div className="public-faq-list">
              {page.questions.map(({ question, answer }) => (
                <details key={question}>
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </section>
        )}
        {page.note && (
          <aside className="public-detail-note">
            <p>{page.note}</p>
          </aside>
        )}
        <nav className="public-related" aria-label="Related pages">
          {page.related.map((key) => (
            <a
              key={key}
              className="public-button public-button--outline"
              href={`/${key}`}
            >
              {PUBLIC_PAGES[key].navLabel}{" "}
              <ArrowRight size={15} aria-hidden="true" />
            </a>
          ))}
          <a className="public-button public-button--outline" href="/help">
            Help &amp; guides
          </a>
        </nav>
      </main>
      <PublicWebsiteFooter />
    </div>
  );
}
