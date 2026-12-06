"use client";

import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  CalendarDays,
  Calculator,
  ChartNoAxesCombined,
  ClipboardCheck,
  Coffee,
  FileCheck2,
  School,
  Target,
  Users,
} from "lucide-react";
import { PublicWebsiteHeader } from "@/components/organisms/PublicWebsiteHeader";
import { PublicWebsiteFooter } from "@/components/organisms/PublicWebsiteFooter";
import { PublicFeatureCard } from "@/components/molecules/PublicFeatureCard";

type PublicLandingPageProps = {
  onSignIn: () => void;
  onRegister: () => void;
};

const studySteps = [
  { icon: BookOpen, title: "Practice", detail: "Work on a skill or take a timed module." },
  { icon: ClipboardCheck, title: "Review", detail: "See what you missed and read the explanations." },
  { icon: CalendarDays, title: "Plan", detail: "Turn your results into your next study task." },
];

const learnerFeatures = [
  {
    icon: FileCheck2,
    title: "Timed exams",
    description: "Practice with the Digital SAT module structure, a timer, and review flags.",
  },
  {
    icon: BrainCircuit,
    title: "Mistake-to-Mastery",
    description: "Review a missed answer, revisit the concept, and try a related question.",
  },
  {
    icon: Target,
    title: "Study planner",
    description: "Schedule lessons and practice around the skills you want to improve.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Progress insights",
    description: "Compare saved results and see where more practice may help.",
  },
];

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

            <div className="public-study-card">
              <h2>Your study cycle</h2>
              <ol className="public-study-steps">
                {studySteps.map(({ icon: Icon, title, detail }) => (
                  <li key={title}>
                    <span className="public-study-steps__icon">
                      <Icon size={22} strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    <div>
                      <h3>{title}</h3>
                      <p>{detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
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
            <div className="public-feature-grid">
              {learnerFeatures.map((feature) => (
                <PublicFeatureCard key={feature.title} {...feature} />
              ))}
            </div>
          </section>

          <div className="public-section public-audience">
            <section className="public-audience__card" id="teachers" aria-labelledby="public-teachers-title">
              <School size={24} aria-hidden="true" />
              <h2 id="public-teachers-title">For instructors</h2>
              <p>Manage your classrooms, build assignments, and give students feedback.</p>
              <a className="public-text-link" href="/teachers">
                Explore instructor tools <ArrowRight size={17} aria-hidden="true" />
              </a>
            </section>
            <section className="public-audience__card" id="families" aria-labelledby="public-family-title">
              <Users size={24} aria-hidden="true" />
              <h2 id="public-family-title">For parents and learning centers</h2>
              <p>Parents follow student-approved progress. Learning centers coordinate with instructors and manage approved classrooms.</p>
              <a className="public-text-link" href="/families">
                See how access works <ArrowRight size={17} aria-hidden="true" />
              </a>
            </section>
          </div>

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
