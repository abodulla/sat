"use client";

import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardCheck,
  FileCheck2,
  GraduationCap,
  School,
  ShieldCheck,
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

const learnerFeatures = [
  {
    icon: FileCheck2,
    title: "Timed SAT exam practice",
    description:
      "Work through SAT-style practice modules, manage your time, and return to saved attempts.",
  },
  {
    icon: BrainCircuit,
    title: "Mistake-to-Mastery",
    description:
      "Understand why an answer was missed, revisit the concept, and try a related question.",
  },
  {
    icon: Target,
    title: "Study planning",
    description:
      "Turn completed work into focused tasks and organize what to study next.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Progress insights",
    description:
      "Review saved results and see which skills need more practice.",
  },
] as const;

const formatModules = [
  { title: "Reading & Writing 1", questions: "27 questions", time: "32 minutes" },
  { title: "Reading & Writing 2", questions: "27 questions", time: "32 minutes" },
  { title: "Scheduled break", questions: "Before Math", time: "10 minutes" },
  { title: "Math 1", questions: "22 questions", time: "35 minutes" },
  { title: "Math 2", questions: "22 questions", time: "35 minutes" },
] as const;

export function PublicLandingPage({
  onSignIn,
  onRegister,
}: PublicLandingPageProps) {
  return (
    <div className="public-landing" id="home">
      <a className="public-skip" href="#public-main">Skip to main content</a>
      <PublicWebsiteHeader onSignIn={onSignIn} onRegister={onRegister} />
      <main id="public-main" className="public-main">
        <section className="public-hero" aria-labelledby="public-hero-title">
          <div className="public-hero__copy">
            <h1 id="public-hero-title">
              Digital SAT practice, <span>review and planning</span>
            </h1>
            <p>
              Practice Reading &amp; Writing and Math, take timed exams and build a study plan from your results.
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
          <div className="public-journey" aria-label="SAT Studio study cycle preview">
            <div className="public-journey__intro"><h2>Your study cycle</h2></div>
            <ol className="public-journey__steps">
              <li><div className="public-journey__step-icon"><BookOpen size={20} /></div><div><strong>Work on a skill</strong><span>Choose Reading & Writing or Math</span></div></li>
              <li><div className="public-journey__step-icon"><ClipboardCheck size={20} /></div><div><strong>Review your answers</strong><span>Read explanations and identify gaps</span></div></li>
              <li><div className="public-journey__step-icon"><CalendarDays size={20} /></div><div><strong>Set the next task</strong><span>Organize lessons and study sessions</span></div></li>
              <li><div className="public-journey__step-icon"><FileCheck2 size={20} /></div><div><strong>Check what changed</strong><span>Compare saved attempts and skill results</span></div></li>
            </ol>
            <div className="public-journey__note">
              <ShieldCheck size={17} aria-hidden="true" />
              Your personal dashboard is available after sign-in.
            </div>
          </div>
        </section>

        <section className="public-section" id="digital-sat" aria-labelledby="public-digital-title">
          <div className="public-section__lead">
            <div>
              <span className="public-kicker">THE DIGITAL SAT</span>
              <h2 id="public-digital-title">Exam-style practice in a focused setting</h2>
              <p>
                Complete timed Reading & Writing and Math modules with question
                navigation, review flags, and confirmed answer saves.
              </p>
            </div>
            <button type="button" className="public-button public-button--outline" onClick={onSignIn}>
              Sign in to view exams <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
          <div className="public-exam-grid">
            {formatModules.map((module) => (
              <article className="public-exam-module" key={module.title}>
                <h3>{module.title}</h3>
                <p>{module.questions}</p>
                <strong>{module.time}</strong>
              </article>
            ))}
          </div>
          <p className="public-disclaimer">
            SAT Studio uses SAT-style practice questions. It is not Bluebook,
            does not provide official SAT scores, and is not affiliated with College Board.
          </p>
        </section>

        <section className="public-section" id="students" aria-labelledby="public-student-title">
          <div className="public-section__lead">
            <div>
              <span className="public-kicker">FOR STUDENTS</span>
              <h2 id="public-student-title">Your study tools, working together</h2>
              <p>Keep exam attempts, saved questions, lessons, and next steps in one place.</p>
            </div>
          </div>
          <div className="public-feature-grid">
            {learnerFeatures.map((feature) => (
              <PublicFeatureCard key={feature.title} {...feature} />
            ))}
          </div>
        </section>

        <section className="public-section public-section--roles" id="teachers" aria-labelledby="public-teachers-title">
          <div className="public-section__lead">
            <div>
              <span className="public-kicker">FOR INSTRUCTORS</span>
              <h2 id="public-teachers-title">Teach from one organized classroom</h2>
              <p>
                Approved instructors manage classes, assignments, grading, and
                learner progress through tools reserved for their own classrooms.
              </p>
            </div>
          </div>
          <div className="public-role-grid">
            <PublicFeatureCard icon={School} title="Classroom management"
              description="Organize your classes, review enrollment requests, and keep teaching materials together." />
            <PublicFeatureCard icon={GraduationCap} title="Assignments and grading"
              description="Build original assessments, review submissions, and give students actionable feedback." />
            <PublicFeatureCard icon={Users} title="Student support"
              description="Use authorized class results to identify topics that may need another explanation." />
          </div>
        </section>

        <section className="public-section" id="families" aria-labelledby="public-family-title">
          <div className="public-section__lead">
            <div>
              <span className="public-kicker">PARENT AND CENTER ACCESS</span>
              <h2 id="public-family-title">Stay informed without crossing privacy boundaries</h2>
              <p>
                Students approve parent connections. Instructors approve learning center access and any classroom management.
              </p>
            </div>
          </div>
          <div className="public-role-grid public-role-grid--two">
            <PublicFeatureCard icon={Users} title="Parent access"
              description="Review shared progress and study schedules. Classroom assignments require separate consent." />
            <PublicFeatureCard icon={School} title="Learning center access"
              description="Coordinate with approved instructors and manage enrollment, schedules and attendance in approved classrooms." />
          </div>
        </section>

        <section className="public-end" id="resources">
          <div>
            <h2>Start preparing for the SAT</h2>
            <p>Create an account to choose your role, or sign in to return to your workspace.</p>
          </div>
          <div className="public-end__actions">
            <button type="button" className="public-button public-button--primary" onClick={onRegister}>
              Create an account <ArrowRight size={17} aria-hidden="true" />
            </button>
            <button type="button" className="public-button public-button--outline" onClick={onSignIn}>
              Sign in
            </button>
          </div>
        </section>
      </main>

      <PublicWebsiteFooter />
    </div>
  );
}
