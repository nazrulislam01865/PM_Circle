# Insights implementation documentation

> Retired on 2026-12-19. Newsroom replaces Insights while `INSIGHTS_ENABLED` is off, which is the default. These documents describe the dormant module.

Read in this order:

1. `UI_NAVIGATION_AND_TABS.md` — Newsroom tab structure and the supplied navigation screenshot.
2. `SCREEN_AND_FIELD_CONTRACT.md` — complete screen/body/field inventory requirements.
3. `AI_GENERATION_WORKFLOW.md` — real AI generation and lifecycle expectations.
4. `BACKEND_SECURITY_AND_DATA_CONTRACT.md` — safe integration with existing PMWaypoint architecture.
5. `IMPLEMENTATION_AND_ACCEPTANCE.md` — execution stages, QA, and acceptance criteria.

`CLAUDE.md` at the project root is the primary instruction entry point.

## Required source files

Claude must inspect the actual prototype HTML and official design guideline from the repository. The supplied screenshot is a navigation reference, not a replacement for the full prototype. Do not infer missing form fields or page bodies from the screenshot alone.

## Required audit artifact

Maintain `docs/insights/PROTOTYPE_COVERAGE_AUDIT.md`. For every screen, record:
- visual structure status;
- body/content status;
- field-by-field status;
- interaction status;
- backend/data status;
- desktop/tablet/mobile status;
- screenshot/test evidence;
- blockers and their canonical owner.
