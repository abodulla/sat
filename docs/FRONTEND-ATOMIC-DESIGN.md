# SAT Studio frontend: role dashboards and shared design system

SAT Studio has exactly three dashboard experiences: SAT student, instructor and admin.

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
