# SAT Studio frontend: role dashboards and shared design system

SAT Studio has five role workspaces. Student, instructor, and administrator use dedicated dashboard components. Parent and learning-center overviews live in their role workspaces.

## Component structure

- `features/dashboard/StudentDashboard.tsx`: personal SAT score and study insights.
- `features/dashboard/InstructorDashboard.tsx`: teacher-owned classroom and question bank summaries.
- `features/dashboard/AdminDashboard.tsx`: account index, verified admin access and service health.
- `features/dashboard/RoleSettings.tsx`: staff account settings without SAT learner goals.
- `features/dashboard/components/`: common `DashboardHeader`, `DashboardStat`, `DashboardPanel` components.
- `features/dashboard/hooks/useDashboardResource.ts`: abortable, typed server data fetching and refresh.
- `features/dashboard/dashboard.css`: scoped responsive colors, cards, statistics, layout and accessibility.
- `components/atoms/`, `components/molecules/`, `components/organisms/`: reusable primitives and workspace shell.
- `components/templates/WorkspacePageContent.tsx`: role-aware composition and SAT-only route selection.
- `features/studio/navigation.ts`: one menu per verified account role.

## Architecture rules

1. **Never** use static/fabricated learner scores, registrations or activity metrics in dashboards. Display a loading indicator, empty state or unavailable state.
2. Client dashboards may request only their authenticated role-scoped API. The server is the source of authority. Never trust a submitted role, email alone, or client navigation.
3. Share visually identical components across roles, while keeping role-specific data sources and actions in their own feature folders.
4. Keep SAT assessment content and grading logic server-side, with answer keys withheld until grading.
5. Preserve existing storage schemas and student/instructor account data. Removing an old feature does not authorize deleting saved storage keys.
6. Mobile/responsive behavior, semantic buttons, loading/error states and abortable fetching are part of acceptance.
7. Only the original, server-provisioned primary admin grants additional admin roles.

## Workspace overviews

Keep the same role component and authorized actions mounted across mode changes. Keep the non-Student mode switch in the overview top bar so it remains usable when navigation is collapsed. The shared `Overview` wraps every role. Dynamic keeps labeled navigation. AI adds the compact rail and an assistant that becomes an inline disclosure on small screens. Theme, card shape, accent and motion remain independent of mode.

Student uses focus then score in Dynamic and focus then the study plan in AI. The entitlement-controlled `dashboardLayout` preference stores ordered kebab-case card identifiers. A `hide-` prefix hides a card. Unlisted cards follow the selected preset and resetting cards restores mode defaults. Shared classroom results stay separate from personal scores.

Assistant prompts use the current role projection. Only the Student composer invokes the study tutor. Other roles offer local guidance and explicitly confirmed drafts through the existing assistant service. Discard the previous assistant context whenever learner, branch, account or access scope changes. Keep illustration files in `public/overview` decorative. All dates, charts, metrics and controls belong in the page. On desktop, place the Instructor grading queue beside upcoming classes, the Parent learner selector beside the title, the Learning Center branch filter above the room grid and the Admin service panel beside measured activity. Room shortcuts open Calendar with fresh availability and require confirmation.

Count only released independent evidence for teaching drafts, shared enrollments for center seat usage and authorized sign-in events for administrator activity. Unique active users, uptime and backup times require separate measurements. Never substitute a directory sample or provider configuration.

Run `npm run test:integration -- --overviews` after building with the repository's Playwright setup and an external `SAT_TEST_ARTIFACT_DIR`. This exercises both modes and themes at 320, 390, 820 and 1440 pixels using disposable accounts.

## Validation

```bash
npm run typecheck -- --incremental false
npm run audit:source
npm test
npm run build
npm run verify:exam-bank-client
npm run test:integration
```

Test-only account records remain isolated in CI. No merge/deploy without green checks and hosted/manual release gates.

## Phase 4 design system

SAT Studio uses the Midnight Intelligence palette across the public site,
account screens and five role workspaces. The palette, typography, control
and card radii, page gutter, section spacing and focus colors start in
`app/design-tokens.css`. The existing `--public-*` and `--v2-*` variables
consume those tokens so feature styles can adopt the system incrementally.
Workspace dark mode supplies semantic colors on the workspace root. Keep
contrast, labels and keyboard states in both themes when introducing controls.

- Public pages share the header, wordmark, footer and call-to-action styles.
  The homepage presents the practice, review and plan cycle, the full SAT
  practice format, and links to the existing audience, resources and Help
  pages.
- The workspace keeps a visible desktop navigation toggle, uses a modal
  drawer on small screens and moves keyboard focus to the destination
  when a sidebar item opens a view. Escape and dismissal return focus to
  the drawer trigger. The focused exam layout uses its dedicated styles.
- The student overview puts today’s plan ahead of skill insights. The
  instructor and administrator overviews distinguish initial loading,
  failed requests and previously loaded data. Parent and center views
  expose retry actions on failed connection loads instead of rendering the
  failure as an empty directory.
- Use `StudioLoading` for an announced pending request and `StudioError`
  for an actionable failure. Give separate error and empty states to
  data-driven panels. Keep the account-level save, conflict and recovery
  actions available when a request fails.

The platform browser suite exercises the public routes at 320, 360, 820
and 1440 pixels, and role navigation in both workspace themes. It covers
the public skip link and mobile menu, workspace drawer focus and keyboard
dismissal, and simulated first-load failures followed by successful
dashboard retries.
