# Daily Challenge admin corrections — 30 November 2026

Base: Archive 6(1).zip. Scope: Daily Challenge admin UI, its existing AI Workspace routing and request handling. Shared sidebar, header, footer, generation templates, scheduler and retry/fallback services remain intact.

## Changes
- Dedicated rate-limit buckets separate ordinary reads/writes (60 reads / 20 writes per minute per route), manual drafts (20/minute), and paid generation (5/minute shared across test and scheduled/manual AI generation endpoints). The publication action uses its own ordinary write bucket. Existing authorization and AI budgets are unchanged. The previous numeric middleware could share the generic authenticated signature across endpoints. This is a code-level cause of premature rate limiting; the exact live response was not captured.
- Inertia HTTP exceptions and network errors render inline. Daily Challenge link navigation also intercepts HTTP 429. Draft detail fetch and existing connection diagnostics respect Retry-After. No automatic retries of paid requests.
- Reuse WorkspaceConnectionPicker and ConnectionPanel inline. Provider profiles come from the existing workspace options endpoint, filtered to the compatible adapter. Models remain approved/priced; credential references filter by selected provider, never expose secret values. The workspace's existing connection writer and eligibility checks remain authoritative. The UI reflects the saved route and real diagnostic results, refreshes saved metadata every 30 seconds only when visible, clean, and idle, and pauses background reads on 429. Selecting a route does not automatically incur a paid test. The user may explicitly test generation or answer review.
- Remove Release workflow, Time zone and Difficulty on public cards explanatory cards. The schedule still uses Asia/Dhaka and the generation template stays on the right.
- Challenges offers Pending approval (including scheduled drafts held by the current editor-approval rule). A quick link is also available next to Save schedule when editorial approval is selected. Blank manual drafts are not listed as ready for approval. Review uses the actual saved draft. Save & approve validates and saves current edits and records approval in a single transaction; no immediate publication. Manual/test backups remain unassigned until scheduled. Individual criterion removal replaces Remove last criterion. Total points validation remains 10. Publish now / Recover archive only appears for eligible due slots, and is disabled with unsaved edits. Existing backend publication safeguards remain unchanged.
- No migrations or dependencies. Rebuild frontend assets before use.

## Verification
- PHP syntax checked for all changed PHP source and new feature test.
- TSX syntax transpilation checked (not a complete TypeScript type check).
- 21 targeted source-level Node regression tests passed. Updated prior assertions for the deliberate UI changes.
- Representative browser markup using the supplied compiled project CSS plus updated scoped CSS checked at 1440, 1024, 768 and 390px: no document/dialog/criterion-row overflow, stacked labels and responsive connection grid.
- Added feature tests for independent request budgets, pending approval filtering, invalid rubric rollback and atomic save/approval. Not executed because the archive contains neither vendor nor node_modules. Full Laravel application, frontend build, real API credentials, live provider, and exact production 429 cause remain unverified. No production deployment performed.

## Apply
Use Node 22.18+ on Node 22, `composer install`, `npm ci`, `npm run types:check`, `npm run build`, `php artisan optimize:clear`, `php artisan test --filter=DailyChallenge`, and `php artisan queue:restart` if workers are running. Existing migrations from earlier releases must already be applied. The stale public/build directory is omitted intentionally; build locally before deployment.
