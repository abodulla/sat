"use client";

import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCircle2,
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
    title: "SAT-style exam practice",
    description:
      "Take original SAT-length exercises, pause between sections, and return to saved work.",
  },
  {
    icon: BrainCircuit,
    title: "Mistake-to-Mastery",
    description:
      "Review real mistakes, revisit concepts, and try another targeted practice session.",
  },
  {
    icon: Target,
    title: "Study planning",
    description:
      "Turn your actual work into a study plan, review tasks, and follow progress over time.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Learning analytics",
    description:
      "See your recorded practice history and patterns without invented performance estimates.",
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
            <div className="public-eyebrow">
              <span aria-hidden="true" /> DESIGNED FOR THE DIGITAL SAT JOURNEY
            </div>
            <h1 id="public-hero-title">
              Better practice.<br/> Smarter progress.<br/> <span>Real confidence.</span>
            </h1>
            <p>
              One thoughtful SAT learning workspace for students, teachers, parents,
              and learning centers. Practice with purpose, learn from mistakes,
              and stay connected to your goals.
            </p>
            <div className="public-hero__actions">
              <button type="button" className="public-button public-button--primary public-button--large" onClick={onRegister}>
                Explore your workspace <ArrowRight size={18} aria-hidden="true" />
              </button>
              <a href="/digital-sat" className="public-button public-button--outline public-button--large">
                Explore Digital SAT
              </a>
            </div>
            <div className="public-hero__trust">
              <CheckCircle2 size={16} aria-hidden="true" />
              Private learner workspaces · Original practice questions · No sample scores
            </div>
          </div>
          <div className="public-journey" aria-label="SAT Studio learning flow preview">
            <div className="public-journey__bar">
              <span>SAT STUDIO</span><span>LEARNING WORKFLOW</span>
            </div>
            <div className="public-journey__intro">
              <span className="public-journey__badge">Your next step</span>
              <h2>From practice to progress</h2>
              <p>A clear path powered by your own completed work.</p>
            </div>
            <ol className="public-journey__steps">
              <li><div className="public-journey__step-icon"><BookOpen size={20} /></div><div><strong>Practice a skill</strong><span>Choose Reading & Writing or Math</span></div></li>
              <li><div className="public-journey__step-icon"><ClipboardCheck size={20} /></div><div><strong>Understand each answer</strong><span>Read explanations and identify gaps</span></div></li>
              <li><div className="public-journey__step-icon"><CalendarDays size={20} /></div><div><strong>Plan your next session</strong><span>Organize lessons and learning tasks</span></div></li>
              <li><div className="public-journey__step-icon"><FileCheck2 size={20} /></div><div><strong>Measure your practice</strong><span>Review saved exams and progress</span></div></li>
            </ol>
            <div className="public-journey__note">
              <ShieldCheck size={17} aria-hidden="true" />
              Your real dashboard appears after sign-in.
            </div>
          </div>
        </section>

        <section className="public-section" id="digital-sat" aria-labelledby="public-digital-title">
          <div className="public-section__lead">
            <div>
              <span className="public-kicker">THE DIGITAL SAT</span>
              <h2 id="public-digital-title">A dedicated examination experience</h2>
              <p>
                Work through Reading & Writing and Math in a focused screen with
                timing, review flags, answer navigation and server-confirmed saves.
              </p>
            </div>
            <button type="button" className="public-button public-button--outline" onClick={onSignIn}>
              View your exams <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
          <div className="public-exam-grid">
            {formatModules.map((module, index) => (
              <article className="public-exam-module" key={module.title}>
                <span>{index === 2 ? "BREAK" : "MODULE " + (index > 2 ? index : index + 1)}</span>
                <h3>{module.title}</h3>
                <p>{module.questions}</p>
                <strong>{module.time}</strong>
              </article>
            ))}
          </div>
          <p className="public-disclaimer">
            SAT Studio uses independently written practice questions. Its exam
            practice is not official Bluebook, official SAT scoring, or College Board software.
          </p>
        </section>

        <section className="public-section" id="students" aria-labelledby="public-student-title">
          <div className="public-section__lead">
            <div>
              <span className="public-kicker">FOR STUDENTS</span>
              <h2 id="public-student-title">One learning journey, connected tools</h2>
              <p>Keep your exam preparation, practice history and next steps together.</p>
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
              <h2 id="public-teachers-title">Teach from your own classroom workspace</h2>
              <p>
                Approved instructors manage classrooms, assignments, grading and
                learning progress through a private teaching workspace.
              </p>
            </div>
          </div>
          <div className="public-role-grid">
            <PublicFeatureCard icon={School} title="Classroom management"
              description="Own and organize your classrooms, review join requests and keep student work together."
              label="Instructor workspace" />
            <PublicFeatureCard icon={GraduationCap} title="Assignments and grading"
              description="Build original assessments, review student submissions and deliver feedback."
              label="Instructor workspace" />
            <PublicFeatureCard icon={Users} title="Student support"
              description="Use class performance to identify where an approved student may need more help."
              label="Instructor workspace" />
          </div>
        </section>

        <section className="public-section" id="families" aria-labelledby="public-family-title">
          <div className="public-section__lead">
            <div>
              <span className="public-kicker">CONNECTED WORKSPACES</span>
              <h2 id="public-family-title">Support for families and learning centers</h2>
              <p>
                The current SAT Studio review build includes separate parent and
                learning-center roles with in-app approval and private reporting.
                Both remain subject to final hosted security and release checks.
              </p>
            </div>
          </div>
          <div className="public-role-grid public-role-grid--two">
            <PublicFeatureCard icon={Users} title="Parent workspace"
              description="Child-approved connections, practice summaries and a privacy-first task-count calendar."
              label="Internal review build" />
            <PublicFeatureCard icon={School} title="Learning center workspace"
              description="Instructor-approved team links, class activity summaries and shared session dates."
              label="Internal review build" />
          </div>
        </section>

        <section className="public-about-spotlight" id="about-studio" aria-labelledby="public-about-title">
          <div className="public-about-spotlight__copy">
            <span className="public-kicker">ABOUT SAT STUDIO</span>
            <h2 id="public-about-title">A clearer way to prepare, practice and improve.</h2>
            <p>
              SAT Studio is an independent educational project designed to bring
              original SAT-style practice, thoughtful feedback and useful study
              planning into one connected workspace. We are building it for
              students and educators who value clarity over clutter.
            </p>
            <a className="public-button public-button--outline" href="/about">
              Learn about SAT Studio <ArrowRight size={16} aria-hidden="true" />
            </a>
          </div>
          <div className="public-about-spotlight__principles" aria-label="SAT Studio principles">
            <div><strong>Learn from real work</strong><span>No fabricated scores, progress or classroom activity.</span></div>
            <div><strong>Keep study personal</strong><span>Role-specific spaces and carefully scoped information.</span></div>
            <div><strong>Build for long-term quality</strong><span>Readable code, accessible screens and verified releases.</span></div>
          </div>
        </section>

        <section className="public-end" id="resources">
          <div>
            <span className="public-kicker">READY TO BEGIN?</span>
            <h2>Make your next study session count.</h2>
            <p>New students can create an account. Existing users can return to their private workspace.</p>
          </div>
          <div className="public-end__actions">
            <button type="button" className="public-button public-button--primary" onClick={onRegister}>
              Start learning <ArrowRight size={17} aria-hidden="true" />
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
