"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { FamilySharing } from "@/features/marketing/FamilySharing";
import { ArrowRight, BookOpen, ShieldCheck } from "lucide-react";
import { StudentFeatureShowcase } from "./StudentFeatureShowcase";
import { PublicWebsiteHeader } from "@/components/organisms/PublicWebsiteHeader";
import { PublicWebsiteFooter } from "@/components/organisms/PublicWebsiteFooter";
import { PublicHeroVisual, VisualFeatureCard, VisualResourceLink, workspaceLink } from "@/components/molecules/PublicVisual";
import styles from "@/components/molecules/PublicVisual.module.css";
import { PlatinumPublicPreview } from "@/components/molecules/PlatinumPublicPreview";
import { PUBLIC_PAGES, type PublicPageKey } from "@/features/marketing/publicContent";
import { PUBLIC_FEATURES, PUBLIC_HEROES, RESOURCE_ICONS } from "@/features/marketing/publicVisualContent";

const secondary: Record<PublicPageKey, { label: string; href: string }> = {
  "digital-sat": { label: "Open SAT exams", href: workspaceLink("exams") },
  students: { label: "Open student workspace", href: workspaceLink("dashboard") },
  teachers: { label: "Explore classroom tools", href: "#teacher-authoring" },
  families: { label: "See how access works", href: "#parent-linking" },
  resources: { label: "Browse official resources", href: "#public-official-links" },
  about: { label: "Explore student tools", href: "/students" },
};

export function PublicInformationPage({ pageKey }: { pageKey: PublicPageKey }) {
  const { t: ui, language: pageLanguage } = useInterfaceLanguage();
  const page = PUBLIC_PAGES[pageKey];
  const hero = PUBLIC_HEROES[pageKey];
  const next = secondary[pageKey];
  return (
    <div className="public-landing public-information-page" {...pageLanguage}>
      <a className="public-skip" href="#public-main">{ui("Skip to main content")}</a>
      <PublicWebsiteHeader activePath={`/${pageKey}`} />
      <main id="public-main" className="public-main" tabIndex={-1}>
        <PublicHeroVisual title={ui(page.title)} lead={ui(page.lead)} {...hero} eyebrow={ui(hero.eyebrow)} preview={<PlatinumPublicPreview pageKey={pageKey} />} actions={<>
          <a className="public-button public-button--primary public-button--large" href="/?entry=register">{ui("Create account")} <ArrowRight size={17} aria-hidden="true" /></a>
          <a className="public-button public-button--outline public-button--large" href={next.href}>{ui(next.label)}</a>
        </>} />
        <nav className="public-page-index" id="page-content" aria-label={ui("Sections on this page")}>
          {page.sections.map(({ id, title }) => <a key={id} href={`#${id}`}>{ui(title)}</a>)}
          {pageKey==="families"&&<a href="#sharing-preview">{ui("Try sharing")}</a>}
          {page.links && <a href="#public-official-links">{ui("External resources")}</a>}
          {page.questions && <a href="#frequently-asked-questions">{ui("Common questions")}</a>}
        </nav>
        {pageKey==="families"&&<FamilySharing/>}
        {pageKey === "students" ? <StudentFeatureShowcase /> : <>
          <p className={styles.note}>{ui("Examples show how each tool works.")}</p>
          {page.sections.map(({ id, title, cards }, index) => (
            <section className={styles.section} id={id} key={id} aria-labelledby={`${id}-title`}>
              <div className={styles.heading}>
                <span className={styles.number} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                <h2 id={`${id}-title`}>{ui(title)}</h2>
              </div>
              <div className={styles.grid + " " + (cards.length === 3 ? styles.triple : index % 2 ? styles.reverse : "")}>
                {cards.map(({ title, body }) => PUBLIC_FEATURES[title]
                  ? <VisualFeatureCard key={title} title={ui(title)} body={ui(body)} feature={PUBLIC_FEATURES[title]} />
                  : <article className={styles.card} key={title}><h3>{ui(title)}</h3><p>{ui(body)}</p></article>)}
              </div>
            </section>
          ))}
        </>}
        {page.links && (
          <section className="public-detail-section" aria-labelledby="public-official-links">
            <div className={styles.heading}><BookOpen size={24} aria-hidden="true" /><h2 id="public-official-links">{ui("External resources")}</h2></div>
            <div className={styles.grid + " " + (page.links.length > 2 ? styles.quad : "")}>
              {page.links.map(({ href, label, description }, index) => <VisualResourceLink key={href} href={href} title={ui(label)} description={ui(description)} icon={RESOURCE_ICONS[index % RESOURCE_ICONS.length]} tone={index % 2 ? "teal" : "blue"} />)}
            </div>
          </section>
        )}
        {page.questions && (
          <section className="public-detail-section public-detail-faq" id="frequently-asked-questions" aria-labelledby="public-faq-title">
            <h2 id="public-faq-title">{ui("Common questions")}</h2>
            <div className="public-faq-list">
              {page.questions.map(({ question, answer }) => <details key={question}><summary>{ui(question)}</summary><p>{ui(answer)}</p></details>)}
            </div>
          </section>
        )}
        {page.note && <aside className="public-detail-note"><ShieldCheck size={20} aria-hidden="true" /><p>{ui(page.note)}</p></aside>}
        <nav className="public-related" aria-label={ui("Related pages")}>
          {page.related.map((key) => (
            <a key={key} className="public-button public-button--outline" href={`/${key}`}>
              {ui(PUBLIC_PAGES[key].navLabel)} <ArrowRight size={15} aria-hidden="true" />
            </a>
          ))}
          <a className="public-button public-button--outline" href="/help">{ui("Help & guides")}</a>
        </nav>
      </main>
      <PublicWebsiteFooter />
    </div>
  );
}
