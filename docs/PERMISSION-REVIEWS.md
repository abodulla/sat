# Permission reviews and temporary coverage

Reviewers see an in-app reminder **seven days (168 hours) before the review deadline**. A shorter cycle opens on activation or acceptance, whichever comes later. An open permissions panel checks the server at the boundary. If nobody is online, the first eligible read records the reminder. The deadline, cycle marker and audit event share one conditional write. Concurrent sessions and reloads use the same reminder.

- Classroom owners review teaching and center management access under their classroom permissions.
- Centers review individual staff assignments under Center Classrooms.
- The primary administrator reviews temporary administrative duties under Role Permissions. Instructors find their assignments alongside their center duties.

A review requires a reason. Retain keeps current access. Reduce removes responsibilities or shortens the end time. Both start a new review cycle. A custom next review must be in the future and before expiration. The default is 90 days when the assignment lasts that long. Revoke ends the assignment immediately. Review dates never extend an expiration.

## Administrative duties

The primary administrator selects an active instructor, responsibilities, an expiration, and a reason. The preview grants no access. It expires after ten minutes or at the assignment deadline, whichever comes first. Confirmation applies the exact preview. The assignment starts at confirmation or its scheduled start, whichever is later. Access ends at the expiration instant.

Case triage can change the priority of open cases belonging to others. It exposes only case references, categories, creation times and priorities. Case reporting exports aggregate counts by category and status. Neither duty permits reading messages, changing roles or delegating access. Each operation binds to a specific grant. Removing one grant leaves independent assignments and permanent administrator permissions intact.

## Verification

Run `npm run build`, then `npm run test:integration`. With Playwright Chromium installed, run `SAT_BROWSER_TESTS=1 npm run test:integration` to include layout switching, reloads and browser actions for all six requirements. The suite uses isolated local services.
