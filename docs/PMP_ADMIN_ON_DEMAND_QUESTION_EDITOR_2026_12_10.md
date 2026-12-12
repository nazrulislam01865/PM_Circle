# PMP admin question editor and AI settings refinement

## Scope
- The question bank, exam settings and AI settings share the same route-backed icon tabs and Daily Challenge tab styling. The existing `/admin/ai/pmp-settings` route and authorization stay intact.
- The bank returns 20 lightweight summaries at a time; full answer text, rationales, references and feedback are fetched only from the single-question editor route. Exam settings skip the question-list query. The existing bounded sample-question search stays available.
- Dedicated create/edit URLs: `/admin/exam-simulator/pmp/questions/create` and `/admin/exam-simulator/pmp/questions/{question}/edit`. Save/close returns to the bank. No editor is appended under the list.
- All dropdowns in the PMP bank/editor/sample picker use AdminChoice. Feedback textareas have the same row count/minimum height, and the long Related Concepts guidance has been removed. Stored concept text and its parser are unchanged.
- The new PMP question types group uses existing `master_data_options`. One supported format (`Single Select`) is seeded. The label is editable, but its internal value and active status are protected because the PMP workbook, attempt snapshots and scoring support only a four-option single-answer question. Course classification and course answer formats are separate and unchanged. Other answer formats need a separately approved exam/scoring implementation, not an arbitrary label.
- The simplified AI tab shows the existing inline provider/model/credential/test controls and two tutor switches. Switch-only saves preserve the latest stored models under the existing transaction lock. Existing callers can still send an explicit allowed model. Exam scoring, quota/credit policies, routes, prompts, prices and credential storage are unchanged.

## Install
Back up or commit the existing project. Apply the changed-files ZIP to the existing root, preserving `.env`, user uploads and installed dependencies. One additive data migration is required:

```sh
php artisan migrate
php artisan optimize:clear
npm run build
```

Use `php artisan migrate --force` only on the intended production environment after normal backup and migration review. No new packages, API keys or schema columns are required. The full source ZIP excludes stale generated frontend assets, transient cache/session/debug data and local package manifests under bootstrap/cache.

## Checks performed
- 417 application PHP files passed syntax checking; changed PHP tests, migration and route file also passed.
- All six changed TS/TSX sources passed TypeScript transpilation/syntax checks (not a full dependency-aware type check).
- New `pmpAdminOnDemand.test.mjs` static regression checks: 5/5 passed.
- `PmpDynamicAdminStaticCheck.php`: passed.
- Broad related Node regression suite: 71/79 passed; same eight failed assertions as the original archive (66/74 before the five new tests). Existing failures concern historical Daily Challenge/advanced settings, moderation, workbook/editor wording and exam workspace typography. Existing `PmpImportHeaderNavigationStaticCheck.php` also fails in the original archive because of a missing historical dashboard header assertion.
- New Laravel feature test cases cover 21-record paging, absence of full answer data in list props, dedicated create/edit routes, permission restrictions, master-data labels and rejected unsupported formats, and preservation of AI models when saving switches. They could not be executed here because the archive has no vendor or node_modules, and no configured test DB. No live AI or browser rendering was verified.

## Local validation (dedicated test DB)
```sh
node --experimental-strip-types --test tests/Regression/pmpAdminOnDemand.test.mjs
php tests/Regression/PmpDynamicAdminStaticCheck.php
php artisan test --filter=PmpExamAdminManagementTest
php artisan test --filter=FeatureSettingsTest
npm run types:check
npm run build
```

Verify the bank loads one page; page 2 requests only its rows; Edit opens a standalone editor; saving a question already used by an attempt remains blocked; the two feedback fields align; the master-data label appears in the type dropdown; AI tab shows saved provider/model/credential and saves tutor switches without modifying model assignments or exam rules.
