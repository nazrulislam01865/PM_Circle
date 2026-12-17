# Implementation sequence and acceptance criteria

## Stage 1 — Audit and inventory

- Inspect `git status` and existing diffs.
- Read all Insights documentation.
- Open the actual prototype and official design guideline.
- Inventory every screen, body section, field, option, modal, interaction, and responsive state.
- Audit current routes, components, data owners, AI integrations, permissions, and tests.
- Produce/update `PROTOTYPE_COVERAGE_AUDIT.md`.
- Do not begin visual coding until the inventory is complete enough to avoid omissions.

## Stage 2 — Navigation and page architecture

- Preserve only the global PMWaypoint header/sidebar.
- Implement Newsroom destinations as primary tabs in the Insights content body.
- Implement nine Configuration sections as secondary navigation/tabs.
- Ensure direct URLs, refresh, browser history, selected state, and responsive behavior work.
- Remove old page-body navigation/layout patterns that conflict with the approved prototype.

## Stage 3 — Screen/body implementation

Implement every screen in prototype order. For each screen, complete its full body, not just title and tabs. Reproduce all cards, data regions, forms, fields, controls, tables, charts, modals, empty/loading/error/success states, and interactions.

Use reusable components only where they preserve exact screen-specific behavior and visual requirements. Do not over-generalize distinct screens into one generic template.

## Stage 4 — Real AI and backend integration

- Reuse canonical AI provider, generation, article, revision, review, publishing, settings, and telemetry services.
- Implement supported creation modes end-to-end.
- Keep unsupported modes visible but truthfully unavailable.
- Add only backend structures that have a confirmed owner and approved semantics.
- Test real provider integration safely; distinguish deterministic mocks from real provider verification.

## Stage 5 — QA and refinement

- Run project type checks, lint, builds, PHP/static checks, and focused feature tests.
- Use browser automation where available.
- Capture screenshots at 1440px, 850px, and 390px, or the project's agreed equivalent.
- Compare prototype and implementation at matching sizes.
- Test every tab, field, option, form submission, modal, filter, and action.
- Check keyboard accessibility and focus behavior.
- Check console/runtime errors and responsive overflow.
- Re-run relevant tests after fixes.

## Acceptance gates

A screen is complete only when all applicable gates pass:

| Gate | Required evidence |
|---|---|
| Visual | Screenshot comparison; layout/body hierarchy matches prototype |
| Content | All sections, headings, labels, descriptions, and data regions present |
| Fields | Every field/control/option inventoried and implemented |
| Interaction | All visible supported controls work |
| Backend | Real canonical data/action or explicit truthful blocker |
| Responsive | Desktop/tablet/mobile verified; no unintended overflow |
| Quality | Relevant tests pass; no new runtime errors |

Do not combine these statuses into one vague “complete” label.

## Final report format

Report:
1. Screens complete/partial/blocked.
2. Field inventory count and missing fields per screen.
3. Primary and secondary tab behavior.
4. Real AI generation test evidence, provider and environment (without secrets).
5. Backend owners reused and any new persistence introduced with justification.
6. Desktop/tablet/mobile screenshot evidence.
7. Test/build/lint results.
8. Remaining blockers and decisions.
9. Files changed.
10. Confirmation that unrelated worktree changes were preserved.

Do not stage, commit, or push unless explicitly requested.
