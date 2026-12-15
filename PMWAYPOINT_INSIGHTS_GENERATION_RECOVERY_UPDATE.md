# PMwaypoint Insights generation recovery

Base: Archive(2).zip. Only Insights generation, retry, deletion and diagnostic handling have been changed, plus the trend-specific queue/HTTP budgets and tests. Existing editorial article contract, source policy, AI budget controls, safety screening and approval requirements remain in force. No migration or dependency is added.

## Findings

- Draft #140's screenshot shows an editorial no-publish decision: limited excerpts and overlap with a recent PMI/ILO story. The prior search prompt asked for a short factual sentence per source, while the new template asks for 400–600 words. Source count alone does not establish sufficient evidence. The previous code ended a no-publish decision immediately.
- Draft #115's screenshot shows provider_status_unknown. It does not establish the actual transport/usage failure or whether the provider charged for the request. A blind replay or refund would be unsafe. The previous delete endpoint excluded queued drafts even when their request had an unresolved terminal/uncertain state.
- An explicit fourth retry required a configured backup, even when the saved primary was the only configured connection. The automatic fallback policy remains enforced; an explicit, confirmed-failure retry can now use the primary when no eligible backup exists.

## Implementation

- The native web research prompt requests substantive factual evidence (roughly 80–150 words where supported) and recent-story angles; source excerpt cap is raised to the existing 2200-character writing input cap. Existing human-verified and dated research rows remain immutable. Search evidence remains source-reported, not human-verified.
- A completed no-publish/needs-review decision with automatic research enabled can receive one automatic fresh-evidence recovery on the same draft if both the saved and current retry policies and remaining budgets permit. Previous unsuitable URLs are excluded, including carried and RSS evidence. Research/writing remain separately metered. A second insufficient-evidence decision remains private; no unsupported article is created. Manual confirmed retries remain capped at six attempts. Source-only research retry can reuse eligible partial evidence when no story was written.
- Inactive, failed, cancelled and unconfirmed drafts expose the same compact delete action in lists and on the detail page. Delete removes the draft from the workspace (status deleted) without deleting requests, usage, reservations or audit records. Actual active work remains protected. No unknown request is replayed or settled by deletion. No old draft or production data was modified.
- OpenAI Insights default research timeout is 75s (cap 90s), generation 65s (cap 70s), and each safety stage 15s for non-diagnostic trend calls. Research and trend writing job timeouts are 110s; first admission and retry use the same timeout. Explicit environment overrides still apply. Keep queue retry_after above 120s and lease at least 120s. This reduces premature timeouts but does not prove why any historical request became unknown.
- Safe future generation diagnostics retain the transport/HTTP/invalid-usage cause, HTTP status and timeout where available. Historical requests may lack these values. No API key or raw provider response is exposed. Unknown requests stay in Run history after draft deletion.

## Verification

- 16/16 focused Node source-regression checks passed.
- 22 new recovery assertions, 33 existing generation assertions and 20 scheduling/source-policy assertions passed (75 total, standalone PHP).
- 18/20 adjacent Node checks passed; both failures reproduced against the untouched input archive: keyword/history assertion and old review/release UI assertion.
- 18 changed/new PHP files passed syntax lint; changed TSX file passed TypeScript syntax transpilation.
- New Laravel feature tests cover a no-publish recovery with distinct URLs and the bounded second skip, plus deletion of an unknown request preserving its record. These were not executed: this runtime has no vendor or node_modules, no configured test database and lacks native mbstring/cURL/database drivers. Full application, provider, build, and runtime integration testing remain required. No live AI request was made.

## Local verification and deployment

Preserve .env, database and uploaded media. This archive omits stale compiled frontend and framework caches. Rebuild and clear caches; restart the existing editorial worker:

```sh
npm run types:check
npm run build
php artisan optimize:clear
php artisan queue:restart
php artisan queue:work --queue=ai-editorial --sleep=1 --tries=1 --timeout=120 -v
```

Start `php artisan schedule:work` in another local terminal only if no scheduler is already running. For Redis keep REDIS_QUEUE_RETRY_AFTER=180 (or another value greater than 120); database queues use DB_QUEUE_RETRY_AFTER. If old timeout overrides exist in .env, use PM_AI_TREND_RESEARCH_TIMEOUT_SECONDS=75 and PM_AI_TREND_GENERATION_TIMEOUT_SECONDS=65. Existing shared leases default to 300s.

On the test database run `php artisan test tests/Feature/AI/CareerTrendResearchTest.php --filter=test_editorial_skip_researches_distinct_evidence_once_and_never_forces_publication` and `php artisan test tests/Feature/Trends/InsightReportReviewTest.php --filter=test_unknown_provider_draft_can_be_deleted_without_settling_request`.

For live test use Generate test report once, watch Review & publishing and Run history. A credible story is not guaranteed for every scheduled slot; retain a truthful no-publish outcome when evidence remains inadequate. Reconcile historical ambiguous provider requests only through the existing authorized audited process after verifying their upstream outcome.
