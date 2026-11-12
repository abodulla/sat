# Dedicated SAT, EST I and ACT workspaces

Each exam is reached from a top-level entry. The SAT full-length simulator remains separate from the EST I and ACT timed tracks and their independent per-account histories. EST I has Literacy → Math; enhanced ACT has English → Math → Reading with optional Science.

## Simplified interface
The primary navigation contains overview, classrooms, settings, SAT exams, EST I exams, ACT exams, SAT practice, and the AI Study Agent. Today's Plan, analytics, mistakes and other legacy learning tools live in the collapsible **More Tools** area. They are not erased; stored student records and existing URLs/commands are preserved. SAT-only quick actions and SAT score targets do not appear on EST/ACT exam pages.

## Safe exam bank upgrades
New EST I and ACT timed sessions pin each section's exact questions (including server-private grading information) and time limit at the moment of creation. A later bank expansion cannot silently lengthen or change an already-started attempt. The public API must strip answers and explanations until final review. Legacy active sessions without pinned metadata continue using the existing bank as before.

## Not complete yet
EST I and ACT contain only short independently authored practice banks. They do **not** yet provide full-length official exam forms or calibrated scores. Additional original/licensed questions, full-length validation, hosted security/storage testing, accessible responsive UI testing and hosted AI provider checks remain release gates. Do not merge to main or deploy without those checks.

## Exam-specific analytics and review improvements — November 12

The EST I and ACT learning dashboards now combine saved mini-drill answers and **recent** timed-section records for each subject, keeping the two evidence sources visible separately. Sections with no recorded answers are recommended first; otherwise the lowest measured combined accuracy is prioritized. This is an educational practice indicator, **not a calibrated score, official exam prediction or evidence of mastery**. The drill and timed histories have separate retention limits, and the same original questions may appear multiple times.

The Mistakes & Review screen can reopen multiple saved section-drill and timed-exam attempts, subject to private owner-only review lookup. The active exam continues to keep answer keys secret until submission. No existing SAT, EST I or ACT history is migrated or deleted.

## Original practice-bank expansion (November 12)
The independent EST I and Enhanced ACT formative question banks now have **eight** original questions per section (48 total across six sections), rather than four per section. New questions reuse the skill taxonomy linked to original lessons. This remains **short practice**, not a full-length EST I or ACT exam or an official scaled-score estimator.

New timed attempts snapshot the expanded eight-question section bank and scaled educational timers (EST I Literacy 10 min, Math 12 min; ACT English 6 min, Math 10 min, Reading 10 min, optional Science 8 min). Previously created modern sessions preserve their **pinned questions and limits** and previous graded attempts remain available. The older pre-snapshot legacy format still uses its historical fallback behavior.

Browser-facing exam metadata and lesson modules are separated from private question-answer bank modules. The service continues stripping answer keys and explanations from active practice responses. Review still appears only after submission; question-bank secrecy must also be checked in the compiled browser assets before public deployment.
