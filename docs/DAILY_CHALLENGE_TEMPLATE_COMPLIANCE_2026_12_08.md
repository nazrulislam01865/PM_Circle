# Daily Challenge template compliance and batch test generation

## Root causes verified in the source
- The active workspace appended guidance to a legacy prompt that still prescribed its own question structure, facts, tags and delivery approach.
- Daily generation forced low verbosity and the seeded output ceiling was 1,700 tokens. The new workspace generation request uses medium verbosity and at least 3,000 tokens (within the existing 5,000 maximum and provider budget controls).
- The worker overwrote AI-proposed focus/difficulty and inserted a focus tag even when not in the approved list. It could schedule otherwise structurally valid results without semantic verification.
- Test creation accepted one UUID and created one backup draft, repeating the date-stable topic.

## Implementation
- `GenerationTemplate` maps each saved field to its real output field, compiles trusted instructions with the full saved text, and independently checks raw output against pinned topic, level, exact title, approved tags, excluded keywords and storage limits. The workspace now supersedes legacy direction/approach/notes. Legacy installations retain their previous flow until workspace settings are active.
- New workspace requests pin schema version 3, template snapshot and budgeted output allowance. The generation input does not repeat the full template already in instructions. The generated self-check is stripped before draft/result persistence. Existing diagnostics and legacy request schemas are preserved.
- The existing independently metered output safety call also returns a template compliance verdict. The safety decision remains mandatory. No additional provider call is introduced. Reserve the added audit input tokens. Any noncompliance, unverifiable verdict or old workspace generation schema holds the draft for human review; a completed request can carry the safe review code `TEMPLATE_REVIEW_REQUIRED`. Local generation with the existing safety bypass will require manual review rather than auto-release. AI review is probabilistic, not a guarantee of perfect semantic compliance.
- Before automatic publication, compare the request's pinned template with the current saved template. Already-approved drafts remain the administrator's explicit editorial decision; previously published challenges are untouched. Older auto-scheduled workspace drafts without the new verified contract require review. No destructive replacement of requests or drafts.
- Admin can generate 1–5 test drafts from Challenges or Setup > Topics & content. Topic pool/history resolved once per batch, distinct eligible topics used where available, difficulty follows saved distribution, and sample number requests distinct contexts. Each draft has a separate metered queued request. One settings lock and transaction preserve idempotency and all-or-nothing budget admission. Test drafts are private `daily-test:` slots, cannot be approved/published/assigned or used as backups, and do not affect scheduled history. Existing backup drafts and manual backup workflow are preserved. Tests use the saved template, not unsaved edits.

## Validation and deployment
No migrations, packages or production data changes. Frontend rebuild is required. After copying patch files into the latest project:

```sh
php artisan optimize:clear
php tests/Regression/DailyChallengeTemplateCheck.php
node --test tests/Regression/dailyChallenge*.test.mjs
php artisan test --filter=DailyChallengeWorkspaceSettingsTest
npm run build
php artisan queue:restart
```

Ensure the editorial worker is running; on local, if not already running, use `php artisan queue:work --queue=ai-editorial --timeout=65 --tries=1`. Use existing supervisor controls in production. Test batch creates actual billable AI requests; start with 2–3. Save both content rules and template, select count, click Test generation, refresh Challenges > Test drafts, inspect each result. Check Run history for failures, and never auto-publish a failed or uncertain request. A review flag means the generated content was retained but is not cleared for automatic publication.

Validation in the provided environment: PHP syntax and TSX transpilation; 10 standalone contract assertions and 30 Node source regression tests. The stale regression assertion about the obsolete Post Check credential was aligned with the current Daily Challenge safety connection. Full Laravel feature tests and full frontend build cannot run without installed Composer/Node dependencies and PHP mbstring/database drivers. The live AI connection, actual generated challenge quality, queue service and production database were not tested or changed.
