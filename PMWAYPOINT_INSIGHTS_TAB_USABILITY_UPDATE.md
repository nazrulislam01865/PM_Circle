# Insights setup tab usability update

Source: Archive 3(1).zip and the supplied Insights admin prototype. Existing admin shell and tabs are retained.

## Changes
- Data sources & ingestion: checklist rows use shared controls, Add New Source is explicit, RSS feed URL and crawl cadence controls appear only when RSS is enabled (or a feed field has a validation error). Source/quality safeguards remain in disclosures; source test and Save Sources are grouped. Test connection uses saved settings and differentiates an actual feed test from the saved evidence policy check. No independent LinkedIn connector has been added.
- AI prompt & model: publishing policy, automation, generation mode, frequency, weekday buttons, editable publication times, timezone and lead time now appear here. Selecting multiple pre-fills distinct times eight hours apart (editable); existing selected times are preserved where valid. Existing legacy same-time daily batch stays unchanged unless individual times are selected. Save Configuration includes the scheduling fields. Existing schedule endpoint section remains accepted for compatibility. The test generation button uses saved settings and opens Review & publishing. Switching tabs confirms before discarding unsaved settings.
- Review & publishing: no duplicate global scheduling form. Existing draft queue, actual draft headline, checklist, thumbnail/summary preview and per-draft release settings. Footer keeps edit/regenerate/save/approve actions visible. Scheduled future drafts show View schedule rather than an immediate release action. The configured timezone is used for client-side future-date validation; the server retains authoritative checks. Actual article cover policy is taken from the already-loaded decrypted payload. An immediate approval whose release is blocked by cover/evidence/quality checks is reported as approved but not published; existing retry/release path is retained.
- Run history: Refresh in header; pagination below results. Existing bounded polling and data remain unchanged.

No new database tables, migrations, dependencies, endpoints or automatic database queries. No changes to public Insights or other modules. The existing scheduler, queue, AI Workspace and article template are reused.

## Verification
- Standalone PHP scheduling/source-policy assertions: 20 passed.
- Selected Node regression suite: 25/36 passed; the same 11 failures were reproduced on the unmodified input (19/30). Two layout assertions were updated to reflect the requested tab and action placement. Six new tests pass.
- Five changed TypeScript files transpiled without syntax errors. Four changed PHP files including the integration test passed php -l.
- Twelve isolated Chromium layout checks passed using representative markup and actual relevant CSS at 320, 390, 768 and 1440 px (sources, AI schedule, review dialog). These are not a rendered full Laravel application.
- New Laravel feature test covers AI-tab schedule persistence, invalid/duplicate slots and source-tab isolation; not run here because vendor, node_modules, PHP extensions and a configured test database are unavailable. Full type check, production build, live provider/feeds, full application workflows and pixel-level prototype parity remain unverified.

## Local update
Preserve your .env, database and media. Build fresh assets (`npm run types:check`, `npm run build`, `php artisan optimize:clear`). If the previous prototype's RSS migration has not yet been applied, review `php artisan migrate:status` and apply pending approved migrations after backup. Restart existing long-lived queue workers if deploying this source. Verify `php artisan schedule:list` and run `php artisan test --filter=test_insights_ai_tab_saves_multiple_slots_and_source_tab_cannot_replace_them` against a test database.
