"use client";
import { useLanguage } from "@/features/studio/Language";
import {
  ArrowRight,
  ClipboardCheck,
  CreditCard,
  LockKeyhole,
} from "lucide-react";
import { PublicHeroVisual } from "@/components/molecules/PublicVisual";
import styles from "@/components/molecules/PublicVisual.module.css";
import { PlatinumPublicPreview } from "@/components/molecules/PlatinumPublicPreview";
import {
  POLICY_ICONS,
  PUBLIC_HEROES,
} from "@/features/marketing/publicVisualContent";
import { PublicWebsiteFooter } from "@/components/organisms/PublicWebsiteFooter";
import { PublicWebsiteHeader } from "@/components/organisms/PublicWebsiteHeader";
import {
  LAUNCH_PAGES,
  type LaunchPage,
} from "@/features/marketing/launchContent";

export function LaunchContent({ launchPage }: { launchPage: LaunchPage }) {
  const { t: ui, language } = useLanguage();
  const page = LAUNCH_PAGES[launchPage];

  return (
    <div className="public-landing public-information-page" {...language}>
      <a className="public-skip" href="#public-main">
        {ui("Skip to main content")}
      </a>
      <PublicWebsiteHeader activePath={`/${launchPage}`} />
      <main id="public-main" className="public-main" tabIndex={-1}>
        <PublicHeroVisual
          title={ui(page.title)}
          lead={ui(page.intro)}
          {...PUBLIC_HEROES[launchPage]}
          eyebrow={ui(PUBLIC_HEROES[launchPage].eyebrow)}
          preview={<PlatinumPublicPreview pageKey={launchPage} />}
          previewLabel={ui(
            launchPage === "pricing" ? "Planned offers" : "Overview",
          )}
          actions={
            <a
              className="public-button public-button--outline public-button--large"
              href={
                launchPage === "pricing"
                  ? "#planned-passes"
                  : "#policy-contents"
              }
            >
              {ui(
                launchPage === "pricing"
                  ? "Compare planned passes"
                  : "Read full details",
              )}{" "}
              <ArrowRight size={16} aria-hidden="true" />
            </a>
          }
        />
        {launchPage === "pricing" ? (
          <section
            className={styles.section}
            id="planned-passes"
            aria-labelledby="planned-passes-title"
          >
            <div className={styles.heading}>
              <CreditCard size={24} aria-hidden="true" />
              <h2 id="planned-passes-title">{ui("Compare planned passes")}</h2>
            </div>
            <p className={styles.notice}>
              <LockKeyhole size={18} aria-hidden="true" />
              {ui(
                "Checkout is in testing. Live purchases are closed; the prices shown are planned offers.",
              )}
            </p>
            <div className={styles.grid}>
              {LAUNCH_PAGES.pricing.sections
                .slice(0, 2)
                .map(({ title, body }, index) => {
                  const name = title;
                  return (
                    <article
                      className={
                        styles.card + (index === 1 ? " " + styles.teal : "")
                      }
                      data-platinum-surface="card"
                      key={title}
                    >
                      <div className={styles.top}>
                        <span className={styles.icon}>
                          <CreditCard size={22} aria-hidden="true" />
                        </span>
                        <span className={styles.kicker}>
                          {ui("Prepaid · planned")}
                        </span>
                      </div>
                      <h3>{ui(name)}</h3>
                      <div
                        className={
                          styles.panel + (index === 1 ? " " + styles.teal : "")
                        }
                      >
                        <div className={styles.statGrid}>
                          <div className={styles.stat}>
                            <strong>{index === 1 ? "3" : "1"}</strong>
                            <span>
                              {ui(
                                index === 1
                                  ? "Written reviews"
                                  : "Written review",
                              )}
                            </span>
                          </div>
                          <div className={styles.stat}>
                            <strong>{index === 1 ? "90" : "30"}</strong>
                            <span>{ui("Days")}</span>
                          </div>
                        </div>
                      </div>
                      <p>{ui(body)}</p>
                      <p className={styles.notice}>
                        <LockKeyhole size={16} aria-hidden="true" />
                        {ui("Live purchases closed")}
                      </p>
                    </article>
                  );
                })}
            </div>
            <section
              className={styles.section}
              aria-labelledby="review-includes-title"
            >
              <div className={styles.heading}>
                <ClipboardCheck size={24} aria-hidden="true" />
                <h2 id="review-includes-title">
                  {ui(LAUNCH_PAGES.pricing.sections[2].title)}
                </h2>
              </div>
              <div className={styles.card} data-platinum-surface="card">
                <div className={styles.statGrid}>
                  <div className={styles.stat}>
                    <strong>2</strong>
                    <span>{ui("Skills to focus on")}</span>
                  </div>
                  <div className={styles.stat}>
                    <strong>{ui("7 days")}</strong>
                    <span>{ui("Practice plan")}</span>
                  </div>
                </div>
                <p>{ui(LAUNCH_PAGES.pricing.sections[2].body)}</p>
              </div>
            </section>
          </section>
        ) : (
          <div className={styles.policyLayout} id="policy-contents">
            <nav
              className={styles.policyNav}
              data-platinum-surface="card"
              aria-label={ui("On this page")}
            >
              <strong>{ui("On this page")}</strong>
              {page.sections.map(({ title }, index) => (
                <a key={title} href={`#policy-${index + 1}`}>
                  {ui(title)}
                </a>
              ))}
            </nav>
            <div className={styles.policyContent}>
              {page.sections.map(({ title, body }, index) => {
                const Icon = POLICY_ICONS[index % POLICY_ICONS.length];
                return (
                  <section
                    className={styles.policy}
                    data-platinum-surface="card"
                    key={title}
                    id={`policy-${index + 1}`}
                    aria-labelledby={`policy-title-${index + 1}`}
                  >
                    <span className={styles.icon}>
                      <Icon size={20} aria-hidden="true" />
                    </span>
                    <div>
                      <h2 id={`policy-title-${index + 1}`}>{ui(title)}</h2>
                      <p>{ui(body)}</p>
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        )}
        <nav className="public-related" aria-label={ui("Support")}>
          <a
            className="public-button public-button--outline"
            href="/help#contact-support"
          >
            {ui("Help and support")}
          </a>
        </nav>
      </main>
      <PublicWebsiteFooter />
    </div>
  );
}
