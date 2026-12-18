import {useLanguage} from "@/features/studio/Language";
import { ArrowRight, CheckCircle2, ChevronRight, CircleDot, ExternalLink, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./PublicVisual.module.css";

export type Tone = "blue" | "teal" | "violet" | "amber" | "green";
export type Visual = {
  title: string;
  icon: LucideIcon;
  tone?: Tone;
  stats?: readonly (readonly [string, string])[];
  rows?: readonly (readonly [string, string])[];
  steps?: readonly string[];
  snippet?: readonly [string, string, string];
  bars?: readonly (readonly [string, number])[];
  graph?: boolean;
  timer?: readonly [string, string];
};
export type Feature = {
  category: string;
  visual: Visual;
  action?: { label: string; href: string };
};

const toneClass = (tone: Tone = "blue") => tone === "blue" ? "" : styles[tone];
export const workspaceLink = (view: string) => "/?entry=login&view=" + encodeURIComponent(view);

export function VisualPanel({ visual }: { visual: Visual }) {
  const { t: ui } = useLanguage();
  const Icon = visual.icon;
  return (
    <div className={styles.panel + " " + toneClass(visual.tone)} aria-hidden="true">
      <div className={styles.mock}>
        <div className={styles.mockTitle}>{ui(visual.title)}<Icon size={17} strokeWidth={1.8} /></div>
        {visual.stats && (
          <div className={styles.statGrid}>
            {visual.stats.map(([value, label]) => <div className={styles.stat} key={label}><strong>{ui(value)}</strong><span>{ui(label)}</span></div>)}
          </div>
        )}
        {visual.snippet && (
          <div className={styles.snippet} dir="ltr" lang="en">{visual.snippet[0]}<mark>{visual.snippet[1]}</mark>{visual.snippet[2]}</div>
        )}
        {visual.graph && (
          <svg viewBox="0 0 220 95" className={styles.graph} role="presentation">
            <path d="M20 8V78H211M20 55H211M20 32H211M65 8V78M110 8V78M155 8V78M200 8V78" stroke="var(--studio-border)" fill="none" strokeWidth="1" />
            <path d="M30 70L190 14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <circle cx="110" cy="42" r="5" fill="var(--studio-surface)" stroke="currentColor" strokeWidth="3" />
            <circle cx="155" cy="26.25" r="5" fill="var(--studio-surface)" stroke="currentColor" strokeWidth="3" />
          </svg>
        )}
        {visual.bars && (
          <div className={styles.chart}>
            {visual.bars.map(([label, value]) => <div className={styles.chartRow} key={label}><span>{ui(label)}</span><div className={styles.track}><i style={{ width: Math.max(0, Math.min(100, value)) + "%" }} /></div></div>)}
          </div>
        )}
        {visual.timer ? (
          <div className={styles.timerLayout}>
            <div>
              {visual.rows?.map(([label, status]) => <div className={styles.row} key={label}><CircleDot size={13}/><strong>{ui(label)}</strong><small>{ui(status)}</small></div>)}
            </div>
            <div className={styles.timer}><strong>{visual.timer[0]}</strong><span>{ui(visual.timer[1])}</span></div>
          </div>
        ) : visual.rows?.map(([label, status], index) => (
          <div className={styles.row} key={label}>{index === 0 ? <CheckCircle2 size={15} /> : <CircleDot size={14} />}<strong>{ui(label)}</strong><small>{ui(status)}</small></div>
        ))}
        {visual.steps && <div className={styles.flow}>{visual.steps.map((step, index) => (
          <div className={styles.flowItem} key={step}><span>{ui(step)}</span>{index < visual.steps!.length - 1 && <ChevronRight size={14}/>}</div>
        ))}</div>}
      </div>
    </div>
  );
}

export function VisualFeatureCard({ title, body, feature }: { title: string; body: string; feature: Feature }) {
  const { t: ui } = useLanguage();
  const Icon = feature.visual.icon;
  return (
    <article className={styles.card + " " + toneClass(feature.visual.tone)} data-platinum-surface="card">
      <div className={styles.top}><span className={styles.icon}><Icon size={21} aria-hidden="true" /></span><span className={styles.kicker}>{ui(feature.category)}</span></div>
      <div><h3>{ui(title)}</h3><p>{ui(body)}</p></div>
      <VisualPanel visual={feature.visual} />
      {feature.action && <a className={styles.action} href={feature.action.href}>{ui(feature.action.label)}<ArrowRight size={16} aria-hidden="true" /></a>}
    </article>
  );
}

export function PublicHeroVisual({ title, lead, eyebrow, visual, actions, preview, previewLabel = "Illustrative preview" }: { title: string; lead: string; eyebrow: string; visual: Visual; actions?: ReactNode; preview?: ReactNode; previewLabel?: string }) {
  const { t: ui } = useLanguage();
  const Icon = visual.icon;
  return (
    <section className={"public-detail-hero public-detail-hero--editorial " + styles.heroShell + " " + toneClass(visual.tone)} aria-labelledby="public-detail-title">
      <div className={styles.hero}>
        <div className={styles.heroCopy + " public-detail-hero__copy"}>
          <span className={styles.kicker}><Icon size={15} aria-hidden="true" />{ui(eyebrow)}</span>
          <h1 id="public-detail-title">{ui(title)}</h1>
          <p>{ui(lead)}</p>
          {actions && <div className={styles.heroActions}>{actions}</div>}
        </div>
        {preview ?? <div className={styles.heroFrame}>
          <VisualPanel visual={visual} />
          <div className={styles.heroLabel}><span>SAT Studio</span><span>{ui(previewLabel)}</span></div>
        </div>}
      </div>
    </section>
  );
}

export function VisualResourceLink({ title, description, href, icon: Icon, tone = "blue" }: { title: string; description: string; href: string; icon: LucideIcon; tone?: Tone }) {
  const { t: ui } = useLanguage();
  return <a className={styles.resource + " " + toneClass(tone)} data-platinum-surface="card" href={href}>
    <div className={styles.top}><span className={styles.icon}><Icon size={23} aria-hidden="true" /></span><span className={styles.kicker}>{ui("External resource")}</span></div>
    <div><h3>{ui(title)}</h3><p>{ui(description)}</p></div>
    <span className={styles.action}>{ui("Open resource")} <ExternalLink size={15} aria-hidden="true" /></span>
  </a>;
}
