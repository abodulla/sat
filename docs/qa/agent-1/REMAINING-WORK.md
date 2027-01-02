# Frontend release follow-up · Agent 1

Applies to `d603c14b9b72c45700dcbeb957841307946505a1`. **Hold frontend beta sign-off.** This publication records findings only. No remediation or deployment was performed.

## Corrections and verification

1. **UI-B03 · P2.** Restore pointer access beside the Student rail. Repeat matching from both pointer positions at 820, 1280 and 1440 px, including conflict recovery. Confirm Calendar day targets remain usable in both themes. Run the original Phase 8 UI command through completion.
2. **UI-B04 · P2.** Raise the shortcut hint contrast to at least 4.5 to 1. Repeat all 150 scans, check both themes and inspect forced colors. Review incomplete contrast and ARIA results manually.
3. **UI-B02 · P2.** Align compact Settings focus with the visual order. Check forward and reverse Tab order for all roles on both sides of 1180 px. Confirm announcements and focus return with assistive technology.
4. **UI-B01 · P3.** Match Settings suggestions and typed answers to the enabled layout. Repeat across roles at phone and desktop widths. Use an isolated configuration for any future dual-mode regression check.

Detailed source locations and expected results are in the [bug tracker](BUG-TRACKER.csv). Retest the 1,460 destination layouts after shared navigation or theme changes.

## Evidence still needed

| Item | What remains | Decision or evidence needed |
| --- | --- | --- |
| UI-X08 · Partial | Repeated cold and warm starts, realistic network conditions, interaction latency and layout shifts | Agree on performance targets and assess representative devices |
| UI-X09 · Blocked | Hosted assistant reply, delay, unavailable and error states | Separately authorized provider environment with safe test accounts |
| UI-X10 · Untested | Safari, Firefox, physical touch, zoom, orientation and Center branch scrolling | Phone and desktop review including branch discovery and filters |
| UI-X11 · Untested | Screen reader order, announcements, keyboard-only journeys and scan follow-up | Human accessibility review with NVDA and VoiceOver |
| UI-X12 · Untested | Start, resume and exit a timed exam | Confirm the contextual assistant stays absent during the session and returns afterward |

A destination pass does not verify every editor, save, grading action, entitlement or cross-role workflow. Live email delivery and service integrations require separate evidence. No tested route was confirmed missing.

## Human decisions and closed features

Design and accessibility reviewers still need to assess the responsive layouts, compact interaction order and unresolved automated checks. A release owner should review the retest results and hosted evidence before approving beta.

Keep Dynamic activation, live checkout and live community access closed under current policy. Reopening any of them needs a separate owner decision. No live transaction or community launch was attempted. The peer interaction used a local fixture.
