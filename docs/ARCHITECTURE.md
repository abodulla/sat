# Editing SAT Studio

The app uses feature folders, React controller hooks, application services, and interchangeable storage adapters. The UI and the existing API/storage formats are preserved. Start with the feature you want to edit; you do not need to understand the whole app.

## Where to make changes

| Change | File or folder |
| --- | --- |
| Navigation, sidebar, page composition | `components/Studio.tsx` |
| Dashboard, score entry, history, planner, settings, practice UI | `features/studio/views/` |
| Local/cloud account lifecycle and workspace saves | `features/studio/useWorkspace.ts` |
| Starting, timing, and grading practice sessions | `features/studio/usePracticeSession.ts` |
| Navigation and study actions shared by studio views | `features/studio/useStudioController.ts` |
| Shared cards, headings, empty states, toasts | `components/ui/StudioUI.tsx` |
| Score charts and session reviews | `features/studio/Charts.tsx`, `features/studio/ReviewPanel.tsx` |
| Analytics, mistakes, daily plan, tutor, calculator | `features/academy/` |
| Classroom list, classroom detail, timed attempt, activity form | `features/classrooms/` |
| Classroom state and API operations | `features/classrooms/useClassroomsController.ts` |
| Browser fetch behavior and downloads | `lib/client/` |
| Shared models, score validation, analytics, backup formats | `lib/domain/` |
| Classroom rules, permissions, grading | `lib/classrooms.ts`, `lib/roles.ts`, `lib/scoring.ts` |
| Registration, login, instructor activation | `lib/server/auth/service.ts` |
| Password hashing, sessions, account migration | `lib/server/auth/` |
| Cloud workspace persistence | `lib/server/workspaces.ts` |
| Redis and private Blob implementations | `lib/server/storage/` |
| Tutor response generation | `lib/server/tutor.ts` |
| HTTP routes, request verification, response status codes | `app/api/`, `lib/http.ts` |
| Question content | `lib/questions.json` |
| Colors, spacing, responsive layout | `app/globals.css`, `app/academy.css` |

## How responsibilities fit together

```text
Next.js page → Studio shell → feature view
                              ↓ events / state
                         controller hook → browser HTTP adapter
                                                   ↓
                         API route → application service → storage interface
                                                              ↓
                                                       Redis or private Blob
```

**Controller hooks** own state, effects, and orchestration. Views render typed props and emit actions. Keep new network calls in a hook or service instead of embedding them in a presentational view. The main studio controller composes the workspace and practice hooks. Views use `Pick<StudioViewProps, ...>` to declare only the controller fields they need.

**Storage strategy/adapters** implement `KeyValueStore` in `lib/server/storage/types.ts`. `index.ts` selects Redis first, otherwise private Blob, otherwise an unconfigured adapter. To add a provider, implement that contract, test serialization/expiry/reservations, then select it in `index.ts`. Application services do not branch on provider details. `setIfAbsent` protects reservations; do not replace it with a separate read/write pair.

**Application services** contain use-case rules. Routes validate HTTP concerns and translate expected `ApplicationError` failures into status codes. Authentication actions live in `lib/server/auth/service.ts`; classroom use cases stay in `lib/classrooms.ts`. Pure calculations stay in `lib/domain/`, independent of React, Next.js, cookies, and storage.

**Compatibility facades** keep old imports working: `lib/core.ts`, `lib/cloud.ts`, and `components/Academy.tsx` re-export focused modules. New feature UI should be imported directly from its feature folder. Never import `lib/cloud.ts` or `lib/server/` into browser components: server entry points use `server-only` to guard this boundary. Server composition imports are kept separate from independently testable provider classes.

## Development commands

Use Node.js 22+ as documented in the main README. The existing checkout is already isolated; do not create a Git worktree unless requested. npm is the documented package manager; both lockfiles include the formatter dependency.

```sh
npm ci
npm run dev
```

After editing:

```sh
npm run format
npm run format:check
npm test
npm run typecheck -- --incremental false
npm run build
npm run test:integration
```

Stop the dev server before building: both commands use `.next`. `--incremental false` avoids creating an untracked TypeScript cache file. Formatting uses the pinned Prettier version and does not alter question-bank content or CSS.

The unit tests exercise score/role rules, backups, grading, graph parsing, HTTP errors, credentials, and Redis serialization/expiry/reservations. The integration command requires a completed production build. It starts its own production server and an isolated in-memory Redis REST fixture on temporary loopback ports, exercises authentication, workspace saves, classroom enrollment/assignments/submissions, permissions, and guided tutoring, then stops both servers. It uses test accounts and an explicit test invitation; it does not require or validate production cloud credentials.

## Preserve existing data and behavior

Keep browser keys `sat-studio-mode-v2`, `sat-studio-local-v2`, and `sat-studio-demo-v2`, Redis prefix `sat-studio:next:v2:`, Blob path prefix `sat-studio-accounts-v3/`, and session cookie `sat_session_next` compatible. Persisted passwords use `salt:digest`. Changing these requires an explicit migration.

No cloud credentials are necessary for local/demo study. Cloud accounts and classrooms need private Blob or Upstash Redis configuration. The existing no-storage rate limiter fails closed, so `/api/tutor` returns 429 without a provider; this known behavior is preserved by the refactor. The production build may also report the existing CSS `end`/`flex-end` compatibility warning.

To add a page, add its identifier to `features/studio/model.ts`, add a view, and register its title/menu entry and render condition in `components/Studio.tsx`. Put new state in the relevant hook, calculations in the domain modules, and test behavior at the layer that owns it. Favor a small function or component over adding another abstraction without a concrete use.
