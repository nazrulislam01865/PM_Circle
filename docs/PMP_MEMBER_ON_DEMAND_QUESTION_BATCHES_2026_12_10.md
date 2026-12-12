# PMP member exam: on-demand question batches

## Scope
The paid full and focused PMP attempts keep the administrator-configured exam size, saved order and time limit. The original implementation loaded every question and its options (and selected all DB columns) when opening the exam. The result already used server-side grouped summaries. Review loaded all question bodies, options and explanations at once.

## Implementation
- Initial attempt props contain the complete ordered ID list and saved response/flag metadata for the navigator, plus only the first 20 question bodies and choices.
- `GET /exams/pmp/attempts/{attempt}/question-batch?mode=take&start=20` (zero-based start) retrieves the next requested block, not a new random set. A final partial block is supported. Blocks are bounded server-side to 20, and offsets must be aligned and inside the issued ID list.
- The client requests a block only when a question within it is selected. Navigator paging alone does not fetch question bodies. Two fetched blocks at most are retained in the in-memory FIFO cache; older blocks are fetched again on demand. The first block is also part of the original page props. In-flight obsolete requests are aborted and returned IDs are checked against the attempt order.
- The active query selects only ID, domain, difficulty, prompt and options. The private endpoint enforces membership and ownership; review mode requires a completed attempt, active mode requires an unexpired in-progress attempt. The batch response is private/no-store and the endpoint has an independent member rate limit.
- The navigator, answered/unanswered totals, marks, strike-through reconciliation, save queue and submission operate on all issued IDs. They are not dependent on which question bodies are cached. The server timer and scoring algorithms are unchanged.
- Completed review initially transfers ordered IDs, missed-answer flags and saved responses only. All/missed/unanswered/flagged filters use the metadata; selecting a review question loads its block, including answer explanations. The public sample continues to operate locally with its existing bounded sample question set.
- Result removes the displayed attempt number and selected preparation-only footnote. Result and review no longer render their own legacy breadcrumb; the existing MemberDashboardLayout / MemberBreadcrumb supplies the same Home / Learn & Practice / Exam Simulator / PMP exams hierarchy. The timed exam remains distraction-free with its existing header.

## Verification
- 420 application PHP files linted; changed routes and feature test also pass PHP syntax.
- 10 changed TypeScript/TSX files transpile without syntax errors (not a full type check or Vite build).
- 28 focused Node tests pass. Broader PMP/exam/breadcrumb suite: 85/91 pass; the same six assertions fail on the supplied original (79/85). One existing empty-filter assertion was updated to reflect metadata-based filtering; no filter behavior was relaxed.
- Added a Laravel integration test with 45 questions, partial batch, ownership, invalid offsets, active answer-key protection, out-of-order answering and review/scoring. It has not been executed: Composer dependencies/test database are not supplied. Frontend build and browser interaction likewise not verified here.

## Deployment
Apply changed-files patch at project root, preserve `.env`, database and storage. Run `php artisan optimize:clear` and `npm run build`. No migration or dependencies. Deploy PHP/routes and built assets together. On production rebuild route/config caches using normal deployment procedure; reload PHP-FPM as usual. Avoid deploying while members are taking exams where possible, because an old tab loaded before deployment uses the old full-question contract; refreshing the attempt retrieves saved responses and the new contract. No runtime files or stale built assets are included in the full source archive.

## Local tests
`node --experimental-strip-types --test tests/Regression/pmpOnDemandQuestionBatches.test.mjs tests/Regression/pmpExamSkipNavigation.test.mjs tests/Regression/pmpPublicSampleRealExamReuse.test.mjs tests/Regression/pmpResultReviewCentralDesign.test.mjs tests/Regression/examTimeAndFooter.test.mjs tests/Regression/memberBreadcrumbs.test.mjs`

`php artisan test --filter=PmpExamStartSelectionTest` (test DB only)
