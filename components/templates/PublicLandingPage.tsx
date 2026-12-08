"use client";

import {
  ArrowRight,
  BookOpen,
  Calculator,
  Coffee,
} from "lucide-react";
import { PublicWebsiteHeader } from "@/components/organisms/PublicWebsiteHeader";
import { PublicWebsiteFooter } from "@/components/organisms/PublicWebsiteFooter";
import { VisualFeatureCard, VisualPanel } from "@/components/molecules/PublicVisual";
import styles from "@/components/molecules/PublicVisual.module.css";
import { HOME_FEATURES, PUBLIC_HEROES } from "@/features/marketing/publicVisualContent";

type PublicLandingPageProps = {
  onSignIn: () => void;
  onRegister: () => void;
};

const formatModules = [
  { icon: BookOpen, title: "Reading & Writing 1", questions: "27 questions", time: "32 min" },
  { icon: BookOpen, title: "Reading & Writing 2", questions: "27 questions", time: "32 min" },
  { icon: Coffee, title: "Scheduled break", questions: "Before Math", time: "10 min", isBreak: true },
  { icon: Calculator, title: "Math 1", questions: "22 questions", time: "35 min" },
  { icon: Calculator, title: "Math 2", questions: "22 questions", time: "35 min" },
];

export function PublicLandingPage({
  onSignIn,
  onRegister,
}: PublicLandingPageProps) {
  return (
    <div className="public-landing public-home" id="home">
      <a className="public-skip" href="#public-main">Skip to main content</a>
      <PublicWebsiteHeader onSignIn={onSignIn} onRegister={onRegister} />
      <main id="public-main" tabIndex={-1}>
        <div className="public-home-hero">
          <section className="public-main public-hero" aria-labelledby="public-hero-title">
            <div className="public-hero__copy">
              <p className="public-hero__label">Digital SAT preparation</p>
              <h1 id="public-hero-title">
                Make your next <span>study session count.</span>
              </h1>
              <p>
                Practice Reading &amp; Writing and Math, learn from missed questions,
                and build a study plan from your results.
              </p>
              <div className="public-hero__actions">
                <button type="button" className="public-button public-button--primary public-button--large" onClick={onRegister}>
                  Create an account <ArrowRight size={18} aria-hidden="true" />
                </button>
                <a href="/digital-sat" className="public-button public-button--outline public-button--large">
                  Explore the Digital SAT
                </a>
              </div>
            </div>

            <div className={styles.heroFrame + " " + styles.homePreview}>
              <VisualPanel visual={PUBLIC_HEROES.home.visual} />
              <div className={styles.heroLabel}><span>SAT Studio · Study workspace</span><span>Illustrative preview</span></div>
            </div>
          </section>
        </div>

        <div className="public-main">
          <section className="public-section" id="digital-sat" aria-labelledby="public-digital-title">
            <div className="public-section__lead">
              <div>
                <h2 id="public-digital-title">Practice the Digital SAT format</h2>
                <p>Work through 98 questions across four timed modules with a scheduled break before Math.</p>
              </div>
              <a className="public-text-link" href="/digital-sat">
                See the exam format <ArrowRight size={17} aria-hidden="true" />
              </a>
            </div>
            <ol className="public-exam-grid">
              {formatModules.map(({ icon: Icon, title, questions, time, isBreak }) => (
                <li className={`public-exam-module${isBreak ? " public-exam-module--break" : ""}`} key={title}>
                  <div className="public-exam-module__meta">
                    <Icon size={19} aria-hidden="true" />
                    <strong>{time}</strong>
                  </div>
                  <h3>{title}</h3>
                  <p>{questions}</p>
                </li>
              ))}
            </ol>
            <p className="public-disclaimer">
              SAT Studio practice results reflect your performance on practice questions.
              Official SAT scores come from College Board.
            </p>
          </section>

          <section className="public-section" id="students" aria-labelledby="public-student-title">
            <div className="public-section__lead">
              <div>
                <h2 id="public-student-title">From practice to a plan</h2>
                <p>Keep your exam attempts, saved questions, lessons, and next steps together.</p>
              </div>
              <a href="/students" className="public-text-link">
                Explore student tools <ArrowRight size={17} aria-hidden="true" />
              </a>
            </div>
            <p className={styles.note}>Illustrations are examples, not live student records.</p>
            <div className={styles.grid}>
              {HOME_FEATURES.map((feature) => <VisualFeatureCard key={feature.title} {...feature} />)}
            </div>
          </section>

          <section className="public-section" aria-labelledby="public-audience-title">
            <div className="public-section__lead">
              <div><h2 id="public-audience-title">A workspace for everyone supporting your learning</h2><p>Separate tools, connected through approved access.</p></div>
            </div>
            <div className={styles.grid + " " + styles.reverse}>
              <div id="teachers" className={styles.cardSlot}>
                <VisualFeatureCard title="For instructors" body="Manage your classrooms, build assignments, and give students feedback." feature={{ category: "Instructor workspace", visual: PUBLIC_HEROES.teachers.visual, action: { label: "Explore instructor tools", href: "/teachers" } }} />
              </div>
              <div id="families" className={styles.cardSlot}>
                <VisualFeatureCard title="For parents and learning centers" body="Parents follow student-approved progress. Learning centers coordinate with instructors and manage approved classrooms." feature={{ category: "Connected learning", visual: PUBLIC_HEROES.families.visual, action: { label: "See how access works", href: "/families" } }} />
              </div>
            </div>
          </section>

          <section className="public-end" id="resources" aria-labelledby="public-resources-title">
            <div>
              <h2 id="public-resources-title">Study resources and help</h2>
              <p>Find official SAT resources and guides to using SAT Studio.</p>
            </div>
            <div className="public-end__actions">
              <a className="public-button public-button--primary" href="/resources">Browse study resources</a>
              <a className="public-button public-button--outline" href="/help">Search help guides</a>
            </div>
          </section>
        </div>
      </main>
      <PublicWebsiteFooter />
    </div>
  );
}
