# SAT Studio — Agreed Development Roadmap

Recorded January 2, 2027. Based on the shared project decisions of December 23, 2026. This is a public-safe development summary, not a full workspace export.

## Release strategy
- Build an initial working web release to introduce SAT Studio to users.
- Prioritize functional core and advanced features over comprehensive UI redesign.
- Collect additional features and deliver them in later releases.
- Phases organize work; do not require every phase to be fully completed before the initial release. Select features by release needs and dependencies.
- Preserve completed work; verify the current repository state before changing code.
- All development commits must target `dev-compined-workspaces` only. Do not modify or push to other branches.

## Preparation — reliability
Verify the development build, all five workspaces and permissions, data saving and recovery, database backups, question and educational content, Dynamic and Studio AI modes, and document remaining bugs.

## Known phase roadmap
| Phase | Scope | Previously reported status (Dec 23, 2026; not freshly verified) |
|---|---|---|
| 1 | Access and preferences | Internal tests reported passed |
| 2 | Content and course building | Internal tests reported passed |
| 3 | Student practice and exams | Internal completion reported |
| 4 | Teaching and center operations | Partial; previously identified as next phase |
| 5 | Family communication | Partial |
| 6 | Results and corrections | Partial |
| 7–15 | Original detailed roadmap required | Not available in accessible conversation excerpts |

## Implementation rules
For each selected feature, define expected behavior, dependencies, access permissions where applicable, persistence, error handling, and acceptance tests. Distinguish implemented, tested, partial and unverified features. Fix functional blockers first; improve UI after feature completion or when required for usability. Reassess release readiness using current code and test evidence, not historical status alone.

## Missing source material
The complete 15-phase roadmap, original master prompt and individual feature inventory must be recovered from authorized project sources. Do not treat this summary as a substitute or invent missing decisions. Keep private chats, personal information, credentials and production data out of this public repository.
