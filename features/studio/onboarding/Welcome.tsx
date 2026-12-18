"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
  const { t: ui } = useInterfaceLanguage();
  const [open, setOpen] = useState(false);
  return (
    <details
      className="card"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{ui("Review my SAT roadmap")}</summary>
      {open && <Roadmap {...props} />}
    </details>
  );
}

function Roadmap({ data, setup, enabled, accountId }: RoadmapProps) {
  const { t: ui, ar } = useInterfaceLanguage();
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
    <section aria-label={ui("SAT roadmap")} className={styles.roadmap}>
      <h2>{ui("Your SAT roadmap")}</h2>
      <dl>
        <div>
          <dt>{ui("Target")}</dt>
          <dd>{data.target}</dd>
        </div>
        <div>
          <dt>{ui("Weekly study")}</dt>
          <dd>{weekdayMinutes.reduce((a, b) => a + b, 0)} {ui("min")}</dd>
        </div>
        <div>
          <dt>{ui("Next SAT")}</dt>
          <dd>{targetDate || "Undecided"}</dd>
        </div>
      </dl>
      {validGoals(setup.sectionGoals, data.target) && (
        <p>
          {ui("Section goals · Reading & Writing")} {setup.sectionGoals.rw} {ui("· Math")}{" "}
          {setup.sectionGoals.math}
        </p>
      )}
      {latest && (
        <p>
          {latest.source} · {latest.rw + latest.math} {ui("on")} {latest.date}
        </p>
      )}
      {diagnostic ? (
        <p>
          {ui("Latest diagnostic ·")} {diagnostic.correct} {ui("of")} {diagnostic.total} {ui("correct")}
        </p>
      ) : (
        <p>
          {ui("The optional")} {DIAGNOSTIC_QUESTION_COUNT}{ui("-question diagnostic helps identify which skills to practice first.")}
        </p>
      )}
      {setup.profile?.focus?.length && (
        <p>
          {ui("Study focus ·")}{" "}
          {setup.profile.focus
            .map((value) => ui(value === "math" ? "Math" : "Reading and Writing"))
            .join(" · ")}
        </p>
      )}
      {setup.profile?.country && (
        <p>
          {ui("Country ·")}{" "}
          {new Intl.DisplayNames([ar?"ar":"en"], { type: "region" }).of(
            setup.profile.country,
          )}
        </p>
      )}
      {setup.method && <p>{ui("Learning preference ·")} {ui(methods[setup.method])}</p>}
      {setup.explanation && (
        <p>
          {ui("When reviewing a question, ask for")}{" "}
          {setup.explanation === "example"
            ? ui("a worked example")
            : setup.explanation === "steps"
              ? ui("a step-by-step explanation")
              : ui("just the key steps")}
          .
        </p>
      )}
      {commitments.loading && <p role="status">{ui("Checking your study time…")}</p>}
      {commitments.error && (
        <p role="alert">
          {commitments.error}{" "}
          <button className="btn ghost" onClick={commitments.refresh}>
            {ui("Retry")}
          </button>
        </p>
      )}
      {plan && (
        <div className={styles.next}>
          <strong>{ui("Seven-day preview")}</strong>
          {first ? (
            <>
              <p>
                {first.scheduledFor} · {first.title} · {first.estimatedMinutes}{" "}
                {ui("min")}
              </p>
              <p>{first.reason}</p>
            </>
          ) : (
            <p>
              {ui("No new tasks fit this week. Review your test date and study time.")}
            </p>
          )}
          <p>
            {ui("Review all suggestions in Study Planner. Only tasks you approve go on your calendar.")}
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
  const { t: ui } = useInterfaceLanguage();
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
      {features.map((key) => (
        <li key={key}>
          {FEATURES[key]}{" "}
          <strong>
            {access.features[key].allowed
              ? ui("Included")
              : access.features[key].reason === "usage_limit"
                ? ui("Limit reached")
                : ui("Unavailable")}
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
  const { t: ui, language: pageLanguage } = useInterfaceLanguage();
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
              {ui("Sign out")}
            </button>
            <PublicThemeToggle />
          </div>
        </header>
        <SetupProgress step={4} />
        <main className="auth-page hybrid-auth" {...pageLanguage} aria-busy={busy}>
          <div className="auth-card auth-finish">
            <span className="auth-success">
              <Check size={34} strokeWidth={3.5} aria-hidden="true" />
            </span>
            <h1 tabIndex={-1} ref={heading}>
              {ui("Your workspace is ready")}
            </h1>
            <p className="auth-lead">
              {ui("Your account has been created successfully.")}
            </p>
            <div className="auth-summary">
              <div>
                <UserRound aria-hidden="true" />
                {ui(role)}
                {student && setup.profile?.grade && " · " + ui(setup.profile.grade)}
              </div>
              {student && (
                <div>
                  <Target aria-hidden="true" />
                  {ui("Target score")} <strong>{c.data.target}</strong>
                </div>
              )}
              {setup.role === "instructor" && (
                <div>
                  {approved
                    ? ui("Teaching access approved")
                    : ui("Teaching access requires administrator approval.")}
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
                  {ui("Reload")}
                </button>
              </p>
            )}
            <button
              type="button"
              className="btn primary wide"
              disabled={disabled}
              onClick={() => finish()}
            >
              {ui("Open workspace")}
            </button>
            <button
              type="button"
              className="hybrid-auth-text-link auth-previous"
              disabled={disabled}
              onClick={() => void advance("welcome")}
            >
              {student ? ui("Review my SAT roadmap") : ui("Review next steps")}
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
                ? ui("Switch to dark theme")
                : ui("Switch to light theme")
            }
          >
            {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          <button
            className="btn ghost"
            disabled={disabled}
            onClick={() => void c.logout()}
          >
            {ui("Sign out")}
          </button>
        </div>
      </header>
      <main key={setup.stage} {...pageLanguage} className={styles.panel} aria-busy={busy}>
        <h1 ref={heading} tabIndex={-1}>
          {personalize
            ? ui("Make this workspace yours")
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
                {ui("Exam history is unavailable.")}{" "}
                <button className="btn ghost" onClick={c.retryExamHistory}>
                  {ui("Retry")}
                </button>
              </p>
            )}
            <div className={styles.actions}>
              <button
                className="btn primary"
                disabled={disabled}
                onClick={() => void advance("personalize")}
              >
                {ui("Appearance and plan")} <ArrowRight size={16} />
              </button>
              {plan && (
                <button
                  className="btn secondary"
                  disabled={disabled}
                  onClick={() => finish(() => c.navigate("plan"))}
                >
                  {ui("Go straight to Study Planner")}
                </button>
              )}
            </div>
          </>
        )}
        {personalize && access && (
          <>
            <p>
              {ui("You’re using")} {c.workspaceExperience === "ai" ? ui("AI") : ui("Dynamic")}{" "}
              {ui("Workspace. Change your layout in Profile & Settings.")}
            </p>
            {settings.allowed("accent") ? (
              <fieldset disabled={disabled || settings.conflict}>
                <legend>{ui("Accent color")}</legend>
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
              <p>{ui("Your plan uses the standard accent color.")}</p>
            )}
            {settings.error && (
              <p role="alert">
                {settings.error}{" "}
                <button
                  className="btn ghost"
                  onClick={() => void settings.load()}
                >
                  {ui("Refresh")}
                </button>
              </p>
            )}
            <h2>{ui("Your plan benefits")}</h2>
            <Benefits access={access} />
            <details onToggle={(e) => setCompare(e.currentTarget.open)}>
              <summary>{ui("Compare available plans and limits")}</summary>
              {compare && c.accountId && (
                <MyPlanPanel accountId={c.accountId} />
              )}
            </details>
            {access.features["ai.tutoring"].allowed && (
              <p>
                {ui("Use practice to answer questions on your own. When AI tutoring is available, ask for a hint and check the explanation against your work.")}
              </p>
            )}
            <div className={styles.actions}>
              <button
                className="btn ghost"
                disabled={disabled}
                onClick={() => void advance("welcome")}
              >
                {ui("Previous")}
              </button>
              {diagnostic && (
                <button
                  className="btn primary"
                  disabled={disabled || c.practiceBusy}
                  onClick={() => finish(c.openDiagnostic)}
                >
                  {ui("Start SAT diagnostic")}
                </button>
              )}
              {plan && (
                <button
                  className={diagnostic ? "btn secondary" : "btn primary"}
                  disabled={disabled}
                  onClick={() => finish(() => c.navigate("plan"))}
                >
                  {ui("Review your study plan")}
                </button>
              )}
              {setup.method === "lessons" || setup.method === "mixed" ? (
                <button
                  className="btn secondary"
                  disabled={disabled}
                  onClick={() => finish(() => c.navigate("concepts"))}
                >
                  {ui("Start with a lesson")}
                </button>
              ) : (
                access.features["practice.sets"].allowed && (
                  <button
                    className="btn secondary"
                    disabled={disabled}
                    onClick={() => finish(() => c.navigate("practice"))}
                  >
                    {ui("Choose a practice set")}
                  </button>
                )
              )}
            </div>
          </>
        )}
        {!student && (
          <>
            {setup.preference && <p>{parent ? ui("Family study goal") : ui("Teaching preferences")} · {setup.preference}</p>}
            {setup.qualification && <p>{ui("Experience ·")} {setup.qualification}</p>}
            {setup.coordinator && <p>{ui("Coordinator ·")} {setup.coordinator}</p>}
            {setup.documentation && <p>{ui("Documentation for review ·")} {setup.documentation}</p>}
            {setup.organization && <p>{setup.organization}</p>}
            {setup.specialty && <p>{ui("Teaching focus ·")} {setup.specialty}</p>}
            <p>
              {parent
                ? ui("Request a connection in My Children. The learner must approve progress access and separately approve sharing assignments.")
                : institution
                  ? ui("Invite an instructor. They must accept the connection and approve each managed classroom separately.")
                  : approved
                    ? ui("Your teaching access is approved. Create your first classroom to invite learners.")
                    : ui("An administrator must approve teaching access. Check the status in Settings and submit a request there if needed.")}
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
              {ui(primary)}
            </button>
          </>
        )}
        <button
          type="button"
          className="btn ghost"
          disabled={disabled}
          onClick={() => finish()}
        >
          {ui("Continue to dashboard")}
        </button>
        {busy && <p role="status">{ui("Saving setup…")}</p>}
        {error && (
          <p role="alert">
            {error}{" "}
            <button
              className="btn ghost"
              onClick={() => window.location.reload()}
            >
              {ui("Reload")}
            </button>
          </p>
        )}
      </main>
    </div>
  );
}
