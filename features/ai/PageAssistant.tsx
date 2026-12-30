"use client";

import type { Page } from "@/features/studio/model";
import type { AccountRole } from "@/lib/roles";
import { Assistant } from "@/features/dashboard/components/Overview";
import { pageGuidance } from "./guidance";

export function PageAssistant({
  page,
  role,
  navigate,
}: {
  page: Page;
  role: AccountRole;
  navigate: (page: Page) => void;
}) {
  const guide = pageGuidance(role, page);
  if (!guide) return null;
  return (
    <Assistant
      active
      internal
      guide={{
        scope: role + ":" + page,
        insight: guide.insight,
        action: {
          label: "Go to " + guide.label,
          onClick: () => navigate(guide.next),
        },
        prompts: guide.prompts,
      }}
    />
  );
}
