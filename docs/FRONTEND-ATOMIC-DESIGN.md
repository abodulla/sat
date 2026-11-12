# SAT Studio frontend architecture: Atomic Design

The existing SAT Studio application remains a single Next.js App Router project. This is an incremental refactor on `dev`; existing exam history, student workspaces, routes, and classroom data are unchanged.

## Component layers

- `components/atoms/`: primitive visual elements (brand mark, toast, inline icon, empty state, error alert).
- `components/molecules/`: small combinations with a single purpose (section heading, metric card, accessible tab bar).
- `components/organisms/`: feature-ready compositions made of molecules and atoms (independent-exam overview metrics, workspace sidebar and topbar).
- `components/templates/`: page-level composition and routing between feature views, without persistence or scoring rules.
- `features/<domain>/`: domain-specific screens, controller hooks, and complex organisms. Keep SAT, EST I, and ACT state and business rules separate even when the presentation is shared.
- `app/`: Next.js routing, layouts and API handlers; no domain logic should be implemented in page markup.
- `lib/domain/`: pure business rules, exam models and scoring; `lib/server/`: authentication, permissions, and private persistence; `lib/client/`: browser transport and recovery.
- `test/`: unit and integration coverage for reusable logic; `scripts/`: release verification.

## Composition rules

1. Prefer a shared atom/molecule over repeated JSX when the behavior and semantics are identical across screens.
2. Do not create one-off abstractions for incidental markup. An organism is justified when it encapsulates a meaningful feature composition.
3. Prefer native HTML roles and accessible button states; shared `TabBar` supports both navigation tabs and non-navigation filters.
4. Preserve CSS class names and public props during extraction. The existing `components/ui/StudioUI.tsx` exports remain a backwards-compatible barrel.
5. Reuse `lib/client/request-json.ts` for exam API requests. Do not move private exam keys, grading logic, or storage credentials into client components.
6. Remove obsolete code only after checking imports and test coverage. Never discard student records, local browser work, or existing exam progress for cosmetic cleanup.
7. Keep exams independent: SAT, EST I, and ACT have distinct routes, persistence, timing, and scoring, but can share atoms, molecules, transport, and safe layout primitives.

## Follow-on work

Continue migrating duplicated feature-specific markup into tested atoms and molecules and gradually migrate other duplicated exam UI once role-by-role browser acceptance coverage is in place. Avoid mixing restructuring with changes to security boundaries, scoring, or persistence. Do not merge or deploy until CI and hosted acceptance tests are reviewed.

## Static source-usage audit

Run `npm run audit:source` after moving or deleting components. It lists TypeScript/TSX modules with no detected incoming imports; it is advisory and deliberately does not delete files automatically. Check runtime references, public entrypoints, dynamic loading and tests before removal. Exports kept for backwards compatibility may still be intentional.

The existing `lib/client/api.ts` remains the single transport implementation. `lib/client/request-json.ts` is a thin backward-compatible exam wrapper, not a second copy of the HTTP protocol.

## Verified removal

The import-graph audit identified the unused legacy `components/Academy.tsx` re-export barrel. It has no incoming project imports and was removed. The Academy feature components under `features/academy/` and all stored student data remain unchanged.
