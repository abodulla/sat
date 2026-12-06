"use client";
import { BookOpen, Brain, MessageCircle, Target } from "lucide-react";
import { Head, Note } from "./shared";

const learningSteps = [
  {
    title: "Set a baseline",
    detail:
      "Take an official practice test in Bluebook, then record the Reading & Writing and Math scores in Score Progress. Use the score report to choose one or two topics to work on.",
  },
  {
    title: "Practice with a purpose",
    detail:
      "Choose a domain and skill in Practice. Use Lessons for a worked example and two checks, then try a drill at an appropriate difficulty. Explain your reasoning before you look at each review.",
  },
  {
    title: "Turn errors into a review list",
    detail:
      "Read the explanation, identify the step you missed, and save the question. Group saved questions into your own review lists and revisit them after a few days.",
  },
  {
    title: "Space your work",
    detail:
      "Schedule small sessions in Calendar. Set a realistic daily goal, alternate topics, and compare the practice time you actually complete with your goal.",
  },
  {
    title: "Build pacing gradually",
    detail:
      "Use compact practice to rehearse module transitions. Take a full-length attempt to practice the four timed modules and the scheduled break. Choose adaptive-difficulty practice to try a second module selected from your first-module performance, or use Bluebook for official SAT practice tests.",
  },
];
export function MethodologyPanel({
  onAskTutor,
}: {
  onAskTutor: (context: "studio" | "methodology") => void;
}) {
  return (
    <>
      <Head
        title="SAT Study Guide"
        description="A practical routine for setting a baseline, practicing skills, reviewing mistakes, and building confidence with timing."
      />
      <div className="academy-two">
        <section className="card">
          <div className="card-title">
            <h3>
              <Brain size={19} /> Learn, review, repeat
            </h3>
          </div>
          <div className="academy-stack">
            {learningSteps.map((step, index) => (
              <article className="academy-planner-item" key={step.title}>
                <span className="academy-plan-number">{index + 1}</span>
                <div>
                  <h4>{step.title}</h4>
                  <p className="muted">{step.detail}</p>
                </div>
              </article>
            ))}
          </div>
          <button
            className="btn primary"
            onClick={() => onAskTutor("methodology")}
          >
            <MessageCircle size={17} /> Ask about your study routine
          </button>
        </section>
        <div className="academy-stack">
          <section className="card">
            <div className="card-title">
              <h3>
                <Target size={18} /> Understand your results
              </h3>
            </div>
            <p className="muted">
              Practice and mock results show the percentage of questions
              answered correctly. They are not official SAT scores. Record a
              scaled SAT score only from an official test report.
            </p>
            <Note>
              Review a mistake by asking: What was the question testing? Which
              evidence or calculation supports the answer? What will I do
              differently next time?
            </Note>
          </section>
          <section className="card">
            <div className="card-title">
              <h3>
                <BookOpen size={18} /> Real SAT practice
              </h3>
            </div>
            <p className="muted">
              Use College Board’s official resources for real SAT practice
              tests. SAT Studio also provides SAT-style practice questions.
            </p>
            <div className="academy-stack">
              <a
                className="btn secondary"
                href="https://satsuite.collegeboard.org/practice/practice-tests/bluebook"
                target="_blank"
                rel="noopener noreferrer"
              >
                Official Bluebook practice
              </a>
              <a
                className="btn ghost"
                href="https://satsuite.collegeboard.org/practice/practice-tests"
                target="_blank"
                rel="noopener noreferrer"
              >
                Official practice tests and paper resources
              </a>
              <a
                className="btn ghost"
                href="https://satsuite.collegeboard.org/practice/student-question-bank"
                target="_blank"
                rel="noopener noreferrer"
              >
                College Board Student Question Bank
              </a>
              <a
                className="btn ghost"
                href="https://www.khanacademy.org/test-prep/digital-sat"
                target="_blank"
                rel="noopener noreferrer"
              >
                Official SAT Prep on Khan Academy
              </a>
            </div>
          </section>
          <section className="card">
            <h3>Need help with SAT Studio?</h3>
            <p className="muted">
              Ask how to save questions, plan study time, request classroom
              access, or review your results.
            </p>
            <button className="btn ghost" onClick={() => onAskTutor("studio")}>
              <MessageCircle size={16} /> Ask about SAT Studio
            </button>
          </section>
        </div>
      </div>
    </>
  );
}
