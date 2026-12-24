# Start Here — PMwaypoint Correction Handoff

1. Copy `CLAUDE.md` to the Laravel repository root, replacing the old correction-handoff version.
2. Copy `docs/frontend-redesign/06_POST_IMPLEMENTATION_CORRECTIONS.md` into the existing `docs/frontend-redesign/` directory.
3. Replace `docs/frontend-redesign/README.md` with the included updated version.
4. Keep the existing `AGENTS.md`, `PROJECT_AUDIT.md` and `PAGE_COVERAGE_MATRIX.md`; do not replace them with this package.
5. Start Claude Code from the repository root and send the following instruction:

```text
Read AGENTS.md, CLAUDE.md and docs/frontend-redesign/06_POST_IMPLEMENTATION_CORRECTIONS.md.
Implement only COR-01 through COR-08. Follow the Home page as the canonical reference for shared public outer layout/container alignment, without copying its page content structure to other pages.
Inspect the current working tree first, preserve existing changes, make targeted corrections, verify each acceptance criterion, update the affected PAGE_COVERAGE_MATRIX.md rows and create/update CORRECTION_QA_REPORT.md.
Do not implement any earlier correction list or modify unrelated modules. Do not deploy or push. Report results and stop.
```

The current handoff contains exactly eight corrections. Older COR-01–COR-13 lists are superseded.
