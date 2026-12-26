# PMwaypoint root redirect and admin prefix QA

## Completed focused checks
- 60 real HTTP observations across muted default, cached routes/config, restored countdown and normal unmounted mode passed.
- Matched route registrations: 661 original mounted (660 unmounted); 662 candidate mounted (661 unmounted). The single additional definition is the canonical admin entry shortcut. All 336 registered admin routes remapped in each mode; method, controller, route name and middleware unchanged. No old admin endpoint remains. Both route/config cache inventories match uncached inventories exactly.
- All 87 named admin GET routes without required path parameters matched original response statuses and Inertia component identities: 81 returned HTTP 200, 6 intended redirects, 60 Inertia identities. No provider/mail calls.
- Actual synthetic admin/member authorization, MFA completion, logout and old-path rejection: 5 tests/67 assertions per mode (mounted and normal), all passing. Additional candidate admin and launch coverage: mounted 9 tests/1,823 assertions; normal 4 tests/1,069 assertions; 51 focused PHP tests/1,450 assertions. Overlapping suites are not additive test counts.
- Frontend path mapping matched every 336 Laravel administrative paths in each mode (672 total, zero mismatches). Public/member/machine URL handling and external/signed URLs retained.
- Full Node regression matched against the supplied input archive: original 1,114/1,547 passed, 433 failed; candidate 1,117/1,549 passed, 432 failed. No new failure identities. The two added tests pass. An existing scaffolding test now passes after restoring omitted safe build/runtime marker files. Three stale path-literal expectations were adjusted to assert the new actual transport contract, not removed.

Focused tests use a separate migrated test database and simulated/no provider connections. No live bank/payment, AI provider, server or GitHub changes.

## Matched PHP regression
- Original: 1,154/1,206 passed (25,400 assertions), 42 failures, 4 errors, 6 skipped.
- Candidate full run: 1,157/1,211 passed (26,469 assertions), 44 failures, 4 errors, 6 skipped. Every added test passed. The two additional failure identities were stale route expectations in Course AI and Translation test code. Both exact cases passed in the subsequent paired rerun (2/2, 48 assertions), with no production-source changes needed. No unresolved new failures remain. This is the original full-run count plus targeted rerun evidence, not a claimed fresh all-suite result.
- All 11 existing website translation tests have passed when the corrected route-expectation result is included. The central API uses the administrator's selected provider/model/credential, and the test fixtures simulate the provider rather than spend real API credits.

## Compiled-browser checks (admin)
- 27/27 checks passed in Chromium using the compiled candidate bundles: mounted phone/desktop and unmounted desktop. Actual form submission, canonical dashboard, 42 admin navigation links with no legacy URLs, Translation/Newsroom navigation and logout passed. Admin remains English even with a Bangla preference. No uncaught browser errors in those checks.

## Expanded translation verification
- Fresh isolated dictionary dry run: 5,817/5,841 texts (99.59%), 24 missing with English fallback; feature installed/off by default, zero provider calls or ledger entries. The dictionary is compiled into the frontend; new translations are generated once, then rebuilt/deployed.
- Confirmed and corrected two existing diagnostic defects: old verification survived stored credential rotation; a disabled primary could pass Test connection by using a backup. Verified exact primary-only test identity (provider/model/credential revision/actual secret/endpoint, nonreversible fingerprint), old records requiring retest, and invalid/untranslated probe failures metered rather than accepted. Real translation failover, limits and budget guards remain unchanged.
- Corrected one delegated staff UI permission mismatch so `ai_workspace.manage` grants the existing connection picker, while view-only staff cannot edit.
- Final translation focused tests: 15/15, 222 assertions in the mounted mode and 15/15, 222 assertions in normal mode; provider responses simulated. Related AI Workspace, guided connection, budgets, credential health and Course AI exact verification: 38/38, 375 assertions in each routing mode.
- Final expanded JavaScript comparison (including delegated translation picker): original 1,114/1,547, 433 inherited failures; final 1,118/1,550, 432 failures, zero new failure identities. Three added tests pass, one inherited runtime-scaffold check is resolved.
- Final rebuilt Chromium QA: 25/25 checks passed, exact client SHA `85f7da699737cf892910df66fbfdbe947a5642ff2615cc3c203f0637c5079b04` and SSR SHA `c752aaee8e9c782b13e0988ca38c64438384e2f220a4d8032bcbaca5eb3579fa`. Actual guest English/Bangla dictionary switching, admin stays English, delegated manager sees connection picker and controls, view-only member of staff sees status but no picker/test and direct test POST is denied 403, system admin remains functional. Mobile member preference survives navigation/reload and actual `/home/language` POST returns 204. 870 local requests, zero legacy admin URLs, zero uncaught page errors. Earlier broad desktop/mobile admin flow passed 52 observations; a single harness locale-reload timing issue was resolved by the final targeted check.
- Final client and SSR production builds completed successfully; final post-build TypeScript check passed. Browser-observed manifest hashes match the final build outputs.

## Final matched full regression — supersedes intermediate results above
- Exact original PHP baseline: 1,154/1,206 passed, 25,400 assertions; 42 failures, 4 errors, 6 skipped. Final combined source: **1,163/1,215 passed, 26,604 assertions**, exactly the same 42 failure, 4 error and 6 skipped identities; all nine new test cases passed. Zero new failing identities, no removed cases or unexpected status transitions. This is a fresh full-suite rerun of the final source including the translation changes and both corrected stale assertions.
- Final Node: 1,118/1,550 passed; 432 inherited failures versus 433 in original; three new cases passed, zero new failure identities. One previous scaffold failure resolved.
- The full regression is not entirely green because the supplied original archive has inherited failures; the changes introduce none. No production or paid-provider action was performed.
