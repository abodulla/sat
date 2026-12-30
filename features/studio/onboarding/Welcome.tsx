"use client";
import { dynamicWorkspaceEnabled } from "@/lib/domain/workspace-experience";
import { displayDate } from "@/lib/client/format";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Moon, Sun, Target, UserRound } from "lucide-react";
import { SetupProgress } from "./SetupProgress";
import { PublicThemeToggle } from "@/components/organisms/PublicThemeToggle";
import { HybridBrand } from "@/components/atoms/HybridBrand";
import { useStudyCommitments } from "@/features/study/useStudyCommitments";
import type { WorkspaceTheme } from "@/features/dashboard/workspaceTheme";
import { MyPlanPanel } from "@/features/billing/MyPlanPanel";
import {
  methods,
  validGoals,
  type AccountSetup,
} from "@/lib/domain/account-setup";
import { localDateKey, studyPreferences } from "@/lib/domain/study";
import { proposeStudyPlan } from "@/lib/domain/study-planning";
import { latestTest } from "@/lib/domain/scores";
import { appearancePresentation } from "../appearance/presentation";
import {
  DIAGNOSTIC_QUESTION_COUNT,
  latestDiagnostic,
} from "@/lib/domain/diagnostic";
import type { Data } from "@/lib/domain/types";
import {
  FEATURES,
  type EntitlementSnapshot,
  type FeatureId,
} from "@/lib/domain/entitlements";
import type { useStudentAppearance } from "../appearance/useStudentAppearance";
import type { StudioViewProps } from "../useStudioController";
import styles from "./Welcome.module.css";

type Appearance = ReturnType<typeof useStudentAppearance>;
type Props = {
  controller: StudioViewProps;
  setup: AccountSetup;
  settings: Appearance;
  theme: WorkspaceTheme;
  toggleTheme: () => void;
};

type RoadmapProps = {
  data: Data;
  setup: AccountSetup;
  enabled: boolean;
  accountId: string | null;
};

export function RoadmapReview(props: RoadmapProps) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="card"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>Review my SAT roadmap</summary>
      {open && <Roadmap {...props} />}
    </details>
  );
}

function Roadmap({ data, setup, enabled, accountId }: RoadmapProps) {
  const commitments = useStudyCommitments(enabled, accountId);
  const { weekdayMinutes, targetDate } = studyPreferences(data);
  const latest = latestTest(data.tests);
  const diagnostic = latestDiagnostic(data.practices);
  const plan =
    enabled &&
    commitments.loadedAt &&
    !commitments.loading &&
    !commitments.error
      ? proposeStudyPlan(data, commitments.items, localDateKey())
      : null;
  const first = plan?.tasks[0];
  return (
    <section aria-label="SAT roadmap" className={styles.roadmap}>
      <h2>Your SAT roadmap</h2>
      <dl>
        <div>
          <dt>Target</dt>
          <dd>{data.target}</dd>
        </div>
        <div>
          <dt>Weekly study</dt>
          <dd>{weekdayMinutes.reduce((a, b) => a + b, 0)} min</dd>
        </div>
        <div>
          <dt>Next SAT</dt>
          <dd>{targetDate ? displayDate(targetDate) : "Undecided"}</dd>
        </div>
      </dl>
      {validGoals(setup.sectionGoals, data.target) && (
        <p>
          Section goals · Reading & Writing {setup.sectionGoals.rw} · Math{" "}
          {setup.sectionGoals.math}
        </p>
      )}
      {latest && (
        <p>
          {latest.source} · {latest.rw + latest.math} on {displayDate(latest.date)}
        </p>
      )}
      {diagnostic ? (
        <p>
          Latest diagnostic · {diagnostic.correct} of {diagnostic.total} correct
        </p>
      ) : (
        <p>
          The optional {DIAGNOSTIC_QUESTION_COUNT}-question diagnostic helps identify which skills to practice first.
        </p>
      )}
      {setup.profile?.focus?.length && (
        <p>
          Study focus ·{" "}
          {setup.profile.focus
            .map((value) => (value === "math" ? "Math" : "Reading and Writing"))
            .join(" · ")}
        </p>
      )}
      {setup.profile?.country && (
        <p>
          Country ·{" "}
          {new Intl.DisplayNames(["en-US"], { type: "region" }).of(
            setup.profile.country,
          )}
        </p>
      )}
      {setup.method && <p>Learning preference · {methods[setup.method]}</p>}
      {setup.explanation && (
        <p>
          When reviewing a question, ask for{" "}
          {setup.explanation === "example"
            ? "a worked example"
            : setup.explanation === "steps"
              ? "a step-by-step explanation"
              : "just the key steps"}
          .
        </p>
      )}
      {commitments.loading && <p role="status">Checking your study time…</p>}
      {commitments.error && (
        <p role="alert">
          {commitments.error}{" "}
          <button className="btn ghost" onClick={commitments.refresh}>
            Retry
          </button>
        </p>
      )}
      {plan && (
        <div className={styles.next}>
          <strong>Seven-day preview</strong>
          {first ? (
            <>
              <p>
                {displayDate(first.scheduledFor)} · {first.title} · {first.estimatedMinutes}{" "}
                min
              </p>
              <p>{first.reason}</p>
            </>
          ) : (
            <p>
              No new tasks fit this week. Review your test date and study time.
            </p>
          )}
          <p>
            Review all suggestions in Study Planner. Only tasks you approve go on your calendar.
          </p>
        </div>
      )}
    </section>
  );
}

function previewColor(
  accent: "default" | "indigo" | "forest" | "rose",
  settings: Appearance,
  theme: WorkspaceTheme,
) {
  const palette = appearancePresentation(
    { ...settings.appearance, accent },
    theme,
  ).style as Record<string, string | undefined>;
  return palette["--appearance-accent"] ?? "var(--v2-foreground)";
}

function Benefits({ access }: { access: EntitlementSnapshot }) {
  const features: FeatureId[] = [
    "workspace.ai",
    "workspace.dynamic",
    "practice.sets",
    "exams.full",
    "study.adaptive",
    "ai.tutoring",
    "personalization.colors",
  ];
  return (
    <ul className={styles.benefits}>
      {features.filter((key) => dynamicWorkspaceEnabled || key !== "workspace.dynamic").map((key) => (
        <li key={key}>
          {FEATURES[key]}{" "}
          <strong>
            {access.features[key].allowed
              ? "Included"
              : access.features[key].reason === "usage_limit"
                ? "Limit reached"
                : "Unavailable"}
          </strong>
        </li>
      ))}
    </ul>
  );
}

export function Welcome({
  controller: c,
  setup,
  settings,
  theme,
  toggleTheme,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [compare, setCompare] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const student = setup.role === "student" && c.accountRole === "student";
  const personalize = student && setup.stage === "personalize";
  const access = settings.access;
  const diagnostic = Boolean(
    !c.examHistoryLoading &&
    !c.examHistoryError &&
    access?.features["practice.sets"].allowed &&
    !c.data.practices.length &&
    !c.data.mockExams?.length,
  );
  const plan = Boolean(access?.features["study.adaptive"].allowed);
  const disabled = busy || settings.busy || c.logoutBusy;
  useEffect(() => {
    heading.current?.focus();
    window.scrollTo(0, 0);
  }, [setup.stage]);

  async function advance(stage: AccountSetup["stage"], action?: () => void) {
    if (disabled) return;
    setBusy(true);
    setError("");
    try {
      await c.advanceAccountSetup(stage);
      action?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }
  const finish = (action?: () => void) => void advance("complete", action);
  const institution = setup.role === "center";
  const parent = setup.role === "parent";
  const approved = c.accountRole === "instructor";
  const primary = parent
    ? "Open My Children"
    : institution
      ? "Find instructors"
      : approved
        ? "Open classrooms"
        : "Review access request";

  if (setup.stage === "ready") {
    const role = student
      ? "Student"
      : parent
        ? "Parent"
        : institution
          ? "Learning center"
          : setup.profile?.tutor
            ? "Tutor"
            : "Instructor";
    return (
      <div className="public-landing platinum-auth" data-auth-mode="register">
        <header className="platinum-auth-header">
          <HybridBrand />
          <div className="platinum-auth-header-actions">
            <button
              type="button"
              className="hybrid-auth-text-link"
              disabled={disabled}
              onClick={() => void c.logout()}
            >
              Sign out
            </button>
            <PublicThemeToggle />
          </div>
        </header>
        <SetupProgress step={4} />
        <main className="auth-page hybrid-auth" aria-busy={busy}>
          <div className="auth-card auth-finish">
            <span className="auth-success">
              <Check size={34} strokeWidth={3.5} aria-hidden="true" />
            </span>
            <h1 tabIndex={-1} ref={heading}>
              Your workspace is ready
            </h1>
            <p className="auth-lead">
              Your account has been created successfully.
            </p>
            <div className="auth-summary">
              <div>
                <UserRound aria-hidden="true" />
                {role}
                {student && setup.profile?.grade && " · " + setup.profile.grade}
              </div>
              {student && (
                <div>
                  <Target aria-hidden="true" />
                  Target score <strong>{c.data.target}</strong>
                </div>
              )}
              {setup.role === "instructor" && (
                <div>
                  {approved
                    ? "Teaching access approved"
                    : "Teaching access requires administrator approval."}
                </div>
              )}
            </div>
            {error && (
              <p role="alert" className="hybrid-auth-error">
                {error}{" "}
                <button
                  className="hybrid-auth-text-link"
                  onClick={() => window.location.reload()}
                >
                  Reload
                </button>
              </p>
            )}
            <button
              type="button"
              className="btn primary wide"
              disabled={disabled}
              onClick={() => finish()}
            >
              Open workspace
            </button>
            <button
              type="button"
              className="hybrid-auth-text-link auth-previous"
              disabled={disabled}
              onClick={() => void advance("welcome")}
            >
              {student ? "Review my SAT roadmap" : "Review next steps"}
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div
      {...(student ? appearancePresentation(settings.appearance, theme) : {})}
      className={`role-layout role-${c.accountRole} ${styles.page}`}
      data-workspace-theme={theme}
    >
      <header>
        <HybridBrand />
        <div className={styles.actions}>
          <button
            className="btn ghost"
            onClick={toggleTheme}
            aria-label={
              theme === "light"
                ? "Switch to dark theme"
                : "Switch to light theme"
            }
          >
            {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          <button
            className="btn ghost"
            disabled={disabled}
            onClick={() => void c.logout()}
          >
            Sign out
          </button>
        </div>
      </header>
      <main key={setup.stage} className={styles.panel} aria-busy={busy}>
        <h1 ref={heading} tabIndex={-1}>
          {personalize
            ? "Make this workspace yours"
            : "Welcome, " + c.accountName}
        </h1>
        {student && !personalize && (
          <>
            <Roadmap
              accountId={c.accountId}
              data={c.data}
              setup={setup}
              enabled={plan && !c.examHistoryLoading && !c.examHistoryError}
            />
            {c.examHistoryError && (
              <p role="alert">
                Exam history is unavailable.{" "}
                <button className="btn ghost" onClick={c.retryExamHistory}>
                  Retry
                </button>
              </p>
            )}
            <div className={styles.actions}>
              <button
                className="btn primary"
                disabled={disabled}
                onClick={() => void advance("personalize")}
              >
                Appearance and plan <ArrowRight size={16} />
              </button>
              {plan && (
                <button
                  className="btn secondary"
                  disabled={disabled}
                  onClick={() => finish(() => c.navigate("plan"))}
                >
                  Go straight to Study Planner
                </button>
              )}
            </div>
          </>
        )}
        {personalize && access && (
          <>
            {dynamicWorkspaceEnabled && <p>
              You’re using {c.workspaceExperience === "ai" ? "AI" : "Dynamic"}{" "}
              Workspace. Change your layout in Profile & Settings.
            </p>}
            {settings.allowed("accent") ? (
              <fieldset disabled={disabled || settings.conflict}>
                <legend>Accent color</legend>
                <div className={styles.colors}>
                  {(["default", "indigo", "forest", "rose"] as const).map(
                    (accent) => (
                      <button
                        key={accent}
                        type="button"
                        aria-pressed={settings.appearance.accent === accent}
                        className="btn secondary"
                        onClick={() =>
                          void settings.save({ ...settings.appearance, accent })
                        }
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            background: previewColor(accent, settings, theme),
                          }}
                        />
                        {accent}
                      </button>
                    ),
                  )}
                </div>
              </fieldset>
            ) : (
              <p>Your plan uses the standard accent color.</p>
            )}
            {settings.error && (
              <p role="alert">
                {settings.error}{" "}
                <button
                  className="btn ghost"
                  onClick={() => void settings.load()}
                >
                  Refresh
                </button>
              </p>
            )}
            <h2>Your plan benefits</h2>
            <Benefits access={access} />
            <details onToggle={(e) => setCompare(e.currentTarget.open)}>
              <summary>Compare available plans and limits</summary>
              {compare && c.accountId && (
                <MyPlanPanel accountId={c.accountId} />
              )}
            </details>
            {access.features["ai.tutoring"].allowed && (
              <p>
                Use practice to answer questions on your own. When AI tutoring is available, ask for a hint and check the explanation against your work.
              </p>
            )}
            <div className={styles.actions}>
              <button
                className="btn ghost"
                disabled={disabled}
                onClick={() => void advance("welcome")}
              >
                Previous
              </button>
              {diagnostic && (
                <button
                  className="btn primary"
                  disabled={disabled || c.practiceBusy}
                  onClick={() => finish(c.openDiagnostic)}
                >
                  Start SAT diagnostic
                </button>
              )}
              {plan && (
                <button
                  className={diagnostic ? "btn secondary" : "btn primary"}
                  disabled={disabled}
                  onClick={() => finish(() => c.navigate("plan"))}
                >
                  Review your study plan
                </button>
              )}
              {setup.method === "lessons" || setup.method === "mixed" ? (
                <button
                  className="btn secondary"
                  disabled={disabled}
                  onClick={() => finish(() => c.navigate("concepts"))}
                >
                  Start with a lesson
                </button>
              ) : (
                access.features["practice.sets"].allowed && (
                  <button
                    className="btn secondary"
                    disabled={disabled}
                    onClick={() => finish(() => c.navigate("practice"))}
                  >
                    Choose a practice set
                  </button>
                )
              )}
            </div>
          </>
        )}
        {!student && (
          <>
            {setup.preference && <p>{parent ? "Family study goal" : "Teaching preferences"} · {setup.preference}</p>}
            {setup.qualification && <p>Experience · {setup.qualification}</p>}
            {setup.coordinator && <p>Coordinator · {setup.coordinator}</p>}
            {setup.documentation && <p>Documentation for review · {setup.documentation}</p>}
            {setup.organization && <p>{setup.organization}</p>}
            {setup.specialty && <p>Teaching focus · {setup.specialty}</p>}
            <p>
              {parent
                ? "Request a connection in My Children. The learner must approve progress access and separately approve sharing assignments."
                : institution
                  ? "Invite an instructor. They must accept the connection and approve each managed classroom separately."
                  : approved
                    ? "Your teaching access is approved. Create your first classroom to invite learners."
                    : "An administrator must approve teaching access. Check the status in Settings and submit a request there if needed."}
            </p>
            <button
              className="btn primary"
              disabled={disabled}
              onClick={() =>
                finish(() =>
                  c.navigate(
                    parent
                      ? "parent-children"
                      : institution
                        ? "center-instructors"
                        : approved
                          ? "classrooms"
                          : "settings",
                  ),
                )
              }
            >
              {primary}
            </button>
          </>
        )}
        <button
          type="button"
          className="btn ghost"
          disabled={disabled}
          onClick={() => finish()}
        >
          Continue to dashboard
        </button>
        {busy && <p role="status">Saving setup…</p>}
        {error && (
          <p role="alert">
            {error}{" "}
            <button
              className="btn ghost"
              onClick={() => window.location.reload()}
            >
              Reload
            </button>
          </p>
        )}
      </main>
    </div>
  );
}
