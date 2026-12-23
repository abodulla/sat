"use client";

import { useCallback } from "react";
import { GraduationCap, Palette, Users } from "lucide-react";
import type { EntitlementSnapshot } from "@/lib/domain/entitlements";
import type { Page } from "@/features/studio/model";
import {
  dashboardJson,
  useDashboardResource,
} from "../hooks/useDashboardResource";
import { DashboardPanel } from "./DashboardPanel";
import { DashboardWorkflow } from "./DashboardWorkflow";

type Role = "instructor" | "parent" | "center";

const steps = {
  instructor: {
    heading: "Set up your first SAT classroom",
    task: "Create a private teaching group",
    description:
      "Share the enrollment code with your students. Review each request before admitting a learner.",
    destination: "classrooms",
    action: "Open classrooms",
    feature: "questions.bank",
    available: "You can also build a reusable question bank for your quizzes.",
    unavailable:
      "Question bank access is currently unavailable. You can still create a class.",
  },
  center: {
    heading: "Set up your teaching team",
    task: "Invite an instructor",
    description:
      "Use their SAT Studio email. Once connected, propose a classroom for separate approval. The instructor chooses which tasks and reports to share.",
    destination: "center-instructors",
    action: "Open instructors",
    feature: "reports.detailed",
    available:
      "You can export reports for classrooms with reporting permission.",
    unavailable:
      "Report exports are currently unavailable. You can still invite instructors.",
  },
  parent: {
    heading: "No approved learner connections yet",
    task: "Connect with a student",
    description:
      "Use their SAT Studio email. The student chooses what to share, including separate permission for assignments. Answers and private notes stay hidden.",
    destination: "parent-children",
    action: "Open My Children",
    feature: "reports.detailed",
    available:
      "You can export progress after a learner shares scores or practice activity.",
    unavailable:
      "Report exports are currently unavailable. You can still request a connection.",
  },
} as const;

// The surrounding dashboard supplies live classroom or consent state.
// No separate completion flag or client-side permission is needed.
export function RoleStart({
  accountId,
  role,
  navigate,
  pending = false,
}: {
  accountId: string;
  role: Role;
  navigate: (page: Page) => void;
  pending?: boolean;
}) {
  const step = steps[role];
  const load = useCallback(
    async (signal: AbortSignal) => {
      const access = await dashboardJson<EntitlementSnapshot>(
        "/api/account/entitlements",
        signal,
        accountId,
      );
      if (access.role !== role)
        throw new Error("Your role changed. Reload this workspace.");
      return access.features[step.feature];
    },
    [accountId, role, step],
  );
  const { data, error, loading, refresh } = useDashboardResource(load);
  const waiting =
    role === "parent"
      ? "Waiting for student approval"
      : "Waiting for instructor approval";
  return (
    <DashboardPanel title={step.heading} className="role-start">
      <DashboardWorkflow
        steps={[
          {
            id: "start",
            icon: role === "instructor" ? GraduationCap : Users,
            title: pending ? waiting : step.task,
            description: pending
              ? "Review or withdraw your request at any time before approval. Study and classroom records stay private."
              : step.description,
            context: loading
              ? "Checking plan access…"
              : error
                ? undefined
                : data?.allowed
                  ? step.available
                  : step.unavailable,
            actionLabel: step.action,
            onAction: () => navigate(step.destination),
          },
          {
            id: "preferences",
            icon: Palette,
            title: "Make the workspace yours",
            description:
              role === "instructor"
                ? "Choose a theme, adjust text size and select which teaching alerts appear on Overview."
                : "Choose a theme, adjust text size and set how much animation you see.",
            actionLabel: "Open settings",
            onAction: () => navigate("settings"),
          },
        ]}
      />
      {error && (
        <p role="alert" className="notice">
          {error}{" "}
          <button
            type="button"
            className="btn secondary small"
            onClick={refresh}
          >
            Retry plan check
          </button>
        </p>
      )}
    </DashboardPanel>
  );
}
