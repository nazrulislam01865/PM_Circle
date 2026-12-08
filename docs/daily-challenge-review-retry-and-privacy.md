# Daily Challenge review diagnostics and assessment privacy

## Diagnostic retry policy

Daily Challenge answer-review connection tests may be started again after a terminal uncertain provider outcome without manually reconciling the previous request. A retry is a new synthetic diagnostic, with a new request UUID and its own budget reservation. The existing administrator rate limit, pricing and spending checks still apply. Active queued/running diagnostics for the same administrator and configuration are reused; expired active leases are handled by the existing `ai:recover` scheduler, not replayed by the test button. Other AI features retain their existing retry policy.

An uncertain request remains in financial history with known partial usage and its original budget reservation intact. The application cannot safely confirm unknown provider usage, particularly if no provider request ID exists. It does not automatically refund or mark such usage settled, and it does not silently launch another paid provider call. Financial reconciliation remains available in the existing AI usage administration area, but is not a prerequisite for a new Daily Challenge review diagnostic. Older diagnostics cannot supersede a newer diagnostic in the connection-status cache.

The existing controlled member-review recovery command now accepts `RECONCILED_NO_DELIVERABLE` once a prior review has genuinely been settled. Uncertain actual member reviews still cannot be replayed until their outcome is established.

## Privacy

ScenarioResponse hides score, feedback, review status and internal review error by default. The shared public/member scenario controller only exposes score, feedback and status for the signed-in author of each top-level response. Replies and guest/other-member responses remain hidden. The page response has private/no-store cache headers. The React UI independently checks the author before displaying pending, failed or completed assessment content. No new member-page database queries or schema changes are required. Authorized admin review history and the owner-scoped AI request API are retained.

## Validation

Run using local development/test dependencies:

```sh
node --test tests/Regression/dailyChallengeReviewReconciliation.test.mjs tests/Regression/dailyChallengePendingReviewLayout.test.mjs tests/Regression/dailyChallengeReviewConnectionFix.test.mjs tests/Regression/dailyChallengeSharedConnection.test.mjs tests/Regression/centralAiAllocationAndSafety.test.mjs tests/Regression/aiCreditAllocationWorkspace.test.mjs
php artisan test --filter=test_daily_review_unknown_outcome_allows_fresh_budgeted_test_without_reconciliation
php artisan test --filter=test_assessment_data_is_visible_only_to_the_top_level_answer_author
npm run types:check
npm run build:ssr
```

Source regression tests (23/23), PHP lint (6/6), TSX transpilation (3/3) completed in the packaging environment. Laravel runtime tests and frontend build need installed dependencies. Live provider behavior is not verified. No migration is needed for this patch.
