# PMwaypoint Frontend Redesign — Current Handoff

## Current stage: targeted post-implementation corrections

The initial frontend redesign has already been implemented. The current authorized work is limited to **eight targeted corrections**, described in:

- `06_POST_IMPLEMENTATION_CORRECTIONS.md` — authoritative COR-01 through COR-08 scope, acceptance criteria, implementation boundaries and verification requirements.

The root `CLAUDE.md` defines Claude Code's current reading order and execution workflow. Root `AGENTS.md` remains the shared repository rule set for Claude Code, Codex and other coding agents.

## Canonical layout reference

The existing approved Home page is the reference for the shared public outer layout: header alignment, content max-width, horizontal gutters and standard section edges.

Other public pages should use the same shared container/alignment system while retaining their own approved page composition. Do not copy Home's actual sections or card structure onto Daily Challenge, News & Insights, Community or other pages. Do not alter admin layout widths.

## Active correction scope

1. Put post reaction counts inline with the post action row for all affected post-card variants; remove the separate count row underneath while preserving Like behavior.
2. Show real course images on Home cards when valid published media is available.
3. Align Daily Challenge and other affected public pages to Home's shared outer layout and show original Daily Challenge cover images when available.
4. Align News & Insights width to Home's shared container and show real article images when available.
5. Remove the specified disclaimer sentence from AI at PMwaypoint.
6. Standardize AI at PMwaypoint card backgrounds and spacing with the established public design system.
7. Remove the “More AI resources and sources” section from the AI at PMwaypoint overview.
8. Replace the Community composer text Post label with the established send/pencil icon treatment while keeping the submit button accessible and functional.

No other earlier correction requests are authorized by this handoff unless the user explicitly reintroduces them.

## Historical documents

The discovery plan, design-system documentation, page specifications, master specification, project audit and page coverage matrix describe the original implementation and earlier verification. Consult only the relevant sections needed for the current correction. Revalidate historical audit claims against the live branch when relevant.

## Read order

1. `../../AGENTS.md`
2. `../../CLAUDE.md`
3. `06_POST_IMPLEMENTATION_CORRECTIONS.md`
4. `PROJECT_AUDIT.md` and `PAGE_COVERAGE_MATRIX.md`
5. Relevant parts of the shared design-system and page-specification documents.
6. Directly related live source files and tests.

Do not repeat initial project discovery, recreate `PROJECT_AUDIT.md`, redesign completed pages or change unrelated modules. Update only affected coverage rows and create/update `CORRECTION_QA_REPORT.md` with verified evidence.
