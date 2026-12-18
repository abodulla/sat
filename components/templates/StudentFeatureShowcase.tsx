"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileCheck2,
  GraduationCap,
  ListChecks,
  LockKeyhole,
  RotateCcw,
  School,
  Target,
  type LucideIcon,
} from "lucide-react";
import { PUBLIC_PAGES } from "@/features/marketing/publicContent";
import type { Page } from "@/features/studio/model";
import styles from "./StudentFeatureShowcase.module.css";

type Preview = "practice" | "exam" | "planner" | "review" | "classroom" | "assignments";
type Feature = {
  category: string;
  description: string;
  icon: LucideIcon;
  preview: Preview;
  actions: readonly { label: string; view: Page }[];
};

const features: Record<string, Feature> = {
  "Practice a topic": {
    category: "Build a skill",
    description: "Choose a topic, set your difficulty, and learn from the answer explanations.",
    icon: Target,
    preview: "practice",
    actions: [{ label: "Open practice", view: "practice" }],
  },
  "Start with a timed exam": {
    category: "Test your pacing",
    description: "Work through timed modules and review your results before your next session.",
    icon: Clock3,
    preview: "exam",
    actions: [{ label: "Explore SAT exams", view: "exams" }],
  },
  "Study Planner": {
    category: "Make a routine",
    description: "Build a checklist and preview suggested study tasks before scheduling them.",
    icon: CalendarDays,
    preview: "planner",
    actions: [{ label: "Open study planner", view: "plan" }],
  },
  "Lessons and mistakes": {
    category: "Learn from errors",
    description: "Revisit missed questions, review the concept, and build your understanding.",
    icon: BookOpen,
    preview: "review",
    actions: [
      { label: "Explore lessons", view: "concepts" },
      { label: "Review mistakes", view: "mistakes" },
    ],
  },
  "Join a classroom": {
    category: "Learn together",
    description: "Use your instructor's class code and join once your enrollment is approved.",
    icon: School,
    preview: "classroom",
    actions: [{ label: "Open classrooms", view: "classrooms" }],
  },
  "Track assigned work": {
    category: "Stay on track",
    description: "Check deadlines, submit assignments, and view feedback separately from personal study.",
    icon: ClipboardCheck,
    preview: "assignments",
    actions: [{ label: "Open assignments", view: "student-assignments" }],
  },
};

function FeaturePreview({ kind }: { kind: Preview }) {
  const { t: ui } = useInterfaceLanguage();
  if (kind === "practice") {
    return (
      <div className={styles.mock}>
        <div className={styles.mockTitle}>{ui("Practice setup")} <Target size={15} /></div>
        <div className={styles.chips}>
          <span className={styles.chip + " " + styles.selected}>{ui("Math")}</span>
          <span className={styles.chip}>{ui("Algebra")}</span>
          <span className={styles.chip}>{ui("Medium")}</span>
        </div>
        <div className={styles.equation}>3x + 5 = 17</div>
        <div className={styles.answer}><CheckCircle2 size={14} /> {ui("x = 4 · Review explanation")}</div>
      </div>
    );
  }
  if (kind === "exam") {
    return (
      <div className={styles.mock + " " + styles.exam}>
        <div className={styles.mock}>
          <div className={styles.mockTitle}>{ui("Exam modules")} <FileCheck2 size={15} /></div>
          <div className={styles.modules}>
            <span className={styles.module + " " + styles.moduleActive}>{ui("R&W 1")}</span>
            <span className={styles.module}>{ui("R&W 2")}</span>
            <span className={styles.module}>{ui("Math 1")}</span>
            <span className={styles.module}>{ui("Math 2")}</span>
          </div>
          <span className={styles.chip}>{ui("Timed practice")}</span>
        </div>
        <div className={styles.timer}><strong>32:00</strong><span>{ui("Module 1")}</span></div>
      </div>
    );
  }
  if (kind === "planner") {
    return (
      <div className={styles.mock}>
        <div className={styles.mockTitle}>{ui("Example study week")} <CalendarDays size={15} /></div>
        <div className={styles.week}>
          {["Mon", "Tue", "Wed", "Thu", "Fri"].map((day, index) => (
            <div className={styles.day} key={day}>
              <span>{ui(day)}</span><i>{index % 2 === 0 ? <BookOpen size={13} /> : <span>—</span>}</i>
            </div>
          ))}
        </div>
        <div className={styles.miniRow}><ListChecks size={15} /><strong>{ui("Review algebra")}</strong><span>{ui("To do")}</span></div>
      </div>
    );
  }
  if (kind === "review") {
    return (
      <div className={styles.mock}>
        <div className={styles.mockTitle}>{ui("Mistake-to-Mastery")} <RotateCcw size={15} /></div>
        <div className={styles.miniRow}><RotateCcw className={styles.revisit} size={15} /><strong>{ui("Revisit a missed question")}</strong></div>
        <div className={styles.flow}><span>{ui("Review")}</span><ChevronRight size={12} /><span>{ui("Learn")}</span><ChevronRight size={12} /><span>{ui("Retry")}</span></div>
        <div className={styles.miniRow}><BookOpen size={15} /><strong>{ui("Related concept")}</strong></div>
      </div>
    );
  }
  if (kind === "classroom") {
    return (
      <div className={styles.mock}>
        <div className={styles.mockTitle}>{ui("Join your class")} <GraduationCap size={16} /></div>
        <div className={styles.code}>{ui("Class code")} <LockKeyhole size={15} /></div>
        <div className={styles.flow}><span>{ui("Request")}</span><ChevronRight size={12} /><span>{ui("Approval")}</span><ChevronRight size={12} /><span>{ui("Join")}</span></div>
        <div className={styles.miniRow}><School size={15} /><strong>{ui("Class materials & activities")}</strong></div>
      </div>
    );
  }
  return (
    <div className={styles.mock}>
      <div className={styles.mockTitle}>{ui("Example assignments")} <ClipboardCheck size={15} /></div>
      <div className={styles.miniRow}><Clock3 size={15} /><strong>{ui("Reading practice")}</strong><span>{ui("To do")}</span></div>
      <div className={styles.miniRow}><Check className={styles.correct} size={15} /><strong>{ui("Algebra quiz")}</strong><span>{ui("Submitted")}</span></div>
      <div className={styles.miniRow}><BookOpen size={15} /><strong>{ui("Teacher feedback")}</strong><span>{ui("Review")}</span></div>
    </div>
  );
}

export function StudentFeatureShowcase() {
  const { t: ui } = useInterfaceLanguage();
  return (
    <div>
      <p className={styles.previewNote}>{ui("Explore the tools in your student workspace. Illustrations are examples, not live student records.")}</p>
      {PUBLIC_PAGES.students.sections.map(({ id, title, cards }, index) => (
        <section
          className={styles.section + (index === 1 ? " " + styles.routine : index === 2 ? " " + styles.classrooms : "")}
          id={id}
          key={id}
          aria-labelledby={id + "-title"}
        >
          <div className={styles.heading}>
            <span className={styles.step} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
            <h2 id={id + "-title"}>{ui(title)}</h2>
          </div>
          <div className={styles.grid + (index === 1 ? " " + styles.reverse : "")}>
            {cards.map(({ title: cardTitle, body }) => {
              const feature = features[cardTitle];
              if (!feature) {
                return <article key={cardTitle} className={styles.card} data-platinum-surface="card"><h3>{ui(cardTitle)}</h3><p>{ui(body)}</p></article>;
              }
              const Icon = feature.icon;
              return (
                <article key={cardTitle} className={styles.card} data-platinum-surface="card">
                  <div className={styles.top}>
                    <span className={styles.icon}><Icon size={21} strokeWidth={1.8} aria-hidden="true" /></span>
                    <span className={styles.category}>{ui(feature.category)}</span>
                  </div>
                  <div>
                    <h3>{ui(cardTitle)}</h3>
                    <p>{ui(feature.description)}</p>
                  </div>
                  <div className={styles.visual} aria-hidden="true"><FeaturePreview kind={feature.preview} /></div>
                  <div className={styles.actions}>
                    {feature.actions.map(({ label, view }) => (
                      <a key={view} className={styles.link} href={"/?entry=login&view=" + view}>
                        {ui(label)}<ArrowRight size={16} aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
