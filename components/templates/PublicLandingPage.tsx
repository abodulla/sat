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
    title: "Timed SAT exam practice",
    description:
      "Work through original SAT-style modules, manage your time, and return to saved attempts.",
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
      "Review recorded results and skill patterns—never estimated or invented performance.",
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
              <span aria-hidden="true" /> A MORE CONNECTED WAY TO PREPARE FOR THE DIGITAL SAT
            </div>
            <h1 id="public-hero-title">
              Practice with purpose.<br /> Learn from every attempt.<br /> <span>Know what comes next.</span>
            </h1>
            <p>
              Prepare for Reading & Writing and Math with original questions,
              focused exam sessions, and clear follow-up steps. Keep personal
              study and classroom work in their proper places.
            </p>
            <div className="public-hero__actions">
              <button type="button" className="public-button public-button--primary public-button--large" onClick={onRegister}>
                Create an account <ArrowRight size={18} aria-hidden="true" />
              </button>
              <a href="/digital-sat" className="public-button public-button--outline public-button--large">
                Explore the Digital SAT
              </a>
            </div>
            <div className="public-hero__trust">
              <CheckCircle2 size={16} aria-hidden="true" />
              Private student records · Original SAT-style questions · No fabricated scores
            </div>
          </div>
          <div className="public-journey" aria-label="SAT Studio study cycle preview">
            <div className="public-journey__bar">
              <span>SAT STUDIO</span><span>YOUR STUDY CYCLE</span>
            </div>
            <div className="public-journey__intro">
              <span className="public-journey__badge">A focused study cycle</span>
              <h2>From practice to progress</h2>
              <p>Each next step is informed by work you have completed.</p>
            </div>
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
            SAT Studio uses independently written questions. It is not Bluebook,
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
              description="Organize your classes, review enrollment requests, and keep teaching materials together."
              label="Teaching tools" />
            <PublicFeatureCard icon={GraduationCap} title="Assignments and grading"
              description="Build original assessments, review submissions, and give students actionable feedback."
              label="Assessment tools" />
            <PublicFeatureCard icon={Users} title="Student support"
              description="Use authorized class results to identify topics that may need another explanation."
              label="Class insights" />
          </div>
        </section>

        <section className="public-section" id="families" aria-labelledby="public-family-title">
          <div className="public-section__lead">
            <div>
              <span className="public-kicker">PARENT AND CENTER ACCESS</span>
              <h2 id="public-family-title">Stay informed without crossing privacy boundaries</h2>
              <p>
                Separate parent and learning-center roles are available in the
                internal review build. Access depends on student or instructor
                approval, and hosted release checks are still pending.
              </p>
            </div>
          </div>
          <div className="public-role-grid public-role-grid--two">
            <PublicFeatureCard icon={Users} title="Parent access"
              description="Review approved learning summaries and task counts without seeing private answers or notes."
              label="Internal review build" />
            <PublicFeatureCard icon={School} title="Learning center access"
              description="View instructor-approved class summaries, activity totals, and scheduled sessions."
              label="Internal review build" />
          </div>
        </section>

        <section className="public-about-spotlight" id="about-studio" aria-labelledby="public-about-title">
          <div className="public-about-spotlight__copy">
            <span className="public-kicker">ABOUT SAT STUDIO</span>
            <h2 id="public-about-title">A clearer route from effort to improvement</h2>
            <p>
              SAT Studio is an independent educational software project that
              connects original SAT-style questions, useful feedback, and study
              planning. It is being built for students and educators who value
              clear information over crowded screens.
            </p>
            <a className="public-button public-button--outline" href="/about">
              About the project <ArrowRight size={16} aria-hidden="true" />
            </a>
          </div>
          <div className="public-about-spotlight__principles" aria-label="SAT Studio principles">
            <div><strong>Use completed work</strong><span>No fabricated scores, progress, or classroom activity.</span></div>
            <div><strong>Respect personal records</strong><span>Each role sees only information its permissions allow.</span></div>
            <div><strong>Verify before release</strong><span>Accessible screens, tested workflows, and reviewed changes.</span></div>
          </div>
        </section>

        <section className="public-end" id="resources">
          <div>
            <span className="public-kicker">READY TO BEGIN?</span>
            <h2>Give your next study session a clear purpose.</h2>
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
