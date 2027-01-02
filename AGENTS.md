# SAT Studio development

## Start each session

- Read [the project instructions](PROJECT-INSTRUCTIONS.md) and the sections linked there for the task. Use this checkout even when previous chats, attachments and local paths are unavailable. Check the current code before relying on a historical report.
- Students, parents, instructor applicants and learning centers can register without an invitation. Verify email before sign-in. Keep administrator registration disabled, instructor approval and hosted center review in place. Keep checkout and community access closed. Use isolated fixtures. Protect existing records, server-side authorization, consent, exam integrity and both workspace designs.
- When the owner makes a lasting project decision in a chat, capture it in the project instructions or the relevant linked guide as part of the same batch. Update conflicting guidance. Keep branch and validation policy here. Summarize decisions without copying conversations, private addresses, credentials or personal data.
- At handoff, identify the revision, work still local, checks actually run, remaining blockers and next actionable step. Never rely on chat history alone for a standing instruction.

## Branch safety

- Start every SAT Studio task on `dev-compined-workspaces`. Check the repository and branch before editing, before committing and again before pushing. If a checkout is on a different branch or a detached HEAD, switch safely to the authorized branch first. Preserve pending edits.
- `dev-compined-workspaces` is the only authorized development and push branch. Every other branch, including `dev-v2-dashboard`, `dev` and `main`, is read-only for SAT Studio work. Historical references never authorize a push. Never create an alternate work branch or use the default upstream as a substitute for checking the destination.
- For an authorized Git push, verify `origin` is `abodulla/sat`, fetch the latest target and use `git push origin HEAD:refs/heads/dev-compined-workspaces`. For GitHub API updates, specify the same branch and the expected current SHA. Never redirect a rejected update to another branch.

## Batch work

- Work and push only on `dev-compined-workspaces`. Do not merge into another branch. Deployment requires separate approval and must use a reviewed commit from the authorized branch.
- Keep small fixes, polish, test repairs and progress notes local. Group related changes into one complete, tested feature or phase. Push once for the batch, only when authorized. Do not push just to save progress, trigger CI or report status.
- Review the combined diff before pushing. Never force-push. Report small pending edits as local if there is no substantial batch yet.

## Use less context

- Start with the last verified revision and the changed paths. Read only relevant sections and failure excerpts. Reuse results for unchanged code when dependencies and configuration still match.
- Run focused local checks for affected behavior. Expand coverage for shared changes. Avoid repeated platform audits, full logs and duplicate test runs. Summarize changes, checks and remaining blockers briefly.

## Validation

- Ordinary development pushes skip all jobs in `validate.yml`. GitHub may still list a skipped run. Pull requests have separate checks.
- Reserve `[phase-complete]` for the final commit of a completed phase, after reviewing all requirements. Use `[pre-staging]` or `[pre-production]` for the corresponding release candidate. Keep these markers out of routine commit subjects and bodies. Add `[browser-evidence]` only when successful browser artifacts are needed.
- Put the marker on the tip of the same substantial push. Empty, Markdown-only and docs-only pushes are filtered out except for review CSVs. For an existing revision, use manual validation on the target branch when available and verify the run SHA. Avoid dummy commits.
- Require all four jobs (quick, security, test, browser-acceptance) to pass on the candidate before signing off a phase or promoting it. A skipped run is not evidence. Validation never authorizes deployment.
